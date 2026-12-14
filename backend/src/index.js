require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const auth = require('./auth');

const app = express();

if (process.env.TRUST_PROXY) {
  const v = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(v) ? Number(v) : v);
}

// หมายเหตุ: ยังปิด CSP ไว้เพราะหน้าเว็บโหลด Tailwind/Leaflet จาก CDN และมี inline script
// เมื่อย้ายไลบรารีมาไว้ในเครื่อง (ขั้นตอนออฟไลน์) ค่อยเปิด CSP
app.use(helmet({ contentSecurityPolicy: false }));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : false }));
app.use(express.json());

const frontendPath = fs.existsSync(path.join(__dirname, '../frontend'))
  ? path.join(__dirname, '../frontend')
  : path.join(__dirname, '../../frontend');
app.use(express.static(frontendPath));

const RESCUER_INVITE_CODE = process.env.RESCUER_INVITE_CODE || '';
const AUTO_APPROVE_VOLUNTEERS = process.env.AUTO_APPROVE_VOLUNTEERS === 'true';

const { approved, command, isCommand, audit } = auth;

// ---------------------------------------------------------------- Rate limit
// นับเฉพาะครั้งที่ล้มเหลว และคีย์ตาม IP แบบหลวม ๆ เพราะเครือข่ายมือถือไทยมักใช้ IP ร่วมกันหลายคน (CGNAT)
const failureLimiter = (limit, message) => rateLimit({
  windowMs: 15 * 60 * 1000, limit, skipSuccessfulRequests: true,
  standardHeaders: 'draft-7', legacyHeaders: false, message: { error: message },
});
const loginLimiter = failureLimiter(30, 'พยายามเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่');
const trackLimiter = failureLimiter(60, 'ขอข้อมูลบ่อยเกินไป กรุณารอสักครู่');
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'ลงทะเบียนบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' },
});
// แจ้ง SOS ตั้งเพดานสูงมาก ไม่ให้ขวางผู้ประสบภัยตัวจริง แค่กันการยิงท่วม
const sosLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'ระบบได้รับคำขอจำนวนมาก กรุณาโทร 1669 หากเป็นเหตุเร่งด่วน' },
});

// บันทึก audit log ให้ทุกการเขียนข้อมูลที่สำเร็จ (ข้าม GPS beacon ที่ถี่มาก และ auth ที่บันทึกเอง)
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  res.on('finish', () => {
    if (res.statusCode >= 400) return;
    if (req.path === '/field/beacon' || req.path.startsWith('/auth/')) return;
    audit(req, `${req.method} ${req.baseUrl}${req.path}`, req.originalUrl.split('?')[0]);
  });
  next();
});

// ---------------------------------------------------------------- ฟังก์ชันช่วย
// ฟังก์ชันช่วยแปลงค่า '-' หรือค่าว่างให้เป็น null (ป้องกัน Error ชนิดข้อมูล UUID / Numeric ใน PostgreSQL)
function cleanNull(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '' || trimmed === '-') return null;
    return trimmed;
  }
  return val;
}

