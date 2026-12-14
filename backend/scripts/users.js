// เครื่องมือจัดการบัญชีสำหรับผู้ดูแลระบบ (รันบนเครื่องที่มี .env ชี้ไปยังฐานข้อมูลจริง)
//
//   npm run users -- create-command 0812345678 "ชื่อ นามสกุล" [hq|area_lead]
//   npm run users -- list [pending|all]
//   npm run users -- approve 0812345678 [field|area_lead]
//   npm run users -- set-level 0812345678 <hq|area_lead|field|pending>
//   npm run users -- disable 0812345678
//   npm run users -- enable 0812345678
//   npm run users -- reset-secret 0812345678
const readline = require('readline');
const db = require('../src/db');
const { hashSecret } = require('../src/auth');

const LEVELS = ['hq', 'area_lead', 'field', 'pending'];

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(question, (answer) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer); });
    if (hidden) rl._writeToOutput = () => {}; // ไม่แสดงตัวอักษรที่พิมพ์
  });
}

async function askSecret(isCommand) {
  const min = isCommand ? 12 : 6;
  const first = await ask(isCommand ? 'ตั้งรหัสผ่าน (อย่างน้อย 12 ตัวอักษร): ' : 'ตั้ง PIN 6 หลัก: ', true);
  if (isCommand ? first.length < min : !/^\d{6}$/.test(first)) {
    throw new Error(isCommand ? 'รหัสผ่านสั้นเกินไป (ต้องอย่างน้อย 12 ตัวอักษร)' : 'PIN ต้องเป็นตัวเลข 6 หลัก');
  }
  const again = await ask('พิมพ์ซ้ำอีกครั้ง: ', true);
  if (first !== again) throw new Error('ค่าที่พิมพ์ซ้ำไม่ตรงกัน');
  return first;
}

async function log(action, phone, detail) {
  await db.query(
    `INSERT INTO audit_logs (actor_phone, actor_level, action, target, detail) VALUES ('cli', 'admin', $1, $2, $3)`,
    [action, phone, detail ? JSON.stringify(detail) : null]
  );
}

async function setLevel(phone, level) {
  if (!LEVELS.includes(level)) throw new Error(`ระดับสิทธิ์ต้องเป็นหนึ่งใน: ${LEVELS.join(', ')}`);
  const r = await db.query(`UPDATE field_credentials SET access_level = $1, updated_at = NOW() WHERE phone_number = $2`, [level, phone]);
  if (r.rowCount === 0) throw new Error('ไม่พบเบอร์นี้ในระบบ');
  await log('cli.set_level', phone, { level });
  console.log(`ตั้งสิทธิ์ ${phone} เป็น ${level} แล้ว (มีผลภายใน ~15 วินาที)`);
}

const commands = {
  async 'create-command'(phone, name, level = 'hq') {
    if (!phone || !name) throw new Error('ใช้: create-command <เบอร์> "<ชื่อ>" [hq|area_lead]');
    if (!['hq', 'area_lead'].includes(level)) throw new Error('level ต้องเป็น hq หรือ area_lead');
    const secret = await askSecret(true);
    const hash = await hashSecret(secret);
    const label = `${name} [${level === 'hq' ? 'ศูนย์ใหญ่' : 'หัวหน้าพื้นที่'}]`;
    await db.query(
      `INSERT INTO users (phone_number, full_name, role) VALUES ($1, $2, 'rescuer')
       ON CONFLICT (phone_number) DO UPDATE SET full_name = EXCLUDED.full_name, role = 'rescuer', updated_at = NOW()`,
      [phone, label]
    );
    await db.query(
      `INSERT INTO field_credentials (phone_number, pin_hash, role, unit_type, access_level)
       VALUES ($1, $2, 'rescuer', $3, $4)
       ON CONFLICT (phone_number) DO UPDATE
         SET pin_hash = EXCLUDED.pin_hash, access_level = EXCLUDED.access_level,
             failed_attempts = 0, locked_until = NULL, disabled_at = NULL, updated_at = NOW()`,
      [phone, hash, level === 'hq' ? 'ศูนย์ใหญ่' : 'หัวหน้าพื้นที่', level]
    );
    await log('cli.create_command', phone, { level });
    console.log(`สร้างบัญชี ${level} สำหรับ ${phone} เรียบร้อย`);
  },

  async list(which = 'pending') {
    const r = await db.query(
      `SELECT c.phone_number, u.full_name, c.access_level, c.zone, c.disabled_at, c.created_at
       FROM field_credentials c JOIN users u ON u.phone_number = c.phone_number
       ${which === 'all' ? '' : `WHERE c.access_level = 'pending'`}
       ORDER BY c.created_at DESC LIMIT 200`
    );
    if (!r.rows.length) return console.log(which === 'all' ? 'ไม่มีบัญชี' : 'ไม่มีบัญชีที่รออนุมัติ');
    console.table(r.rows.map((x) => ({
      เบอร์: x.phone_number, ชื่อ: x.full_name, สิทธิ์: x.access_level, เขต: x.zone || '-',
      ระงับ: x.disabled_at ? 'ใช่' : '', สมัครเมื่อ: x.created_at && new Date(x.created_at).toLocaleString('th-TH'),
    })));
  },

  async approve(phone, level = 'field') {
    if (!['field', 'area_lead'].includes(level)) throw new Error('approve รองรับ field หรือ area_lead เท่านั้น');
    await setLevel(phone, level);
  },
  async 'set-level'(phone, level) { await setLevel(phone, level); },

  async disable(phone) {
    const r = await db.query(`UPDATE field_credentials SET disabled_at = NOW() WHERE phone_number = $1`, [phone]);
    if (!r.rowCount) throw new Error('ไม่พบเบอร์นี้ในระบบ');
    await log('cli.disable', phone);
    console.log(`ระงับ ${phone} แล้ว (token เดิมใช้ไม่ได้ภายใน ~15 วินาที)`);
  },
  async enable(phone) {
    const r = await db.query(`UPDATE field_credentials SET disabled_at = NULL, failed_attempts = 0, locked_until = NULL WHERE phone_number = $1`, [phone]);
    if (!r.rowCount) throw new Error('ไม่พบเบอร์นี้ในระบบ');
    await log('cli.enable', phone);
    console.log(`เปิดใช้งาน ${phone} อีกครั้งแล้ว`);
  },

  async 'reset-secret'(phone) {
    const found = await db.query(`SELECT access_level FROM field_credentials WHERE phone_number = $1`, [phone]);
    if (!found.rowCount) throw new Error('ไม่พบเบอร์นี้ในระบบ');
    const isCommand = ['hq', 'area_lead'].includes(found.rows[0].access_level);
    const hash = await hashSecret(await askSecret(isCommand));
    await db.query(
      `UPDATE field_credentials SET pin_hash = $1, failed_attempts = 0, locked_until = NULL, updated_at = NOW() WHERE phone_number = $2`,
      [hash, phone]
    );
    await log('cli.reset_secret', phone);
    console.log(`รีเซ็ตรหัสของ ${phone} แล้ว`);
  },
};

(async () => {
  const [cmd, ...args] = process.argv.slice(2);
  if (!commands[cmd]) {
    console.log('คำสั่งที่ใช้ได้:', Object.keys(commands).join(', '));
    process.exit(cmd ? 1 : 0);
  }
  await commands[cmd](...args);
  process.exit(0);
})().catch((e) => { console.error('ผิดพลาด:', e.message); process.exit(1); });
