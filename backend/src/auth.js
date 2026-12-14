'use strict';
require('dotenv').config();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || '';
if (JWT_SECRET.length < 32) {
  console.error('❌ ต้องตั้งค่า JWT_SECRET ในไฟล์ .env (ยาวอย่างน้อย 32 ตัวอักษร)');
  console.error('   สร้างได้ด้วย: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  process.exit(1);
}
const TOKEN_TTL = process.env.TOKEN_TTL || '12h';

const COMMAND_LEVELS = ['hq', 'area_lead'];            // ศูนย์ใหญ่ / หัวหน้าพื้นที่
const APPROVED_LEVELS = ['hq', 'area_lead', 'field'];  // ผู้ใช้ที่ผ่านการอนุมัติแล้ว
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

// ---------------------------------------------------------------- รหัสผ่าน / PIN
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const scrypt = (secret, salt, len, opts) =>
  new Promise((resolve, reject) =>
    crypto.scrypt(secret, salt, len, opts, (err, key) => (err ? reject(err) : resolve(key)))
  );

function safeEqual(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

async function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(secret), salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

// รองรับแฮชเดิม (SHA-256 ล้วน) เพื่อให้ผู้ใช้เก่าเข้าได้ แล้วอัปเกรดเป็น scrypt ตอนล็อกอินสำเร็จ
async function verifySecret(secret, stored) {
  if (typeof stored !== 'string') return { ok: false, needsRehash: false };
  if (stored.startsWith('scrypt$')) {
    const [, N, r, p, saltB64, keyB64] = stored.split('$');
    const expected = Buffer.from(keyB64, 'base64');
    const key = await scrypt(String(secret), Buffer.from(saltB64, 'base64'), expected.length, {
      N: Number(N), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem,
    });
    return { ok: crypto.timingSafeEqual(key, expected), needsRehash: false };
  }
  if (/^[0-9a-f]{64}$/i.test(stored)) {
    const legacy = crypto.createHash('sha256').update(String(secret)).digest('hex');
    const ok = safeEqual(legacy, stored.toLowerCase());
    return { ok, needsRehash: ok };
  }
  return { ok: false, needsRehash: false };
}

let dummyHashPromise = null; // ใช้หน่วงเวลาให้เท่ากันเมื่อไม่พบเบอร์ในระบบ
function dummyHash() {
  if (!dummyHashPromise) dummyHashPromise = hashSecret('aquasafe-dummy-secret');
  return dummyHashPromise;
}

// ---------------------------------------------------------------- JWT + โหลดบัญชีสด
function signToken(acct) {
  return jwt.sign({ sub: acct.user_id, phone: acct.phone_number }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: TOKEN_TTL,
  });
}

// อ่านสิทธิ์จากฐานข้อมูลทุกครั้ง (แคช 15 วินาที) เพื่อให้การอนุมัติ/ระงับบัญชีมีผลเร็ว ไม่ต้องรอ token หมดอายุ
const accountCache = new Map();
const CACHE_TTL_MS = 15000;

async function loadAccount(phone) {
  const hit = accountCache.get(phone);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.acct;
  const r = await db.query(
    `SELECT c.phone_number, c.access_level, c.team_id, c.role, c.unit_type, c.zone,
            c.disabled_at, u.user_id, u.full_name
     FROM field_credentials c
     JOIN users u ON u.phone_number = c.phone_number
     WHERE c.phone_number = $1`,
    [phone]
  );
  const acct = r.rows[0] || null;
  if (accountCache.size > 5000) accountCache.clear();
  accountCache.set(phone, { at: Date.now(), acct });
  return acct;
}
function forgetAccount(phone) { accountCache.delete(phone); }

async function requireAuth(req, res, next) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ', code: 'AUTH_REQUIRED' });

  let payload;
  try {
    payload = jwt.verify(m[1], JWT_SECRET, { algorithms: ['HS256'] });
  } catch (e) {
    return res.status(401).json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', code: 'TOKEN_INVALID' });
  }

  try {
    const acct = await loadAccount(payload.phone);
    if (!acct || acct.disabled_at || acct.user_id !== payload.sub) {
      return res.status(401).json({ error: 'บัญชีนี้ใช้งานไม่ได้ กรุณาเข้าสู่ระบบใหม่', code: 'TOKEN_INVALID' });
    }
    req.user = acct;
    next();
  } catch (err) {
    console.error('requireAuth error:', err.message);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
  }
}

function requireLevel(...levels) {
  return (req, res, next) => {
    if (levels.includes(req.user.access_level)) return next();
    if (req.user.access_level === 'pending') {
      return res.status(403).json({ error: 'บัญชียังรอการอนุมัติจากศูนย์บัญชาการ', code: 'ACCOUNT_PENDING' });
    }
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดำเนินการนี้', code: 'FORBIDDEN' });
  };
}

const approved = [requireAuth, requireLevel(...APPROVED_LEVELS)];
const command = [requireAuth, requireLevel(...COMMAND_LEVELS)];
const isCommand = (user) => COMMAND_LEVELS.includes(user.access_level);

// ---------------------------------------------------------------- Audit log
function audit(req, action, target = null, detail = null, actorPhone = null) {
  const u = req.user || {};
  db.query(
    `INSERT INTO audit_logs (actor_phone, actor_level, action, target, ip, detail)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [actorPhone || u.phone_number || null, u.access_level || null, action, target, req.ip || null,
     detail ? JSON.stringify(detail) : null]
  ).catch((e) => console.error('audit log error:', e.message));
}

// ---------------------------------------------------------------- รหัสติดตามเคสของประชาชน
const newTrackToken = () => crypto.randomBytes(24).toString('base64url');
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

module.exports = {
  COMMAND_LEVELS, APPROVED_LEVELS, MAX_FAILED_ATTEMPTS, LOCK_MINUTES,
  hashSecret, verifySecret, dummyHash, safeEqual,
  signToken, loadAccount, forgetAccount,
  requireAuth, requireLevel, approved, command, isCommand,
  audit, newTrackToken, hashToken,
};