// ข้อความอิสระที่ผู้ใช้กรอก: ตัดอักขระ < > " ' ` ออก และจำกัดความยาว
// เพราะหน้าเว็บปัจจุบันนำข้อความเหล่านี้ไปใส่ใน HTML ตรง ๆ (กัน stored XSS ชั้นแรก)
function cleanText(val, max = 200) {
  const v = cleanNull(val);
  if (v === null) return null;
  const s = String(v).replace(/[<>"'`]/g, '').trim().slice(0, max);
  return s === '' ? null : s;
}

function cleanUuid(val) {
  const cleaned = cleanNull(val);
  if (!cleaned) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(cleaned) ? cleaned : null;
}

const PHONE_RE = /^[0-9+\- ]{8,20}$/;
function isWeakPin(pin) {
  if (/^(\d)\1{5}$/.test(pin)) return true;                       // 000000, 111111
  if ('0123456789012345'.includes(pin) || '9876543210987654'.includes(pin)) return true; // 123456, 654321
  return ['121212', '112233', '123123', '123321', '111222', '696969'].includes(pin);
}

// รูปภาพหลักฐานต้องเป็น URL http(s) หรือรูป data: เท่านั้น (กัน javascript: URL)
function cleanPhotoUrl(val) {
  const v = cleanNull(val);
  if (!v) return null;
  const s = String(v);
  return /^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(s) ? s : null;
}

function stripSecrets(row) {
  if (row && typeof row === 'object') delete row.track_token_hash;
  return row;
}

// ============================================================================
// 0. ระบบลงทะเบียน & เข้าสู่ระบบสำหรับเจ้าหน้าที่และอาสาสมัคร
// ============================================================================
const LOGIN_FAIL_MSG = 'เบอร์โทรศัพท์หรือรหัสผ่านไม่ถูกต้อง';

function publicUser(acct, extra = {}) {
  return {
    user_id: acct.user_id,
    team_id: acct.team_id || null,
    full_name: acct.full_name,
    phone_number: acct.phone_number,
    role: acct.role,
    access_level: acct.access_level,
    unit_type: acct.unit_type || '',
    zone: acct.zone || '',
    ...extra,
  };
}

app.post('/api/auth/register', registerLimiter, async (req, res) => {
  const full_name = cleanText(req.body.full_name, 100);
  const phone_number = cleanNull(req.body.phone_number);
  const pin = cleanNull(req.body.pin);
  const role = cleanNull(req.body.role);
  const invite_code = cleanNull(req.body.invite_code);
  const unit_type = cleanText(req.body.unit_type, 100);
  const zone = cleanText(req.body.zone, 100);

  if (!full_name || !phone_number || !pin) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อ-นามสกุล เบอร์โทรศัพท์ และรหัส PIN ให้ครบถ้วน' });
  }
  if (!PHONE_RE.test(String(phone_number))) {
    return res.status(400).json({ error: 'รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง' });
  }
  if (!/^\d{6}$/.test(String(pin))) {
    return res.status(400).json({ error: 'รหัส PIN ต้องเป็นตัวเลข 6 หลัก' });
  }
  if (isWeakPin(String(pin))) {
    return res.status(400).json({ error: 'รหัส PIN เดาง่ายเกินไป (เช่น 123456, 000000) กรุณาตั้งใหม่' });
  }

  const wantsRescuer = role === 'rescuer';
  if (wantsRescuer) {
    if (!RESCUER_INVITE_CODE) {
      return res.status(403).json({ error: 'ยังไม่เปิดรับลงทะเบียนเจ้าหน้าที่หน่วยงานผ่านหน้านี้ (ติดต่อศูนย์บัญชาการหลัก)' });
    }
    if (!invite_code || !auth.safeEqual(invite_code, RESCUER_INVITE_CODE)) {
      return res.status(403).json({ error: 'รหัสยืนยันหน่วยงานไม่ถูกต้อง (ติดต่อศูนย์บัญชาการหลัก)' });
    }
  }

  const dbRole = wantsRescuer ? 'rescuer' : 'volunteer';
  const accessLevel = wantsRescuer || AUTO_APPROVE_VOLUNTEERS ? 'field' : 'pending';
  const storedName = `${full_name} [${unit_type || 'หน่วยปฏิบัติการ'}]`;
  const ALREADY = 'เบอร์นี้ลงทะเบียนแล้ว กรุณาเข้าสู่ระบบ หากลืม PIN ให้ติดต่อศูนย์บัญชาการเพื่อรีเซ็ต';

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const exists = await client.query(`SELECT 1 FROM field_credentials WHERE phone_number = $1`, [phone_number]);
    if (exists.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: ALREADY });
    }

    // เขียนทับได้เฉพาะแถวที่เป็น citizen (เคยแจ้ง SOS มาก่อน) ไม่แตะบัญชีเจ้าหน้าที่/บทบาทอื่น
    const userRes = await client.query(
      `INSERT INTO users (phone_number, full_name, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (phone_number) DO UPDATE
         SET full_name = EXCLUDED.full_name,
             role = EXCLUDED.role,
             updated_at = NOW()
         WHERE users.role = 'citizen'
       RETURNING user_id, phone_number, full_name, role`,
      [phone_number, storedName, dbRole]
    );
    if (userRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: ALREADY });
    }

    const credRes = await client.query(
      `INSERT INTO field_credentials (phone_number, pin_hash, role, unit_type, zone, access_level)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING team_id`,
      [phone_number, await auth.hashSecret(pin), dbRole, unit_type, zone, accessLevel]
    );
    await client.query('COMMIT');

    const acct = {
      ...userRes.rows[0],
      team_id: credRes.rows[0]?.team_id || null,
      unit_type, zone, access_level: accessLevel,
    };
    audit(req, 'auth.register', phone_number, { role: dbRole, access_level: accessLevel }, phone_number);

    res.status(201).json({
      message: accessLevel === 'pending'
        ? 'ลงทะเบียนสำเร็จ กรุณารอศูนย์บัญชาการอนุมัติก่อนเริ่มรับภารกิจ'
        : 'ลงทะเบียนสำเร็จ',
      token: auth.signToken(acct),
      user: publicUser(acct),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') return res.status(409).json({ error: ALREADY });
    console.error('Register error:', err);
    res.status(500).json({ error: 'ไม่สามารถลงทะเบียนได้' });
  } finally {
    client.release();
  }
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const phone_number = cleanNull(req.body.phone_number);
  const secret = cleanNull(req.body.pin !== undefined ? req.body.pin : req.body.password);
  const zone = cleanText(req.body.zone, 100);
  const unit_type = cleanText(req.body.unit_type, 100);

  if (!phone_number || !secret) {
    return res.status(400).json({ error: 'กรุณากรอกเบอร์โทรศัพท์และรหัสผ่าน/PIN' });
  }
  if (String(secret).length > 128 || String(phone_number).length > 30) {
    return res.status(400).json({ error: LOGIN_FAIL_MSG });
  }

  try {
    const credRes = await db.query(
      `SELECT c.pin_hash, c.role, c.unit_type, c.zone, c.team_id, c.access_level,
              c.failed_attempts, c.locked_until, c.disabled_at,
              u.user_id, u.full_name, u.phone_number
       FROM field_credentials c
       JOIN users u ON u.phone_number = c.phone_number
       WHERE c.phone_number = $1`,
      [phone_number]
    );
    const account = credRes.rows[0];

    if (!account) {
      await auth.verifySecret(secret, await auth.dummyHash()); // หน่วงเวลาเท่ากัน กันการเดาว่าเบอร์ไหนมีในระบบ
      audit(req, 'auth.login_failed', phone_number, { reason: 'unknown_phone' }, phone_number);
      return res.status(401).json({ error: LOGIN_FAIL_MSG });
    }

    if (account.locked_until && new Date(account.locked_until) > new Date()) {
      const mins = Math.ceil((new Date(account.locked_until) - new Date()) / 60000);
      audit(req, 'auth.login_locked', phone_number, null, phone_number);
      return res.status(429).json({ error: `ใส่รหัสผิดหลายครั้ง บัญชีถูกล็อกชั่วคราว กรุณารออีกประมาณ ${mins} นาที` });
    }

    const v = await auth.verifySecret(secret, account.pin_hash);
    if (!v.ok) {
      await db.query(
        `UPDATE field_credentials
         SET failed_attempts = CASE WHEN failed_attempts + 1 >= $2 THEN 0 ELSE failed_attempts + 1 END,
             locked_until = CASE WHEN failed_attempts + 1 >= $2 THEN NOW() + make_interval(mins => $3::int) ELSE locked_until END
         WHERE phone_number = $1`,
        [phone_number, auth.MAX_FAILED_ATTEMPTS, auth.LOCK_MINUTES]
      );
      audit(req, 'auth.login_failed', phone_number, { reason: 'bad_secret' }, phone_number);
      return res.status(401).json({ error: LOGIN_FAIL_MSG });
    }

    if (account.disabled_at) {
      return res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อศูนย์บัญชาการ' });
    }

    // ล็อกอินสำเร็จ: ล้างตัวนับ, อัปเกรดแฮชเก่า, อัปเดตเขตปฏิบัติงาน
    const newHash = v.needsRehash ? await auth.hashSecret(secret) : null;
    await db.query(
      `UPDATE field_credentials
       SET failed_attempts = 0, locked_until = NULL,
           pin_hash = COALESCE($2, pin_hash),
           zone = COALESCE($3, zone),
           updated_at = NOW()
       WHERE phone_number = $1`,
      [phone_number, newHash, zone]
    );
    auth.forgetAccount(phone_number);
    audit(req, 'auth.login', phone_number, null, phone_number);

    res.json({
      message: 'เข้าสู่ระบบสำเร็จ',
      token: auth.signToken(account),
      user: publicUser(account, { unit_type: unit_type || account.unit_type || '', zone: zone || account.zone || '' }),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ' });
  }
});

app.get('/api/auth/me', auth.requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// ============================================================================
// 0.5 ระบบส่งและดึงพิกัด GPS สดลงฐานข้อมูล PostGIS ถาวร
// ============================================================================
app.post('/api/field/beacon', ...approved, async (req, res) => {
  const phone_number = req.user.phone_number; // ใช้ตัวตนจาก token เท่านั้น ไม่รับจาก body
  const team_id = req.user.team_id || null;
  const zone = cleanText(req.body.zone, 100);
  const { latitude, longitude } = req.body;

  if (!phone_number || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: 'ข้อมูลพิกัดไม่ครบถ้วน' });
  }

  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);
  if (isNaN(lat) || isNaN(lng)) {
    return res.status(400).json({ error: 'รูปแบบพิกัดไม่ถูกต้อง' });
  }

  try {
    await db.query(
      `UPDATE field_credentials
       SET current_location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
           last_ping_at = NOW(),
           zone = COALESCE($3, zone),
           updated_at = NOW()
       WHERE phone_number = $4`,
      [lng, lat, zone, phone_number]
    );

    if (team_id) {
      await db.query(
        `UPDATE rescue_teams
         SET current_location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
             last_ping_at = NOW(),
             status = CASE WHEN status = 'offline' THEN 'available'::team_status ELSE status END,
             updated_at = NOW()
         WHERE team_id = $3`,
        [lng, lat, team_id]
      );
    }

    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Beacon error:', err);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตพิกัด GPS ได้' });
  }
});

