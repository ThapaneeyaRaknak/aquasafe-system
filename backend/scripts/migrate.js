// ใช้งาน: npm run migrate   (รันไฟล์ .sql ใน migrations/ ตามลำดับชื่อ)
const fs = require('fs');
const path = require('path');
const db = require('../src/db');

(async () => {
  const dir = path.join(__dirname, '../migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    console.log('รัน', f);
    await db.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  }
  console.log('เสร็จสิ้น');
  process.exit(0);
})().catch((e) => { console.error('ผิดพลาด:', e.message); process.exit(1); });
