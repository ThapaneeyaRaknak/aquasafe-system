const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const db = require('./db');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const frontendPath = fs.existsSync(path.join(__dirname, '../frontend'))
  ? path.join(__dirname, '../frontend')
  : path.join(__dirname, '../../frontend');
app.use(express.static(frontendPath));

const AGENCY_INVITE_CODE = 'RESCUE-HQ-2026';

function hashPin(pin) {
  return crypto.createHash('sha256').update(String(pin)).digest('hex');
}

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

function cleanUuid(val) {
  const cleaned = cleanNull(val);
  if (!cleaned) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(cleaned) ? cleaned : null;
}

// ============================================================================
// 0. ระบบลงทะเบียน & เข้าสู่ระบบสำหรับเจ้าหน้าที่และอาสาสมัคร
// ============================================================================
app.post('/api/auth/register', async (req, res) => {
  const full_name = cleanNull(req.body.full_name);
  const phone_number = cleanNull(req.body.phone_number);
  const pin = cleanNull(req.body.pin);
  const role = cleanNull(req.body.role);
  const invite_code = cleanNull(req.body.invite_code);
  const unit_type = cleanNull(req.body.unit_type);
  const zone = cleanNull(req.body.zone);

  if (!full_name || !phone_number || !pin) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อ-นามสกุล เบอร์โทรศัพท์ และรหัส PIN ให้ครบถ้วน' });
  }
  if (!/^\d{6}$/.test(String(pin))) {
    return res.status(400).json({ error: 'รหัส PIN ต้องเป็นตัวเลข 6 หลัก' });
  }
  if (role === 'rescuer' && invite_code !== AGENCY_INVITE_CODE) {
    return res.status(403).json({ error: 'รหัสยืนยันหน่วยงานไม่ถูกต้อง (ติดต่อศูนย์บัญชาการหลัก)' });
  }

  const dbRole = role === 'rescuer' ? 'rescuer' : 'volunteer';
  const storedName = `${full_name} [${unit_type || 'หน่วยปฏิบัติการ'}]`;

  try {
    const userRes = await db.query(
      `INSERT INTO users (phone_number, full_name, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (phone_number) DO UPDATE
         SET full_name = EXCLUDED.full_name,
             role = EXCLUDED.role,
             updated_at = NOW()
       RETURNING user_id, phone_number, full_name, role`,
      [phone_number, storedName, dbRole]
    );

    const credRes = await db.query(
      `INSERT INTO field_credentials (phone_number, pin_hash, role, unit_type, zone)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (phone_number) DO UPDATE
         SET pin_hash = EXCLUDED.pin_hash,
             role = EXCLUDED.role,
             unit_type = EXCLUDED.unit_type,
             zone = EXCLUDED.zone,
             updated_at = NOW()
       RETURNING team_id`,
      [phone_number, hashPin(pin), dbRole, unit_type, zone]
    );

    res.status(201).json({
      message: 'ลงทะเบียนสำเร็จ',
      user: {
        ...userRes.rows[0],
        team_id: credRes.rows[0]?.team_id || null,
        unit_type: unit_type || '',
        zone: zone || ''
      }
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'ไม่สามารถลงทะเบียนได้: ' + err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const phone_number = cleanNull(req.body.phone_number);
  const pin = cleanNull(req.body.pin);
  const zone = cleanNull(req.body.zone);
  const unit_type = cleanNull(req.body.unit_type);

  if (!phone_number || !pin) {
    return res.status(400).json({ error: 'กรุณากรอกเบอร์โทรศัพท์และรหัส PIN' });
  }

  try {
    const credRes = await db.query(
      `SELECT c.pin_hash, c.role, c.unit_type, c.zone, c.team_id, u.user_id, u.full_name, u.phone_number
       FROM field_credentials c
       JOIN users u ON u.phone_number = c.phone_number
       WHERE c.phone_number = $1`,
      [phone_number]
    );

    if (credRes.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบเบอร์โทรศัพท์นี้ในระบบ กรุณาลงทะเบียนก่อนเข้าใช้งาน' });
    }

    const account = credRes.rows[0];
    if (account.pin_hash !== hashPin(pin)) {
      return res.status(401).json({ error: 'รหัส PIN 6 หลักไม่ถูกต้อง' });
    }

    if (zone) {
      await db.query(
        `UPDATE field_credentials SET zone = $1, updated_at = NOW() WHERE phone_number = $2`,
        [zone, phone_number]
      );
    }

    res.json({
      message: 'เข้าสู่ระบบสำเร็จ',
      user: {
        user_id: account.user_id,
        team_id: account.team_id || null,
        full_name: account.full_name,
        phone_number: account.phone_number,
        role: account.role,
        unit_type: unit_type || account.unit_type,
        zone: zone || account.zone
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ: ' + err.message });
  }
});

// ============================================================================
// 0.5 ระบบส่งและดึงพิกัด GPS สดลงฐานข้อมูล PostGIS ถาวร
// ============================================================================
app.post('/api/field/beacon', async (req, res) => {
  const phone_number = cleanNull(req.body.phone_number);
  const team_id = cleanUuid(req.body.team_id);
  const zone = cleanNull(req.body.zone);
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

app.post('/api/field/offline', async (req, res) => {
  const phone_number = cleanNull(req.body.phone_number);
  if (!phone_number) {
    return res.json({ status: 'offline' });
  }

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

app.get('/api/field/units', async (req, res) => {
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

app.get('/api/teams', async (req, res) => {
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
app.post('/api/sos', async (req, res) => {
  const phone_number = cleanNull(req.body.phone_number);
  const full_name = cleanNull(req.body.full_name);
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

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const userRes = await client.query(
      `INSERT INTO users (phone_number, full_name, role)
       VALUES ($1, $2, 'citizen')
       ON CONFLICT (phone_number) DO UPDATE
         SET full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), users.full_name),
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

      await client.query('COMMIT');
      return res.status(200).json({
        message: 'อัปเดตข้อมูลในเคสเดิมที่มีอยู่แล้วเรียบร้อย',
        is_duplicate_merged: true,
        data: updatedRes.rows[0],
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

    const insertCaseRes = await client.query(
      `INSERT INTO sos_cases (
        reporter_id, location, priority_level, status, needs, 
        vulnerable_groups, total_victims, battery_level, source_channel
      )
      VALUES (
        $1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $4, 'pending', 
        $5, $6, $7, $8, $9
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
      data: newCase,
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
app.get('/api/sos/nearby', async (req, res) => {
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
app.get('/api/sos/track/:phone', async (req, res) => {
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
        c.resolved_at
      FROM sos_cases c
      JOIN users u ON c.reporter_id = u.user_id
      LEFT JOIN rescue_teams t ON c.assigned_team_id = t.team_id
      WHERE u.phone_number = $1
      ORDER BY c.created_at DESC
      LIMIT 1`,
      [phone]
    );

    if (caseRes.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบประวัติการแจ้งเหตุของเบอร์โทรศัพท์นี้' });
    }

    const sosCase = caseRes.rows[0];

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
app.patch('/api/sos/:caseId/claim', async (req, res) => {
  const caseId = cleanUuid(req.params.caseId);
  const targetTeamId = cleanUuid(req.body.team_id);
  const actorUserId = cleanUuid(req.body.actor_user_id);
  const dispatch_note = cleanNull(req.body.dispatch_note);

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
      data: claimRes.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error claiming/dispatching case:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการมอบหมายงาน: ' + err.message });
  } finally {
    client.release();
  }
});

// ============================================================================
// 4. ปิดเคส / ช่วยเหลือสำเร็จแล้ว (PATCH /api/sos/:id/resolve)
// ============================================================================
app.patch('/api/sos/:id/resolve', async (req, res) => {
  const id = cleanUuid(req.params.id);
  const actorUserId = cleanUuid(req.body.actor_user_id);
  const proofPhotoUrl = cleanNull(req.body.proof_photo_url);
  const note = cleanNull(req.body.note);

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
    res.json({ message: 'ปิดเคสสำเร็จ', data: updateRes.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error resolving case:', err);
    res.status(500).json({ error: 'ไม่สามารถปิดเคสได้: ' + err.message });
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

app.post('/api/shelters', async (req, res) => {
  try {
    const name = cleanNull(req.body.name);
    const address = cleanNull(req.body.address);
    const contact_phone = cleanNull(req.body.contact_phone);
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
    res.status(500).json({ error: 'ไม่สามารถบันทึกศูนย์พักพิงได้: ' + err.message });
  }
});

app.patch('/api/shelters/:id', async (req, res) => {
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
    res.status(500).json({ error: 'ไม่สามารถอัปเดตศูนย์พักพิงได้: ' + err.message });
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

app.post('/api/hazards', async (req, res) => {
  try {
    const reported_by = cleanUuid(req.body.reported_by);
    const description = cleanNull(req.body.description);
    const { hazard_type, water_depth_cm, latitude, longitude } = req.body;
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
    res.status(500).json({ error: 'ไม่สามารถบันทึกจุดน้ำท่วมได้: ' + err.message });
  }
});

app.patch('/api/hazards/:id/close', async (req, res) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'รหัสจุดเฝ้าระวังไม่ถูกต้อง' });
    }
    await db.query(`UPDATE road_hazards SET expires_at = NOW() WHERE hazard_id = $1`, [id]);
    res.json({ status: 'success', message: 'ปิดจุดเฝ้าระวังน้ำท่วมเรียบร้อย' });
  } catch (err) {
    console.error('Error closing hazard:', err);
    res.status(500).json({ error: 'ไม่สามารถปิดจุดเฝ้าระวังได้: ' + err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 AquaSafe API Server กำลังทำงานที่ http://localhost:${PORT}`);
});