app.post('/api/field/offline', auth.requireAuth, async (req, res) => {
  const phone_number = req.user.phone_number;

  try {
    const credRes = await db.query(
      `UPDATE field_credentials
       SET current_location = NULL,
           last_ping_at = NULL,
           updated_at = NOW()
       WHERE phone_number = $1
       RETURNING team_id`,
      [phone_number]
    );

    const teamId = credRes.rows[0]?.team_id;
    if (teamId) {
      await db.query(
        `UPDATE rescue_teams
         SET status = 'offline'::team_status,
             updated_at = NOW()
         WHERE team_id = $1`,
        [teamId]
      );
    }

    res.json({ status: 'offline' });
  } catch (err) {
    console.error('Offline error:', err);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตสถานะออกกะได้' });
  }
});

app.get('/api/field/units', ...approved, async (req, res) => {
  try {
    // ดึงหน่วยที่อัปเดตสัญญาณล่าสุดภายใน 5 นาทีจาก PostGIS
    const result = await db.query(`
      SELECT
        u.user_id,
        u.full_name,
        c.phone_number,
        c.role,
        c.unit_type,
        c.zone,
        c.team_id,
        ST_Y(c.current_location::geometry) AS latitude,
        ST_X(c.current_location::geometry) AS longitude,
        c.last_ping_at
      FROM field_credentials c
      JOIN users u ON u.phone_number = c.phone_number
      WHERE c.current_location IS NOT NULL
        AND c.last_ping_at >= NOW() - INTERVAL '5 minutes'
    `);
    res.json({ units: result.rows });
  } catch (err) {
    console.error('Fetch field units error:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงตำแหน่งหน่วยปฏิบัติการได้' });
  }
});

