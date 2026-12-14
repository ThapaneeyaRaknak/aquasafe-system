# AquaSafe — ขั้นที่ 1: ความปลอดภัยพื้นฐาน

## ติดตั้ง (ทำตามลำดับ)

1. **สำรองฐานข้อมูลก่อน** แล้วคัดลอกไฟล์ในโฟลเดอร์นี้ทับของเดิม
   - `.gitignore` → โฟลเดอร์รากของโปรเจกต์ (ไฟล์เดิมที่ชื่อ `_gitignore` มีคำสั่ง echo อยู่ข้างใน ไม่ใช่ตัว .gitignore จริง)
   - `backend/` → ทับ `src/index.js`, `src/db.js`, `package.json` และเพิ่ม `src/auth.js`, `scripts/`, `migrations/`
   - `frontend/api-auth.js` → วางข้าง `index.html`, `field.html`, `sos.html`
2. `cd backend && npm install`
3. สร้างไฟล์ `.env` จาก `.env.example` แล้วกรอกค่า
   - `JWT_SECRET` สร้างด้วย `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   - `RESCUER_INVITE_CODE` ตั้งรหัสใหม่ (รหัสเดิม `RESCUE-HQ-2026` เคยอยู่ในซอร์สโค้ด ให้ถือว่ารั่วแล้ว)
   - ถ้าเคย commit ไฟล์ `.env` ขึ้น Git/GitHub ให้เปลี่ยนรหัสผ่านฐานข้อมูลด้วย
4. `npm run migrate` (รันซ้ำได้ ปลอดภัย บัญชีเดิมยังใช้ได้ทั้งหมด)
5. สร้างบัญชีศูนย์ใหญ่: `npm run users -- create-command 08XXXXXXXX "ชื่อ นามสกุล" hq`
6. เพิ่มหนึ่งบรรทัดใน `<head>` ของแต่ละหน้า **ก่อน** แท็ก script อื่น
   - `index.html`: `<script src="/api-auth.js" data-app="hq"></script>`
   - `field.html`: `<script src="/api-auth.js" data-app="field"></script>`
   - `sos.html`: `<script src="/api-auth.js" data-app="citizen"></script>`
7. `npm start`

## จัดการบัญชี
```
npm run users -- list                 # ดูรายชื่ออาสาที่รออนุมัติ
npm run users -- approve 08XXXXXXXX   # อนุมัติ (หรือ approve 08XXXXXXXX area_lead)
npm run users -- disable 08XXXXXXXX   # ระงับบัญชี
npm run users -- reset-secret 08XXXXXXXX
```

## สิ่งที่เปลี่ยนพฤติกรรม
- ทุกคนต้องล็อกอินใหม่หนึ่งครั้ง
- อาสาสมัครที่สมัครใหม่จะ "รออนุมัติ" จนกว่าศูนย์ใหญ่อนุมัติ (ตั้ง `AUTO_APPROVE_VOLUNTEERS=true` เพื่อกลับไปแบบเดิม)
- ประชาชนที่แจ้ง SOS ไว้ก่อนอัปเกรดจะติดตามสถานะไม่ได้จนกว่าจะแจ้งซ้ำจุดเดิม (ระบบออกรหัสติดตามให้ตอนนั้น)
- ภาคสนามรับงานในนามทีมของตัวเองเท่านั้น (`field.html` เดิมฝัง team_id ตัวอย่างไว้ ซึ่งถูกเมินแล้ว)
