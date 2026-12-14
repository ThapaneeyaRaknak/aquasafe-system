const { Pool } = require('pg');
require('dotenv').config();

// เดิมตั้ง rejectUnauthorized:false ซึ่งไม่ตรวจใบรับรอง SSL ของฐานข้อมูล
// ตั้ง DB_SSL_STRICT=true เพื่อเปิดการตรวจจริง (ถ้าผู้ให้บริการฐานข้อมูลรองรับ)
const strict = process.env.DB_SSL_STRICT === 'true';
if (!strict && process.env.NODE_ENV === 'production') {
  console.warn('⚠️  DB_SSL_STRICT ยังไม่เปิด: การเชื่อมต่อฐานข้อมูลไม่ตรวจใบรับรอง SSL');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: strict }
});

// ไม่ปิดเซิร์ฟเวอร์เมื่อ connection ว่างหลุด (ผู้ให้บริการฐานข้อมูลมักตัด idle connection)
// pool จะสร้าง connection ใหม่ให้เองในคำสั่งถัดไป
pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err.message);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  getClient: () => pool.connect(),
};