app.get('/api/teams', ...approved, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT team_id, team_name, vehicle_type, status
      FROM rescue_teams
      ORDER BY team_name ASC
    `);
    res.json({ teams: result.rows });
  } catch (err) {
    console.error('Error fetching teams:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงรายชื่อทีมปฏิบัติการได้' });
  }
});

// ============================================================================
// 1. API รับแจ้งเหตุฉุกเฉิน (POST /api/sos)
// ============================================================================
app.post('/api/sos', sosLimiter, async (req, res) => {
  const phone_number = cleanNull(req.body.phone_number);
  const full_name = cleanText(req.body.full_name, 100);
  const {
    latitude,
    longitude,
    needs = {},
    vulnerable_groups = {},
    total_victims = 1,
    battery_level = 100,
    source_channel = 'app_online',
  } = req.body;

  if (!phone_number || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: 'กรุณาระบุเบอร์โทรศัพท์และพิกัด GPS (latitude, longitude)' });
  }
  if (!PHONE_RE.test(String(phone_number))) {
    return res.status(400).json({ error: 'รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง' });
  }
  const _lat = parseFloat(latitude);
  const _lng = parseFloat(longitude);
  if (!(_lat >= -90 && _lat <= 90 && _lng >= -180 && _lng <= 180)) {
    return res.status(400).json({ error: 'พิกัด GPS ไม่ถูกต้อง' });
  }

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const userRes = await client.query(
      `INSERT INTO users (phone_number, full_name, role)
       VALUES ($1, $2, 'citizen')
       ON CONFLICT (phone_number) DO UPDATE
         SET full_name = CASE WHEN users.role = 'citizen'
                          THEN COALESCE(NULLIF(EXCLUDED.full_name, ''), users.full_name)
                          ELSE users.full_name END,
             updated_at = NOW()
       RETURNING user_id`,
      [phone_number, full_name || 'ผู้ประสบภัยฉุกเฉิน']
    );
    const reporterId = userRes.rows[0].user_id;

    const dupCheck = await client.query(
      `SELECT case_id, status FROM sos_cases
       WHERE status IN ('pending', 'claimed')
         AND reporter_id = $1
         AND ST_DWithin(
           location,
           ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
           15
         )
       LIMIT 1`,
      [reporterId, parseFloat(longitude), parseFloat(latitude)]
    );

    if (dupCheck.rows.length > 0) {
      const existingCaseId = dupCheck.rows[0].case_id;
      const updatedRes = await client.query(
        `UPDATE sos_cases
         SET needs = $1,
             vulnerable_groups = $2,
             total_victims = GREATEST(total_victims, $3),
             battery_level = $4,
             updated_at = NOW()
         WHERE case_id = $5
         RETURNING *`,
        [JSON.stringify(needs), JSON.stringify(vulnerable_groups), parseInt(total_victims, 10) || 1, parseInt(battery_level, 10) || 100, existingCaseId]
      );

      let mergedToken = null;
      const tk = await client.query(`SELECT track_token_hash FROM sos_cases WHERE case_id = $1`, [existingCaseId]);
      if (!tk.rows[0]?.track_token_hash) {
        mergedToken = auth.newTrackToken();
        await client.query(`UPDATE sos_cases SET track_token_hash = $1 WHERE case_id = $2`,
          [auth.hashToken(mergedToken), existingCaseId]);
      }

      await client.query('COMMIT');
      return res.status(200).json({
        message: 'อัปเดตข้อมูลในเคสเดิมที่มีอยู่แล้วเรียบร้อย',
        is_duplicate_merged: true,
        data: { ...stripSecrets(updatedRes.rows[0]), track_token: mergedToken },
      });
    }

    let priorityLevel = 2;
    if (
      vulnerable_groups.bedridden > 0 ||
      needs.evacuate === true ||
      battery_level < 15
    ) {
      priorityLevel = 1;
    }

    const trackToken = auth.newTrackToken();
    const insertCaseRes = await client.query(
      `INSERT INTO sos_cases (
        reporter_id, location, priority_level, status, needs, 
        vulnerable_groups, total_victims, battery_level, source_channel, track_token_hash
      )
      VALUES (
        $1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $4, 'pending', 
        $5, $6, $7, $8, $9, $10
      )
      RETURNING case_id, priority_level, status, total_victims, battery_level, created_at`,
      [
        reporterId,
        parseFloat(longitude),
        parseFloat(latitude),
        priorityLevel,
        JSON.stringify(needs),
        JSON.stringify(vulnerable_groups),
        parseInt(total_victims, 10) || 1,
        parseInt(battery_level, 10) || 100,
        source_channel,
        auth.hashToken(trackToken),
      ]
    );

    const newCase = insertCaseRes.rows[0];

    await client.query(
      `INSERT INTO case_logs (case_id, actor_id, new_status, note)
       VALUES ($1, $2, 'pending', $3)`,
      [newCase.case_id, reporterId, `แจ้งเหตุผ่านช่องทาง ${source_channel}`]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'ส่งสัญญาณขอความช่วยเหลือสำเร็จ',
      is_duplicate_merged: false,
      data: { ...newCase, track_token: trackToken },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error creating SOS case:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการบันทึกข้อมูลแจ้งเหตุ' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 2. API ค้นหาเคสในรัศมีรอบตัว
// ============================================================================
app.get('/api/sos/nearby', ...approved, async (req, res) => {
  const { lat, lng, radius = 50000 } = req.query;

  if (!lat || !lng) {
    return res.status(400).json({ error: 'กรุณาระบุพิกัด lat และ lng' });
  }

  try {
    const result = await db.query(
      `SELECT 
        c.case_id,
        u.phone_number,
        u.full_name,
        c.priority_level,
        c.status,
        c.assigned_team_id,
        t.team_name AS assigned_team_name,
        (
          SELECT note FROM case_logs l
          WHERE l.case_id = c.case_id AND l.new_status = 'claimed'
          ORDER BY l.created_at DESC LIMIT 1
        ) AS dispatch_note,
        c.needs,
        c.vulnerable_groups,
        c.total_victims,
        c.battery_level,
        c.proof_photo_url,
        ST_Y(c.location::geometry) AS latitude,
        ST_X(c.location::geometry) AS longitude,
        ROUND(ST_Distance(
          c.location, 
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
        )) AS distance_meters,
        c.created_at
      FROM sos_cases c
      LEFT JOIN users u ON c.reporter_id = u.user_id
      LEFT JOIN rescue_teams t ON c.assigned_team_id = t.team_id
      WHERE c.status IN ('pending', 'claimed')
        AND ST_DWithin(
          c.location,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
          $3
        )
      ORDER BY 
        CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END ASC,
        c.priority_level ASC, 
        distance_meters ASC`,
      [parseFloat(lng), parseFloat(lat), parseInt(radius, 10)]
    );

    res.json({
      count: result.rows.length,
      cases: result.rows,
    });
  } catch (err) {
    console.error('Error fetching nearby cases:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลเคสใกล้เคียงได้' });
  }
});

// ============================================================================
// 2.5 API ติดตามสถานะเคส & ตำแหน่งกู้ภัยแบบเรียลไทม์สำหรับประชาชน (GET /api/sos/track/:phone)
// ============================================================================
app.get('/api/sos/track/:phone', trackLimiter, async (req, res) => {
  const phone = cleanNull(req.params.phone);
  if (!phone) {
    return res.status(400).json({ error: 'กรุณาระบุเบอร์โทรศัพท์' });
  }

  try {
    // 1. ดึงเคสล่าสุดของผู้แจ้งเหตุเบอร์นี้
    const caseRes = await db.query(
      `SELECT 
        c.case_id,
        u.phone_number,
        u.full_name,
        c.priority_level,
        c.status,
        c.assigned_team_id,
        t.team_name AS assigned_team_name,
        c.needs,
        c.vulnerable_groups,
        c.total_victims,
        c.battery_level,
        c.proof_photo_url,
        ST_Y(c.location::geometry) AS latitude,
        ST_X(c.location::geometry) AS longitude,
        c.created_at,
        c.updated_at,
        c.resolved_at,
        c.track_token_hash
      FROM sos_cases c
      JOIN users u ON c.reporter_id = u.user_id
      LEFT JOIN rescue_teams t ON c.assigned_team_id = t.team_id
      WHERE u.phone_number = $1
      ORDER BY c.created_at DESC
      LIMIT 1`,
      [phone]
    );

    // ต้องมีรหัสติดตามที่ออกให้ตอนแจ้งเหตุ (ส่งใน header X-Track-Token) จึงจะดูสถานะ/ตำแหน่งกู้ภัยได้
    // ตอบ 404 เหมือนกันทั้งกรณีไม่พบเคสและรหัสผิด เพื่อไม่ให้เดาได้ว่าเบอร์ไหนเคยแจ้งเหตุ
    const NOT_FOUND = 'ไม่พบประวัติการแจ้งเหตุ หรือรหัสติดตามจากอุปกรณ์นี้ไม่ถูกต้อง';
    if (caseRes.rows.length === 0) {
      return res.status(404).json({ error: NOT_FOUND });
    }

    const sosCase = caseRes.rows[0];
    const presented = req.get('x-track-token');
    if (!presented || !sosCase.track_token_hash || !auth.safeEqual(auth.hashToken(presented), sosCase.track_token_hash)) {
      return res.status(404).json({ error: NOT_FOUND });
    }
    delete sosCase.track_token_hash;

    // 2. ดึงประวัติการดำเนินการ (Timeline Logs)
    const logsRes = await db.query(
      `SELECT l.new_status, l.note, l.created_at, u.full_name AS actor_name
       FROM case_logs l
       LEFT JOIN users u ON l.actor_id = u.user_id
       WHERE l.case_id = $1
       ORDER BY l.created_at ASC`,
      [sosCase.case_id]
    );

    // 3. ค้นหาพิกัด GPS สดของเจ้าหน้าที่กู้ภัย/อาสาที่รับเคสนี้ (ถ้ามีคนรับงานแล้ว)
    let rescuerLocation = null;
    if (sosCase.status === 'claimed') {
      // หา actor_id ล่าสุดที่กดรับงาน (claimed)
      const claimActorRes = await db.query(
        `SELECT u.phone_number, u.full_name
         FROM case_logs l
         JOIN users u ON l.actor_id = u.user_id
         WHERE l.case_id = $1 AND l.new_status = 'claimed'
         ORDER BY l.created_at DESC
         LIMIT 1`,
        [sosCase.case_id]
      );

      if (claimActorRes.rows.length > 0) {
        const rescuerPhone = claimActorRes.rows[0].phone_number;
        const gpsRes = await db.query(
          `SELECT 
            u.full_name,
            c.phone_number,
            c.role,
            c.unit_type,
            ST_Y(c.current_location::geometry) AS latitude,
            ST_X(c.current_location::geometry) AS longitude,
            ROUND(ST_Distance(
              c.current_location,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
            )) AS distance_meters,
            c.last_ping_at
          FROM field_credentials c
          JOIN users u ON u.phone_number = c.phone_number
          WHERE c.phone_number = $3
            AND c.current_location IS NOT NULL
            AND c.last_ping_at >= NOW() - INTERVAL '10 minutes'`,
          [sosCase.longitude, sosCase.latitude, rescuerPhone]
        );
        if (gpsRes.rows.length > 0) {
          rescuerLocation = gpsRes.rows[0];
        }
      }
    }

    res.json({
      case: sosCase,
      logs: logsRes.rows,
      rescuer: rescuerLocation
    });
  } catch (err) {
    console.error('Track SOS error:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลติดตามสถานะได้' });
  }
});

// ============================================================================
// 3. API รับเคส / จ่ายงาน (PATCH /api/sos/:caseId/claim)
// ============================================================================
app.patch('/api/sos/:caseId/claim', ...approved, async (req, res) => {
  const caseId = cleanUuid(req.params.caseId);
  // ภาคสนามรับงานในนามทีมของตัวเองเท่านั้น ศูนย์ใหญ่/หัวหน้าพื้นที่เลือกทีมที่จะมอบหมายได้
  const targetTeamId = isCommand(req.user) ? cleanUuid(req.body.team_id) : (req.user.team_id || null);
  const actorUserId = req.user.user_id;
  const dispatch_note = cleanText(req.body.dispatch_note, 300);

  if (!caseId) {
    return res.status(400).json({ error: 'รหัสเคสไม่ถูกต้อง' });
  }

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const prevRes = await client.query(
      `SELECT status FROM sos_cases WHERE case_id = $1`,
      [caseId]
    );
    const previousStatus = prevRes.rows[0]?.status || 'pending';

    const claimRes = await client.query(
      `UPDATE sos_cases
       SET status = 'claimed',
           assigned_team_id = COALESCE($1, assigned_team_id),
           updated_at = NOW()
       WHERE case_id = $2
         AND status IN ('pending', 'claimed')
       RETURNING *`,
      [targetTeamId, caseId]
    );

    if (claimRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'ไม่พบเคสหรือเคสนี้ถูกปิดไปแล้ว',
      });
    }

    if (targetTeamId) {
      await client.query(
        `UPDATE rescue_teams SET status = 'busy'::team_status, updated_at = NOW() WHERE team_id = $1`,
        [targetTeamId]
      );
    }

    const logNote = dispatch_note || 'รับภารกิจโดยหน่วยปฏิบัติการ';
    await client.query(
      `INSERT INTO case_logs (case_id, actor_id, previous_status, new_status, note)
       VALUES ($1, $2, $3, 'claimed', $4)`,
      [caseId, actorUserId, previousStatus, logNote]
    );

    await client.query('COMMIT');

    res.json({
      message: 'มอบหมายภารกิจสำเร็จ',
      data: stripSecrets(claimRes.rows[0]),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error claiming/dispatching case:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการมอบหมายงาน' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 4. ปิดเคส / ช่วยเหลือสำเร็จแล้ว (PATCH /api/sos/:id/resolve)
// ============================================================================
app.patch('/api/sos/:id/resolve', ...approved, async (req, res) => {
  const id = cleanUuid(req.params.id);
  const actorUserId = req.user.user_id;
  const proofPhotoUrl = cleanPhotoUrl(req.body.proof_photo_url);
  const note = cleanText(req.body.note, 300);

  if (!id) {
    return res.status(400).json({ error: 'รหัสเคสไม่ถูกต้อง' });
  }

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const prevRes = await client.query(
      `SELECT status, assigned_team_id FROM sos_cases WHERE case_id = $1`,
      [id]
    );
    const previousStatus = prevRes.rows[0]?.status || 'claimed';
    const assignedTeamId = prevRes.rows[0]?.assigned_team_id || null;

    // ภาคสนามปิดได้เฉพาะเคสของทีมตัวเอง หรือเคสที่ตัวเองเป็นคนรับงาน
    if (!isCommand(req.user)) {
      const claimer = await client.query(
        `SELECT actor_id FROM case_logs WHERE case_id = $1 AND new_status = 'claimed' ORDER BY created_at DESC LIMIT 1`,
        [id]
      );
      const mine = (assignedTeamId && assignedTeamId === req.user.team_id) ||
                   claimer.rows[0]?.actor_id === req.user.user_id;
      if (!mine) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'ปิดเคสได้เฉพาะเคสที่หน่วยของคุณรับผิดชอบ', code: 'FORBIDDEN' });
      }
    }

    const updateRes = await client.query(
      `UPDATE sos_cases 
       SET status = 'resolved',
           proof_photo_url = COALESCE($1, proof_photo_url),
           resolved_at = NOW(),
           updated_at = NOW()
       WHERE case_id = $2 AND status != 'resolved'
       RETURNING *`,
      [proofPhotoUrl, id]
    );

    if (updateRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'ไม่พบเคสหรือเคสนี้ถูกปิดไปแล้ว' });
    }

    if (assignedTeamId) {
      await client.query(
        `UPDATE rescue_teams SET status = 'available'::team_status, updated_at = NOW() WHERE team_id = $1`,
        [assignedTeamId]
      );
    }

    await client.query(
      `INSERT INTO case_logs (case_id, actor_id, previous_status, new_status, note)
       VALUES ($1, $2, $3, 'resolved', $4)`,
      [id, actorUserId, previousStatus, note || 'เข้าช่วยเหลือและอพยพผู้ประสบภัยสำเร็จ']
    );

    await client.query('COMMIT');
    res.json({ message: 'ปิดเคสสำเร็จ', data: stripSecrets(updateRes.rows[0]) });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error resolving case:', err);
    res.status(500).json({ error: 'ไม่สามารถปิดเคสได้' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 5. ศูนย์พักพิง: ดึงข้อมูล / เพิ่มใหม่ / อัปเดตผู้เข้าพัก / ปิดศูนย์
// ============================================================================
app.get('/api/shelters', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        shelter_id, name, max_capacity AS capacity, current_occupancy, has_medical_staff, is_active,
        ST_Y(location::geometry) AS latitude,
        ST_X(location::geometry) AS longitude
      FROM shelters
      WHERE is_active = true
      ORDER BY name ASC
    `);
    res.json({ shelters: result.rows });
  } catch (err) {
    console.error('Error fetching shelters:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลศูนย์พักพิงได้' });
  }
});

