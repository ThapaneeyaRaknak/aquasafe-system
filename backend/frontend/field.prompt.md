<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>AQUASAFE FIELD — เจ้าหน้าที่ภาคสนาม & อาสาสมัคร</title>
  <link rel="manifest" href="/manifest.json" />
  <meta name="theme-color" content="#09090B" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    body {
      font-family: 'Inter', 'IBM Plex Sans Thai', sans-serif;
      background-color: #F4F4F5;
      color: #18181B;
      -webkit-tap-highlight-color: transparent;
    }
    .font-mono-num {
      font-family: 'JetBrains Mono', monospace;
      font-variant-numeric: tabular-nums;
    }
    #field-map {
      height: calc(100vh - 126px);
      width: 100%;
      z-index: 1;
    }
  </style>
</head>
<body class="min-h-screen flex flex-col select-none">

  <!-- ===================================================================== -->
  <!-- SCREEN 1: หน้าลงทะเบียน & เข้าสู่ระบบ (AUTH GATE)                      -->
  <!-- ===================================================================== -->
  <div id="auth-screen" class="min-h-screen bg-zinc-950 text-white flex flex-col justify-between p-6 overflow-y-auto">
    <div class="pt-4">
      <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] font-mono-num text-emerald-400 mb-3">
        <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> AQUASAFE FIELD OPS
      </div>
      <h1 class="text-2xl font-bold tracking-tight">ระบบปฏิบัติการภาคสนาม</h1>
      <p class="text-xs text-zinc-400 mt-1">ยืนยันตัวตนเจ้าหน้าที่กู้ภัยและอาสาสมัครเพื่อเข้าถึงข้อมูลภารกิจ</p>
    </div>

    <div class="my-auto py-5 space-y-4">
      <!-- สลับแท็บ เข้าสู่ระบบ / ลงทะเบียนใหม่ -->
      <div class="grid grid-cols-2 bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-xs font-medium">
        <button type="button" id="tab-login-btn" onclick="switchAuthMode('login')" class="py-2 rounded-lg bg-white text-zinc-950 font-semibold transition">
          เข้าสู่ระบบ
        </button>
        <button type="button" id="tab-reg-btn" onclick="switchAuthMode('register')" class="py-2 rounded-lg text-zinc-400 hover:text-white transition">
          ลงทะเบียนใหม่
        </button>
      </div>

      <!-- FORM A: เข้าสู่ระบบ (LOGIN) -->
      <form id="login-form" onsubmit="handleLogin(event)" class="space-y-3.5 text-xs">
        <div>
          <label class="block text-zinc-400 mb-1">เบอร์โทรศัพท์ที่ลงทะเบียนไว้</label>
          <input type="tel" id="login-phone" placeholder="08XXXXXXXX" required
            class="w-full font-mono-num bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-white" />
        </div>

        <div>
          <label class="block text-zinc-400 mb-1">รหัส PIN 6 หลัก</label>
          <input type="password" id="login-pin" maxlength="6" pattern="\d{6}" inputmode="numeric" placeholder="••••••" required
            class="w-full font-mono-num tracking-widest bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-white" />
        </div>

        <div>
          <label class="block text-zinc-400 mb-1">พื้นที่ปฏิบัติการปัจจุบัน (จังหวัด / เขต)</label>
          <select id="login-zone" class="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-white">
            <!-- เติม 17 พื้นที่อัตโนมัติ -->
          </select>
        </div>

        <button type="submit" class="w-full py-3.5 rounded-xl bg-white text-zinc-950 font-semibold text-sm tracking-wide hover:bg-zinc-200 transition cursor-pointer mt-2">
          เข้าสู่ระบบปฏิบัติการ
        </button>
      </form>

      <!-- FORM B: ลงทะเบียนเจ้าหน้าที่ / อาสาสมัคร (REGISTER) -->
      <form id="register-form" onsubmit="handleRegister(event)" class="hidden space-y-3.5 text-xs">
        <div class="grid grid-cols-2 gap-2.5">
          <label class="cursor-pointer">
            <input type="radio" name="reg-role" value="volunteer" checked class="peer hidden" onchange="toggleInviteCode()" />
            <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/60 peer-checked:border-amber-500 peer-checked:bg-amber-950/30 transition">
              <div class="text-base mb-0.5">🦺</div>
              <div class="font-semibold text-white">อาสาสมัคร</div>
              <div class="text-[10px] text-zinc-400">สมัครใช้งานได้ทันที</div>
            </div>
          </label>

          <label class="cursor-pointer">
            <input type="radio" name="reg-role" value="rescuer" class="peer hidden" onchange="toggleInviteCode()" />
            <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/60 peer-checked:border-red-500 peer-checked:bg-red-950/30 transition">
              <div class="text-base mb-0.5">🚨</div>
              <div class="font-semibold text-white">เจ้าหน้าที่กู้ภัย</div>
              <div class="text-[10px] text-zinc-400">ต้องมีรหัสหน่วยงาน</div>
            </div>
          </label>
        </div>

        <div id="invite-code-box" class="hidden">
          <label class="block text-red-400 font-medium mb-1">รหัสยืนยันหน่วยงาน (Agency Code) *</label>
          <input type="text" id="reg-invite" placeholder="กรอกรหัสหน่วยงาน (เช่น RESCUE-HQ-2026)"
            class="w-full font-mono-num bg-red-950/20 border border-red-800/60 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-red-500" />
        </div>

        <div>
          <label class="block text-zinc-400 mb-1">ชื่อ-นามสกุลจริง / ยศ-ตำแหน่ง *</label>
          <input type="text" id="reg-name" placeholder="เช่น นายสมชาย ใจดี หรือ จ.ส.ต.วิชัย" required
            class="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white" />
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="block text-zinc-400 mb-1">เบอร์โทรศัพท์ *</label>
            <input type="tel" id="reg-phone" placeholder="08XXXXXXXX" required
              class="w-full font-mono-num bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white" />
          </div>
          <div>
            <label class="block text-zinc-400 mb-1">ตั้งรหัส PIN 6 หลัก *</label>
            <input type="password" id="reg-pin" maxlength="6" pattern="\d{6}" inputmode="numeric" placeholder="เลข 6 หลัก" required
              class="w-full font-mono-num bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white" />
          </div>
        </div>

        <div>
          <label class="block text-zinc-400 mb-1">ประเภทหน่วยปฏิบัติการ</label>
          <select id="reg-unit" class="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white">
            <option value="หน่วยกู้ภัยทางน้ำ / เรือท้องแบน">🚤 หน่วยกู้ภัยทางน้ำ / เรือท้องแบน</option>
            <option value="หน่วยแพทย์ฉุกเฉินเคลื่อนที่เร็ว">🏥 หน่วยแพทย์ฉุกเฉินเคลื่อนที่เร็ว</option>
            <option value="ทีมอาสาสมัครส่งเสบียงและสำรวจ">🦺 ทีมอาสาสมัครส่งเสบียงและสำรวจ</option>
            <option value="หน่วยกู้ภัยมูลนิธิ / อปพร.">🚨 หน่วยกู้ภัยมูลนิธิ / อปพร.</option>
          </select>
        </div>

        <div>
          <label class="block text-zinc-400 mb-1">พื้นที่ปฏิบัติการหลัก (จังหวัด / เขต)</label>
          <select id="reg-zone" class="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white">
            <!-- เติม 17 พื้นที่อัตโนมัติ -->
          </select>
        </div>

        <button type="submit" class="w-full py-3.5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm tracking-wide hover:bg-emerald-400 transition cursor-pointer">
          บันทึกข้อมูลและเริ่มปฏิบัติงาน
        </button>
      </form>
    </div>

    <div class="text-center text-[10px] text-zinc-500 font-mono-num">
      AQUASAFE SECURE FIELD AUTHENTICATION
    </div>
  </div>

  <!-- ===================================================================== -->
  <!-- SCREEN 2: หน้าจอหลักสำหรับปฏิบัติงานภาคสนาม (MOBILE APP INTERFACE)     -->
  <!-- ===================================================================== -->
  <div id="app-screen" class="hidden flex-1 flex flex-col pb-16">
    
    <!-- Top Header -->
    <header class="bg-white border-b border-zinc-200 px-4 py-2.5 sticky top-0 z-40 space-y-2">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span id="role-badge" class="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-600 text-white">RESCUER</span>
          <div>
            <div id="display-name" class="text-xs font-bold text-zinc-900 leading-tight">-</div>
            <div id="gps-status" class="text-[10px] font-mono-num text-emerald-600">📍 กำลังจับพิกัด GPS สด...</div>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <button onclick="forceRefreshGPS()" class="px-2.5 py-1.5 rounded-lg bg-zinc-100 text-zinc-800 text-[11px] font-medium active:bg-zinc-200">
            📍 อัปเดตจุดฉัน
          </button>
          <button onclick="logoutField()" class="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-[11px] font-medium text-zinc-600">
            ออกกะ
          </button>
        </div>
      </div>

      <!-- แถบเลือกพื้นที่ปฏิบัติการ (ตรงกับศูนย์หลัก 100%) -->
      <div class="flex items-center gap-2 bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1.5">
        <span class="text-[11px] text-zinc-500 whitespace-nowrap">พื้นที่เขต:</span>
        <select id="active-zone-select" onchange="changeActiveZone()" class="w-full bg-transparent text-xs font-semibold text-zinc-900 focus:outline-none">
          <!-- เติม 17 พื้นที่อัตโนมัติ -->
        </select>
      </div>
    </header>

    <!-- TAB 1: รายการภารกิจ (TASKS) -->
    <main id="view-tasks" class="flex-1 p-4 space-y-3">
      <div class="flex items-center gap-2 overflow-x-auto pb-1">
        <button id="filter-all" onclick="setFilter('all')" class="px-3.5 py-1.5 rounded-full text-xs font-medium bg-zinc-900 text-white whitespace-nowrap">
          ทั้งหมด (<span id="count-all" class="font-mono-num">0</span>)
        </button>
        <button id="filter-pending" onclick="setFilter('pending')" class="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white border border-zinc-200 text-zinc-600 whitespace-nowrap">
          รอรับงาน (<span id="count-pending" class="font-mono-num">0</span>)
        </button>
        <button id="filter-claimed" onclick="setFilter('claimed')" class="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white border border-zinc-200 text-zinc-600 whitespace-nowrap">
          กำลังดำเนินการ (<span id="count-claimed" class="font-mono-num">0</span>)
        </button>
      </div>

      <div id="volunteer-notice" class="hidden p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
        <span>🦺</span>
        <div>คุณเข้าสู่ระบบในฐานะ <b>อาสาสมัคร</b> ระบบแสดงเคสระดับ P2/P3 และเคสที่ศูนย์บัญชาการหลักมอบหมายให้ทีมของคุณ</div>
      </div>

      <div id="mobile-cases-list" class="space-y-3">
        <div class="text-center text-xs text-zinc-400 py-12">กำลังซิงค์ข้อมูลภารกิจ...</div>
      </div>
    </main>

    <!-- TAB 2: แผนที่ภาคสนาม (MAP) -->
    <main id="view-map" class="hidden flex-1 relative">
      <div id="field-map"></div>
      <button onclick="centerMapOnMe()" class="absolute bottom-6 right-4 z-[900] bg-zinc-900 text-white shadow-lg px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-1.5">
        🎯 ซูมมาที่จุดฉัน
      </button>
    </main>

    <!-- TAB 3: รายงานจุดน้ำท่วมจากหน้างาน (REPORT HAZARD) -->
    <main id="view-report" class="hidden flex-1 p-4 space-y-4">
      <div class="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 class="text-base font-bold text-zinc-900">รายงานจุดน้ำท่วม / อุปสรรคเส้นทาง</h2>
          <p class="text-xs text-zinc-500 mt-0.5">ส่งพิกัดจากจุดที่คุณยืนอยู่ขึ้นแผนที่ศูนย์หลักทันที</p>
        </div>

        <form onsubmit="submitFieldHazard(event)" class="space-y-4 text-xs">
          <div>
            <label class="block text-zinc-600 font-medium mb-1.5">ประเภทสถานการณ์หน้างาน</label>
            <select id="f-hazard-type" class="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-3 text-sm text-zinc-900">
              <option value="deep_water">🌊 น้ำท่วมสูง / รถเล็กผ่านไม่ได้</option>
              <option value="power_line">⚡ กระแสไฟฟ้ารั่ว / เสาไฟล้ม</option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-zinc-600 font-medium mb-1">Latitude (จุดปัจจุบัน)</label>
              <input type="number" step="any" id="f-haz-lat" required class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2.5 text-zinc-900" />
            </div>
            <div>
              <label class="block text-zinc-600 font-medium mb-1">Longitude (จุดปัจจุบัน)</label>
              <input type="number" step="any" id="f-haz-lng" required class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2.5 text-zinc-900" />
            </div>
          </div>

          <button type="button" onclick="forceRefreshGPS()" class="w-full py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-zinc-800 font-medium">
            📍 ดึงพิกัด GPS ปัจจุบันอีกครั้ง
          </button>

          <div>
            <label class="block text-zinc-600 font-medium mb-1">ระดับน้ำโดยประมาณ (เซนติเมตร)</label>
            <input type="number" id="f-water-depth" value="70" min="0" required class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-3 text-base font-semibold text-zinc-900" />
          </div>

          <button type="submit" class="w-full py-3.5 rounded-xl bg-orange-600 text-white font-semibold text-sm shadow-sm active:bg-orange-700">
            ส่งข้อมูลปักหมุดจุดเสี่ยง
          </button>
        </form>
      </div>
    </main>

    <!-- Bottom Navigation Bar -->
    <nav class="fixed bottom-0 inset-x-0 bg-white border-t border-zinc-200 h-16 grid grid-cols-3 z-50">
      <button id="nav-tasks" onclick="switchFieldTab('tasks')" class="flex flex-col items-center justify-center gap-1 text-zinc-900 font-semibold">
        <span class="text-base">📋</span>
        <span class="text-[11px]">ภารกิจ</span>
      </button>
      <button id="nav-map" onclick="switchFieldTab('map')" class="flex flex-col items-center justify-center gap-1 text-zinc-400">
        <span class="text-base">🗺️</span>
        <span class="text-[11px]">แผนที่</span>
      </button>
      <button id="nav-report" onclick="switchFieldTab('report')" class="flex flex-col items-center justify-center gap-1 text-zinc-400">
        <span class="text-base">⚠️</span>
        <span class="text-[11px]">แจ้งจุดเสี่ยง</span>
      </button>
    </nav>
  </div>

  <!-- Mobile Toast -->
  <div id="toast" class="hidden fixed top-16 inset-x-4 z-[1000] px-4 py-3 rounded-xl shadow-lg text-xs font-medium text-center"></div>

  <script>
    const API_BASE = window.location.origin.includes('http') ? `${window.location.origin}/api` : 'http://localhost:3000/api';

    // พื้นที่ปฏิบัติการมาตรฐาน 17 เขต/จังหวัด (ตรงกับศูนย์บัญชาการหลัก 100%)
    const OPERATIONAL_ZONES = [
      { n: "กรุงเทพฯ (ลาดกระบัง / หนองจอก)", lat: 13.7391, lng: 100.8702 },
      { n: "กรุงเทพฯ (บางพลัด / ธนบุรี)", lat: 13.7815, lng: 100.5025 },
      { n: "กรุงเทพมหานคร (ชั้นใน)", lat: 13.7563, lng: 100.5018 },
      { n: "พระนครศรีอยุธยา", lat: 14.3532, lng: 100.5689 },
      { n: "นครสวรรค์", lat: 15.7047, lng: 100.1372 },
      { n: "เชียงใหม่", lat: 18.7883, lng: 98.9853 },
      { n: "เชียงราย", lat: 19.9105, lng: 99.8406 },
      { n: "สุโขทัย", lat: 17.0056, lng: 99.8264 },
      { n: "พิษณุโลก", lat: 16.8211, lng: 100.2659 },
      { n: "อุบลราชธานี", lat: 15.2287, lng: 104.8564 },
      { n: "ขอนแก่น", lat: 16.4419, lng: 102.8360 },
      { n: "นครราชสีมา", lat: 14.9799, lng: 102.0978 },
      { n: "ชลบุรี", lat: 13.3611, lng: 100.9847 },
      { n: "สุราษฎร์ธานี", lat: 9.1382, lng: 99.3217 },
      { n: "สงขลา (หาดใหญ่)", lat: 7.0084, lng: 100.4767 },
      { n: "นครศรีธรรมราช", lat: 8.4304, lng: 99.9631 },
      { n: "ภูเก็ต", lat: 7.8804, lng: 98.3923 }
    ];

    const zoneOptionsHtml = OPERATIONAL_ZONES.map(z => `<option value="${z.lat},${z.lng}|${z.n}">${z.n}</option>`).join('');
    document.getElementById('login-zone').innerHTML = zoneOptionsHtml;
    document.getElementById('reg-zone').innerHTML = zoneOptionsHtml;
    document.getElementById('active-zone-select').innerHTML = zoneOptionsHtml;

    let currentUser = null;
    let myLat = 13.7391;
    let myLng = 100.8702;
    let hasRealGPS = false;
    let allCases = [];
    let currentFilter = 'all';
    let fieldMap = null;
    let myMarker = null;
    let markersLayer = null;
    let gpsWatchId = null;

    function switchAuthMode(mode) {
      const isLogin = mode === 'login';
      document.getElementById('login-form').classList.toggle('hidden', !isLogin);
      document.getElementById('register-form').classList.toggle('hidden', isLogin);

      document.getElementById('tab-login-btn').className = isLogin
        ? 'py-2 rounded-lg bg-white text-zinc-950 font-semibold transition'
        : 'py-2 rounded-lg text-zinc-400 hover:text-white transition';
      document.getElementById('tab-reg-btn').className = !isLogin
        ? 'py-2 rounded-lg bg-white text-zinc-950 font-semibold transition'
        : 'py-2 rounded-lg text-zinc-400 hover:text-white transition';
    }

    function toggleInviteCode() {
      const role = document.querySelector('input[name="reg-role"]:checked').value;
      document.getElementById('invite-code-box').classList.toggle('hidden', role !== 'rescuer');
    }

    async function handleRegister(e) {
      e.preventDefault();
      const role = document.querySelector('input[name="reg-role"]:checked').value;
      const zoneRaw = document.getElementById('reg-zone').value;
      const [coords, zoneName] = zoneRaw.split('|');

      const payload = {
        role,
        invite_code: document.getElementById('reg-invite').value.trim(),
        full_name: document.getElementById('reg-name').value.trim(),
        phone_number: document.getElementById('reg-phone').value.trim(),
        pin: document.getElementById('reg-pin').value.trim(),
        unit_type: document.getElementById('reg-unit').value,
        zone: zoneName
      };

      try {
        const res = await fetch(`${API_BASE}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'ลงทะเบียนไม่สำเร็จ');

        const [lat, lng] = coords.split(',').map(Number);
        myLat = lat;
        myLng = lng;
        currentUser = { ...data.user, zoneRaw };
        sessionStorage.setItem('aquasafe_field_user', JSON.stringify(currentUser));
        showToast('ลงทะเบียนสำเร็จ! กำลังเข้าสู่ระบบปฏิบัติการ', 'success');
        initAppScreen();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function handleLogin(e) {
      e.preventDefault();
      const zoneRaw = document.getElementById('login-zone').value;
      const [coords, zoneName] = zoneRaw.split('|');

      const payload = {
        phone_number: document.getElementById('login-phone').value.trim(),
        pin: document.getElementById('login-pin').value.trim(),
        zone: zoneName
      };

      try {
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'เข้าสู่ระบบไม่สำเร็จ');

        const [lat, lng] = coords.split(',').map(Number);
        myLat = lat;
        myLng = lng;
        currentUser = { ...data.user, zoneRaw };
        sessionStorage.setItem('aquasafe_field_user', JSON.stringify(currentUser));
        initAppScreen();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function logoutField() {
      if (gpsWatchId) {
        navigator.geolocation.clearWatch(gpsWatchId);
        gpsWatchId = null;
      }
      if (currentUser && currentUser.phone_number) {
        try {
          await fetch(`${API_BASE}/field/offline`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone_number: currentUser.phone_number })
          });
        } catch (e) {}
      }
      currentUser = null;
      sessionStorage.removeItem('aquasafe_field_user');
      location.reload();
    }

    function initAppScreen() {
      document.getElementById('auth-screen').classList.add('hidden');
      document.getElementById('app-screen').classList.remove('hidden');

      document.getElementById('display-name').innerText = `${currentUser.full_name} (${currentUser.phone_number})`;
      if (currentUser.zoneRaw) {
        document.getElementById('active-zone-select').value = currentUser.zoneRaw;
      }

      const badge = document.getElementById('role-badge');
      if (currentUser.role === 'rescuer') {
        badge.innerText = 'RESCUER';
        badge.className = 'px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-600 text-white';
        document.getElementById('volunteer-notice').classList.add('hidden');
      } else {
        badge.innerText = 'VOLUNTEER';
        badge.className = 'px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500 text-zinc-950';
        document.getElementById('volunteer-notice').classList.remove('hidden');
      }

      document.getElementById('f-haz-lat').value = myLat.toFixed(6);
      document.getElementById('f-haz-lng').value = myLng.toFixed(6);

      startLiveGPS();
      fetchFieldCases();
      setInterval(fetchFieldCases, 10000);
      setInterval(sendLocationBeacon, 15000);
    }

    function changeActiveZone() {
      const zoneRaw = document.getElementById('active-zone-select').value;
      const [coords, zoneName] = zoneRaw.split('|');
      const [lat, lng] = coords.split(',').map(Number);

      currentUser.zone = zoneName;
      currentUser.zoneRaw = zoneRaw;
      sessionStorage.setItem('aquasafe_field_user', JSON.stringify(currentUser));

      // ถ้ายังไม่ได้เปิด GPS จริง ให้ใช้พิกัดศูนย์กลางของเขตที่เลือก
      if (!hasRealGPS) {
        myLat = lat;
        myLng = lng;
        document.getElementById('f-haz-lat').value = myLat.toFixed(6);
        document.getElementById('f-haz-lng').value = myLng.toFixed(6);
        if (fieldMap) fieldMap.setView([myLat, myLng], 14);
        if (myMarker) myMarker.setLatLng([myLat, myLng]);
      }
      fetchFieldCases();
      sendLocationBeacon();
    }

    // ติดตามพิกัด GPS สดของเจ้าหน้าที่อย่างต่อเนื่อง
    function startLiveGPS() {
      const statusEl = document.getElementById('gps-status');
      if (!navigator.geolocation) {
        statusEl.innerText = `📍 พิกัดเขต: ${myLat.toFixed(4)}, ${myLng.toFixed(4)}`;
        sendLocationBeacon();
        return;
      }

      gpsWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          hasRealGPS = true;
          myLat = pos.coords.latitude;
          myLng = pos.coords.longitude;
          statusEl.innerText = `📍 GPS สด: ${myLat.toFixed(5)}, ${myLng.toFixed(5)}`;
          document.getElementById('f-haz-lat').value = myLat.toFixed(6);
          document.getElementById('f-haz-lng').value = myLng.toFixed(6);

          if (myMarker) myMarker.setLatLng([myLat, myLng]);
          sendLocationBeacon();
          fetchFieldCases();
        },
        () => {
          statusEl.innerText = `📍 พิกัดเขต: ${myLat.toFixed(4)}, ${myLng.toFixed(4)}`;
          sendLocationBeacon();
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
      );
    }

    function forceRefreshGPS() {
      showToast('กำลังดึงพิกัด GPS ล่าสุด...', 'success');
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            hasRealGPS = true;
            myLat = pos.coords.latitude;
            myLng = pos.coords.longitude;
            document.getElementById('gps-status').innerText = `📍 GPS สด: ${myLat.toFixed(5)}, ${myLng.toFixed(5)}`;
            document.getElementById('f-haz-lat').value = myLat.toFixed(6);
            document.getElementById('f-haz-lng').value = myLng.toFixed(6);
            if (myMarker) myMarker.setLatLng([myLat, myLng]);
            if (fieldMap) fieldMap.flyTo([myLat, myLng], 15);
            sendLocationBeacon();
            fetchFieldCases();
            showToast(`อัปเดตพิกัดสำเร็จ (±${Math.round(pos.coords.accuracy)} ม.)`, 'success');
          },
          () => showToast('ไม่สามารถดึง GPS ได้ กรุณาเปิด Location บนอุปกรณ์', 'error'),
          { enableHighAccuracy: true, timeout: 8000 }
        );
      }
    }

    // ส่งพิกัดของเจ้าหน้าที่ขึ้นไปแสดงบนแผนที่ศูนย์หลัก
    async function sendLocationBeacon() {
      if (!currentUser) return;
      try {
        await fetch(`${API_BASE}/field/beacon`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: currentUser.user_id,
            full_name: currentUser.full_name,
            phone_number: currentUser.phone_number,
            role: currentUser.role,
            unit_type: currentUser.unit_type,
            zone: currentUser.zone,
            latitude: myLat,
            longitude: myLng
          })
        });
      } catch (e) {}
    }

    async function fetchFieldCases() {
      try {
        // ค้นหาเคสรอบตัวเจ้าหน้าที่จากพิกัด GPS ปัจจุบันของเจ้าหน้าที่
        const res = await fetch(`${API_BASE}/sos/nearby?lat=${myLat}&lng=${myLng}&radius=50000`);
        if (!res.ok) throw new Error('API Error');
        const data = await res.json();
        let cases = data.cases || [];

        // แยกสิทธิ์อาสาสมัคร: เห็น P2/P3 หรือเคสที่ศูนย์หลักระบุชื่ออาสาคนนี้/ทีมอาสาให้เข้าช่วย
        if (currentUser && currentUser.role === 'volunteer') {
          cases = cases.filter(c =>
            c.priority_level >= 2 ||
            (c.dispatch_note && c.dispatch_note.includes('อาสา'))
          );
        }

        allCases = cases;
        renderFieldCases();
        updateFieldMapMarkers();
      } catch (err) {
        console.error(err);
      }
    }

    function setFilter(filter) {
      currentFilter = filter;
      ['all', 'pending', 'claimed'].forEach(f => {
        const btn = document.getElementById(`filter-${f}`);
        btn.className = f === filter
          ? 'px-3.5 py-1.5 rounded-full text-xs font-medium bg-zinc-900 text-white whitespace-nowrap'
          : 'px-3.5 py-1.5 rounded-full text-xs font-medium bg-white border border-zinc-200 text-zinc-600 whitespace-nowrap';
      });
      renderFieldCases();
    }

    function renderFieldCases() {
      const listEl = document.getElementById('mobile-cases-list');
      const pendingCount = allCases.filter(c => c.status === 'pending').length;
      const claimedCount = allCases.filter(c => c.status === 'claimed').length;

      document.getElementById('count-all').innerText = allCases.length;
      document.getElementById('count-pending').innerText = pendingCount;
      document.getElementById('count-claimed').innerText = claimedCount;

      const filtered = currentFilter === 'all'
        ? allCases
        : allCases.filter(c => c.status === currentFilter);

      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-xs text-zinc-400">ไม่มีรายการภารกิจในรัศมีใกล้ตัวคุณ</div>`;
        return;
      }

      listEl.innerHTML = filtered.map((c, idx) => {
        const isPending = c.status === 'pending';
        const isNearest = idx === 0 && isPending && c.distance_meters <= 3000;
        const pBadge = c.priority_level === 1
          ? `<span class="px-2 py-0.5 rounded bg-red-100 text-red-700 font-mono-num text-[10px] font-bold">P1 วิกฤต</span>`
          : c.priority_level === 2
          ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-mono-num text-[10px] font-bold">P2 เร่งด่วน</span>`
          : `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-mono-num text-[10px] font-bold">P3 ทั่วไป</span>`;

        const needsList = [];
        if (c.needs?.evacuate) needsList.push('🚤 อพยพด่วน');
        if (c.needs?.food_water) needsList.push('🍱 อาหาร/น้ำ');
        if (c.needs?.medicine) needsList.push('💊 ยา/แพทย์');

        const vg = c.vulnerable_groups || {};
        const vgText = [
          vg.bedridden > 0 ? `ติดเตียง ${vg.bedridden}` : '',
          vg.elderly > 0 ? `ผู้สูงอายุ ${vg.elderly}` : '',
          vg.infant > 0 ? `เด็กเล็ก ${vg.infant}` : ''
        ].filter(Boolean).join(' • ');

        // บังคับลากเส้นนำทางจากจุด GPS ปัจจุบันของเจ้าหน้าที่ (origin) ไปยังจุดเกิดเหตุ (destination)
        const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${myLat},${myLng}&destination=${c.latitude},${c.longitude}&travelmode=driving`;

        return `
          <div class="bg-white border ${isPending ? 'border-zinc-200' : 'border-emerald-300 bg-emerald-50/20'} rounded-2xl p-4 shadow-2xs space-y-2.5">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-1.5 flex-wrap">
                ${pBadge}
                <span class="font-mono-num text-xs font-semibold text-zinc-800">ห่าง ${c.distance_meters.toLocaleString()} ม.</span>
                ${isNearest ? `<span class="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-semibold">ใกล้จุดคุณที่สุด</span>` : ''}
              </div>
              <span class="font-mono-num text-[11px] ${c.battery_level <= 15 ? 'text-red-600 font-bold' : 'text-zinc-400'}">
                🔋 ${c.battery_level}%
              </span>
            </div>

            <div>
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-bold text-zinc-900">${c.full_name || 'ผู้ประสบภัยฉุกเฉิน'}</h3>
                <a href="tel:${c.phone_number}" class="font-mono-num text-xs font-semibold text-blue-600 underline">📞 ${c.phone_number}</a>
              </div>
              <div class="text-xs text-zinc-600 mt-0.5">ผู้ประสบภัย <b>${c.total_victims}</b> คน ${vgText ? `(${vgText})` : ''}</div>
            </div>

            ${c.dispatch_note ? `<div class="p-2 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-800">📢 ${c.dispatch_note}</div>` : ''}

            ${needsList.length ? `<div class="flex flex-wrap gap-1.5">${needsList.map(n => `<span class="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 text-[11px]">${n}</span>`).join('')}</div>` : ''}

            <div class="grid grid-cols-3 gap-2 pt-1">
              <a href="${gmapsUrl}" target="_blank" class="col-span-1 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-center text-xs font-semibold text-zinc-800">
                🧭 นำทางจากจุดฉัน
              </a>
              ${isPending
                ? `<button onclick="claimFieldCase('${c.case_id}')" class="col-span-2 py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-semibold active:bg-zinc-800">
                    รับภารกิจนี้
                  </button>`
                : `<button onclick="resolveFieldCase('${c.case_id}')" class="col-span-2 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold active:bg-emerald-700">
                    ✓ ช่วยเหลือสำเร็จ (ปิดเคส)
                  </button>`
              }
            </div>
          </div>
        `;
      }).join('');
    }

    async function claimFieldCase(caseId) {
      const note = `รับงานโดย ${currentUser.full_name} (โทร ${currentUser.phone_number})`;
      try {
        const res = await fetch(`${API_BASE}/sos/${caseId}/claim`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            team_id: 'aaaa1111-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
            actor_user_id: currentUser.user_id,
            dispatch_note: note
          })
        });
        if (!res.ok) throw new Error('รับเคสไม่สำเร็จ');
        showToast('รับภารกิจสำเร็จ! กดปุ่มนำทางเพื่อออกเดินทาง', 'success');
        fetchFieldCases();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function resolveFieldCase(caseId) {
      try {
        const res = await fetch(`${API_BASE}/sos/${caseId}/resolve`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actor_user_id: currentUser.user_id })
        });
        if (!res.ok) throw new Error('ปิดเคสไม่สำเร็จ');
        showToast('✓ ปิดภารกิจเรียบร้อย ขอบคุณที่ปฏิบัติหน้าที่ครับ', 'success');
        fetchFieldCases();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function submitFieldHazard(e) {
      e.preventDefault();
      const payload = {
        hazard_type: document.getElementById('f-hazard-type').value,
        latitude: parseFloat(document.getElementById('f-haz-lat').value),
        longitude: parseFloat(document.getElementById('f-haz-lng').value),
        water_depth_cm: parseInt(document.getElementById('f-water-depth').value, 10) || 0
      };
      try {
        const res = await fetch(`${API_BASE}/hazards`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('ส่งข้อมูลไม่สำเร็จ');
        showToast('✓ ปักหมุดจุดเสี่ยงขึ้นแผนที่ศูนย์หลักแล้ว', 'success');
        switchFieldTab('map');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    function initMap() {
      if (!fieldMap) {
        fieldMap = L.map('field-map', { zoomControl: false }).setView([myLat, myLng], 15);
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
          maxZoom: 19, maxNativeZoom: 16
        }).addTo(fieldMap);

        markersLayer = L.layerGroup().addTo(fieldMap);
        myMarker = L.circleMarker([myLat, myLng], {
          radius: 9, fillColor: '#2563EB', color: '#fff', weight: 3, fillOpacity: 1
        }).addTo(fieldMap).bindPopup(`<b>ตำแหน่งของคุณ</b><br>${currentUser.full_name}`);
      } else {
        fieldMap.setView([myLat, myLng], 15);
        if (myMarker) myMarker.setLatLng([myLat, myLng]);
      }
      updateFieldMapMarkers();
    }

    function updateFieldMapMarkers() {
      if (!markersLayer) return;
      markersLayer.clearLayers();
      allCases.forEach(c => {
        const color = c.status !== 'pending' ? '#10B981' : c.priority_level === 1 ? '#EF4444' : '#F59E0B';
        const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${myLat},${myLng}&destination=${c.latitude},${c.longitude}&travelmode=driving`;
        L.circleMarker([c.latitude, c.longitude], {
          radius: 9, fillColor: color, color: '#fff', weight: 2.5, fillOpacity: 0.95
        }).addTo(markersLayer).bindPopup(`
          <div style="font-size:12px;">
            <b>${c.full_name || 'ผู้แจ้งเหตุ'}</b> (${c.total_victims} คน)<br>
            ห่างจากคุณ: <b>${c.distance_meters.toLocaleString()} ม.</b><br>
            โทร: <a href="tel:${c.phone_number}">${c.phone_number}</a><br>
            <a href="${gmapsUrl}" target="_blank" style="display:inline-block; margin-top:4px; color:#2563EB; font-weight:600;">🧭 นำทางจากจุดฉัน</a>
          </div>
        `);
      });
    }

    function centerMapOnMe() {
      if (fieldMap) fieldMap.flyTo([myLat, myLng], 15);
    }

    function switchFieldTab(tab) {
      document.getElementById('view-tasks').classList.toggle('hidden', tab !== 'tasks');
      document.getElementById('view-map').classList.toggle('hidden', tab !== 'map');
      document.getElementById('view-report').classList.toggle('hidden', tab !== 'report');

      ['tasks', 'map', 'report'].forEach(t => {
        const nav = document.getElementById(`nav-${t}`);
        nav.className = t === tab
          ? 'flex flex-col items-center justify-center gap-1 text-zinc-900 font-semibold'
          : 'flex flex-col items-center justify-center gap-1 text-zinc-400';
      });

      if (tab === 'map') {
        initMap();
        setTimeout(() => {
          fieldMap.invalidateSize();
          fieldMap.setView([myLat, myLng], 15);
        }, 150);
      }
    }

    function showToast(msg, type) {
      const toast = document.getElementById('toast');
      toast.innerText = msg;
      toast.className = `fixed top-16 inset-x-4 z-[1000] px-4 py-3 rounded-xl shadow-lg text-xs font-medium text-center ${
        type === 'success' ? 'bg-zinc-900 text-white' : 'bg-red-600 text-white'
      }`;
      toast.classList.remove('hidden');
      setTimeout(() => toast.classList.add('hidden'), 3200);
    }

    const saved = sessionStorage.getItem('aquasafe_field_user');
    if (saved) {
      currentUser = JSON.parse(saved);
      if (currentUser.zoneRaw) {
        const [lat, lng] = currentUser.zoneRaw.split('|')[0].split(',').map(Number);
        myLat = lat;
        myLng = lng;
      }
      initAppScreen();
    }
  </script>
</body>
</html>