app.post('/api/shelters', ...command, async (req, res) => {
  try {
    const name = cleanText(req.body.name, 150);
    const address = cleanText(req.body.address, 300);
    const contact_phone = cleanText(req.body.contact_phone, 30);
    const { capacity, current_occupancy, latitude, longitude } = req.body;

    if (!name || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อศูนย์พักพิงและพิกัด' });
    }

    const extra = [address, contact_phone].filter(Boolean).join(' • ');
    const fullName = extra ? `${name} (${extra})` : name;

    const query = `
      INSERT INTO shelters (name, location, max_capacity, current_occupancy, has_medical_staff, is_active)
      VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $4, $5, true, true)
      RETURNING shelter_id, name, max_capacity AS capacity, current_occupancy;
    `;
    const result = await db.query(query, [
      fullName,
      parseFloat(longitude),
      parseFloat(latitude),
      parseInt(capacity, 10) || 100,
      parseInt(current_occupancy, 10) || 0
    ]);
    res.status(201).json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    console.error('Error creating shelter:', err);
    res.status(500).json({ error: 'ไม่สามารถบันทึกศูนย์พักพิงได้' });
  }
});

app.patch('/api/shelters/:id', ...command, async (req, res) => {
  try {
    const id = cleanUuid(req.params.id);
    const { current_occupancy, is_active } = req.body;

    if (!id) {
      return res.status(400).json({ error: 'รหัสศูนย์พักพิงไม่ถูกต้อง' });
    }

    if (is_active === false) {
      await db.query(`UPDATE shelters SET is_active = false, updated_at = NOW() WHERE shelter_id = $1`, [id]);
      return res.json({ status: 'success', message: 'ปิดศูนย์พักพิงเรียบร้อย' });
    }

    const result = await db.query(
      `UPDATE shelters SET current_occupancy = $1, updated_at = NOW() WHERE shelter_id = $2 RETURNING shelter_id, name, max_capacity AS capacity, current_occupancy`,
      [parseInt(current_occupancy, 10) || 0, id]
    );
    res.json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    console.error('Error updating shelter:', err);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตศูนย์พักพิงได้' });
  }
});

// ============================================================================
// 6. จุดน้ำท่วม: ดึงข้อมูล / เพิ่มใหม่ / ปิดหมุดเมื่อน้ำลด
// ============================================================================
app.get('/api/hazards', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        hazard_id, hazard_type, water_depth_cm, description, expires_at,
        ST_Y(geometry::geometry) AS latitude,
        ST_X(geometry::geometry) AS longitude
      FROM road_hazards
      WHERE expires_at IS NULL OR expires_at > NOW()
    `);
    res.json({ hazards: result.rows });
  } catch (err) {
    console.error('Error fetching hazards:', err);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลจุดอันตรายได้' });
  }
});

app.post('/api/hazards', ...approved, async (req, res) => {
  try {
    const reported_by = req.user.user_id;
    const description = cleanText(req.body.description, 300);
    const { water_depth_cm, latitude, longitude } = req.body;
    const hazard_type = cleanText(req.body.hazard_type, 50);
    const depth = parseInt(water_depth_cm, 10) || 0;
    const validType = hazard_type === 'power_line' ? 'power_line' : 'deep_water';

    const query = `
      INSERT INTO road_hazards (reported_by, hazard_type, geometry, water_depth_cm, description, expires_at)
      VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, NOW() + INTERVAL '24 hours')
      RETURNING hazard_id, hazard_type, water_depth_cm, description;
    `;
    const result = await db.query(query, [
      reported_by,
      validType,
      parseFloat(longitude),
      parseFloat(latitude),
      depth,
      description
    ]);
    res.status(201).json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    console.error('Error creating hazard:', err);
    res.status(500).json({ error: 'ไม่สามารถบันทึกจุดน้ำท่วมได้' });
  }
});

app.patch('/api/hazards/:id/close', ...command, async (req, res) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'รหัสจุดเฝ้าระวังไม่ถูกต้อง' });
    }
    await db.query(`UPDATE road_hazards SET expires_at = NOW() WHERE hazard_id = $1`, [id]);
    res.json({ status: 'success', message: 'ปิดจุดเฝ้าระวังน้ำท่วมเรียบร้อย' });
  } catch (err) {
    console.error('Error closing hazard:', err);
    res.status(500).json({ error: 'ไม่สามารถปิดจุดเฝ้าระวังได้' });
  }
});

// ตัวดักข้อผิดพลาดกลาง (เช่น JSON ที่ส่งมาผิดรูปแบบ)
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง' });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 AquaSafe API Server กำลังทำงานที่ http://localhost:${PORT}`);
});