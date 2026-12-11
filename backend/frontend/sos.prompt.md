<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>AQUASAFE SOS — แจ้งเหตุและติดตามกู้ภัยฉุกเฉิน</title>
  <link rel="manifest" href="/manifest.json" />
  <meta name="theme-color" content="#DC2626" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@500;600;700&display=swap" rel="stylesheet">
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
    #sos-mini-map {
      height: 165px;
      width: 100%;
      z-index: 1;
    }
    #track-live-map {
      height: 250px;
      width: 100%;
      z-index: 1;
    }
  </style>
</head>
<body class="min-h-screen flex flex-col max-w-lg mx-auto bg-zinc-50 shadow-sm">

  <!-- Top Emergency Banner & Mode Switcher -->
  <header class="bg-red-600 text-white px-4 pt-3.5 pb-3 sticky top-0 z-50 shadow-sm space-y-3">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="w-2.5 h-2.5 rounded-full bg-white animate-ping"></span>
        <div>
          <h1 class="text-base font-bold leading-tight tracking-tight">AQUASAFE SOS</h1>
          <p class="text-[11px] text-red-100">ระบบแจ้งเหตุและติดตามชุดกู้ภัยฉุกเฉิน</p>
        </div>
      </div>
      <div id="battery-badge" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-700/80 border border-red-400/40 text-[11px] font-mono-num">
        🔋 <span id="battery-text">100%</span>
      </div>
    </div>

    <!-- สลับโหมด: แจ้งเหตุใหม่ / ติดตามสถานะ (ล็อกอิน) -->
    <div class="grid grid-cols-2 bg-red-800/70 p-1 rounded-xl text-xs font-semibold">
      <button type="button" id="mode-report-btn" onclick="switchTopMode('report')" class="py-2 rounded-lg bg-white text-red-700 shadow-2xs transition">
        🚨 แจ้งเหตุฉุกเฉิน
      </button>
      <button type="button" id="mode-track-btn" onclick="switchTopMode('track')" class="py-2 rounded-lg text-red-100 hover:text-white transition">
        📡 ติดตามสถานะ / กู้ภัย
      </button>
    </div>
  </header>

  <!-- ===================================================================== -->
  <!-- VIEW 1: แบบฟอร์มส่งสัญญาณขอความช่วยเหลือ (SOS FORM)                    -->
  <!-- ===================================================================== -->
  <main id="sos-form-view" class="flex-1 p-4 space-y-4 pb-8">

    <!-- 1. การ์ดพิกัด GPS ปัจจุบัน -->
    <section class="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-2xs">
      <div class="px-4 py-2.5 bg-zinc-900 text-white flex items-center justify-between text-xs">
        <span id="gps-badge" class="font-medium flex items-center gap-1.5">
          📍 กำลังค้นหาพิกัด GPS ของคุณ...
        </span>
        <button type="button" onclick="detectLocation()" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-medium text-emerald-400 active:scale-95 transition">
          รีเฟรชพิกัด
        </button>
      </div>
      <div id="sos-mini-map"></div>
      <div class="px-4 py-2 bg-zinc-50 border-t border-zinc-200 flex items-center justify-between text-[11px] text-zinc-500">
        <span>ลากหมุดสีแดงบนแผนที่ได้หากพิกัดคลาดเคลื่อน</span>
        <span id="coords-display" class="font-mono-num text-zinc-700 font-semibold">13.7391, 100.8702</span>
      </div>
    </section>

    <form id="sos-form" onsubmit="submitSOS(event)" class="space-y-4">

      <!-- 2. ข้อมูลติดต่อผู้แจ้งเหตุ -->
      <section class="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-2xs">
        <h2 class="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
          <span>1. ข้อมูลผู้ติดต่อ</span>
          <span class="text-xs font-normal text-red-600">*จำเป็น (ใช้เข้าสู่ระบบติดตามผล)</span>
        </h2>

        <div>
          <label class="block text-xs font-medium text-zinc-600 mb-1">เบอร์โทรศัพท์ที่ติดต่อได้ *</label>
          <input type="tel" id="sos-phone" inputmode="tel" placeholder="เช่น 0812345678" required
            class="w-full font-mono-num text-base font-semibold bg-zinc-50 border border-zinc-300 rounded-xl px-3.5 py-3 text-zinc-900 focus:outline-none focus:border-red-600 focus:bg-white" />
        </div>

        <div>
          <label class="block text-xs font-medium text-zinc-600 mb-1">ชื่อ-นามสกุล หรือจุดสังเกตบ้าน (ไม่บังคับ)</label>
          <input type="text" id="sos-name" placeholder="เช่น บ้านป้าสมศรี หลังคาสีฟ้า ซอย 3"
            class="w-full text-sm bg-zinc-50 border border-zinc-300 rounded-xl px-3.5 py-2.5 text-zinc-900 focus:outline-none focus:border-red-600 focus:bg-white" />
        </div>
      </section>

      <!-- 3. ความช่วยเหลือเร่งด่วนที่ต้องการ -->
      <section class="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-2xs">
        <h2 class="text-sm font-bold text-zinc-900">2. ความช่วยเหลือที่ต้องการ (เลือกได้มากกว่า 1 ข้อ)</h2>

        <div class="grid grid-cols-1 gap-2.5">
          <label class="cursor-pointer">
            <input type="checkbox" id="need-evacuate" class="peer hidden" />
            <div class="p-3.5 rounded-xl border-2 border-zinc-200 bg-zinc-50 peer-checked:border-red-600 peer-checked:bg-red-50 flex items-center justify-between transition">
              <div class="flex items-center gap-3">
                <span class="text-2xl">🚤</span>
                <div>
                  <div class="text-sm font-bold text-zinc-900">ต้องการอพยพด่วน (น้ำท่วมสูง/อันตราย)</div>
                  <div class="text-[11px] text-zinc-500">จัดลำดับความเร่งด่วนระดับสูงสุด (P1 วิกฤต)</div>
                </div>
              </div>
              <span class="w-5 h-5 rounded-md border border-zinc-400 flex items-center justify-center text-xs font-bold">✓</span>
            </div>
          </label>

          <label class="cursor-pointer">
            <input type="checkbox" id="need-food" class="peer hidden" />
            <div class="p-3.5 rounded-xl border-2 border-zinc-200 bg-zinc-50 peer-checked:border-amber-500 peer-checked:bg-amber-50 flex items-center justify-between transition">
              <div class="flex items-center gap-3">
                <span class="text-2xl">🍱</span>
                <div>
                  <div class="text-sm font-bold text-zinc-900">ขาดแคลนอาหารและน้ำดื่ม</div>
                  <div class="text-[11px] text-zinc-500">ติดค้างในบ้านไม่สามารถออกมาซื้อเสบียงได้</div>
                </div>
              </div>
              <span class="w-5 h-5 rounded-md border border-zinc-400 flex items-center justify-center text-xs font-bold">✓</span>
            </div>
          </label>

          <label class="cursor-pointer">
            <input type="checkbox" id="need-medicine" class="peer hidden" />
            <div class="p-3.5 rounded-xl border-2 border-zinc-200 bg-zinc-50 peer-checked:border-blue-600 peer-checked:bg-blue-50 flex items-center justify-between transition">
              <div class="flex items-center gap-3">
                <span class="text-2xl">💊</span>
                <div>
                  <div class="text-sm font-bold text-zinc-900">ต้องการยารักษาโรค / หน่วยแพทย์</div>
                  <div class="text-[11px] text-zinc-500">ผู้ป่วยมีอาการกำเริบ ยาประจำตัวหมด หรือบาดเจ็บ</div>
                </div>
              </div>
              <span class="w-5 h-5 rounded-md border border-zinc-400 flex items-center justify-center text-xs font-bold">✓</span>
            </div>
          </label>
        </div>
      </section>

      <!-- 4. จำนวนผู้ประสบภัยและกลุ่มเปราะบาง -->
      <section class="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-2xs">
        <h2 class="text-sm font-bold text-zinc-900">3. จำนวนผู้ประสบภัยและกลุ่มเปราะบาง</h2>

        <div class="flex items-center justify-between p-3 rounded-xl bg-zinc-50 border border-zinc-200">
          <div>
            <div class="text-xs font-bold text-zinc-900">จำนวนผู้ประสบภัยทั้งหมด (คน)</div>
            <div class="text-[11px] text-zinc-500">รวมตัวคุณเองและทุกคนที่อยู่ในจุดนี้</div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="adjustCount('total-victims', -1, 1)" class="w-9 h-9 rounded-xl bg-white border border-zinc-300 text-lg font-bold text-zinc-700 active:bg-zinc-100">-</button>
            <input type="number" id="total-victims" value="1" min="1" max="99" readonly class="w-10 text-center font-mono-num text-base font-bold bg-transparent text-zinc-900" />
            <button type="button" onclick="adjustCount('total-victims', 1, 1)" class="w-9 h-9 rounded-xl bg-zinc-900 text-lg font-bold text-white active:bg-zinc-700">+</button>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2 pt-1">
          <div class="p-2.5 rounded-xl border border-red-200 bg-red-50/40 text-center space-y-1.5">
            <div class="text-lg">🛏️</div>
            <div class="text-[11px] font-bold text-red-900">ผู้ป่วยติดเตียง</div>
            <div class="flex items-center justify-center gap-1.5">
              <button type="button" onclick="adjustCount('vg-bedridden', -1, 0)" class="w-7 h-7 rounded-lg bg-white border border-zinc-300 font-bold text-xs">-</button>
              <input type="number" id="vg-bedridden" value="0" min="0" readonly class="w-6 text-center font-mono-num text-sm font-bold bg-transparent" />
              <button type="button" onclick="adjustCount('vg-bedridden', 1, 0)" class="w-7 h-7 rounded-lg bg-red-600 text-white font-bold text-xs">+</button>
            </div>
          </div>

          <div class="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-center space-y-1.5">
            <div class="text-lg">👴</div>
            <div class="text-[11px] font-bold text-zinc-800">ผู้สูงอายุ</div>
            <div class="flex items-center justify-center gap-1.5">
              <button type="button" onclick="adjustCount('vg-elderly', -1, 0)" class="w-7 h-7 rounded-lg bg-white border border-zinc-300 font-bold text-xs">-</button>
              <input type="number" id="vg-elderly" value="0" min="0" readonly class="w-6 text-center font-mono-num text-sm font-bold bg-transparent" />
              <button type="button" onclick="adjustCount('vg-elderly', 1, 0)" class="w-7 h-7 rounded-lg bg-zinc-800 text-white font-bold text-xs">+</button>
            </div>
          </div>

          <div class="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-center space-y-1.5">
            <div class="text-lg">👶</div>
            <div class="text-[11px] font-bold text-zinc-800">เด็กเล็ก</div>
            <div class="flex items-center justify-center gap-1.5">
              <button type="button" onclick="adjustCount('vg-infant', -1, 0)" class="w-7 h-7 rounded-lg bg-white border border-zinc-300 font-bold text-xs">-</button>
              <input type="number" id="vg-infant" value="0" min="0" readonly class="w-6 text-center font-mono-num text-sm font-bold bg-transparent" />
              <button type="button" onclick="adjustCount('vg-infant', 1, 0)" class="w-7 h-7 rounded-lg bg-zinc-800 text-white font-bold text-xs">+</button>
            </div>
          </div>
        </div>
      </section>

      <!-- ปุ่มส่งสัญญาณ SOS -->
      <button type="submit" id="submit-sos-btn"
        class="w-full py-4 rounded-2xl bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold text-base tracking-wide shadow-lg shadow-red-600/25 transition flex items-center justify-center gap-2">
        🚨 ส่งสัญญาณขอความช่วยเหลือทันที
      </button>

      <div class="text-center text-[11px] text-zinc-500">
        สายด่วนกู้ภัยฉุกเฉิน: <a href="tel:1669" class="font-mono-num font-bold text-zinc-800 underline">1669</a> • ปภ.: <a href="tel:1784" class="font-mono-num font-bold text-zinc-800 underline">1784</a>
      </div>
    </form>
  </main>

  <!-- ===================================================================== -->
  <!-- VIEW 2: หน้าล็อกอิน & เกาะติดสถานะกู้ภัยแบบเรียลไทม์ (LIVE TRACKING)   -->
  <!-- ===================================================================== -->
  <main id="sos-track-view" class="hidden flex-1 p-4 space-y-4 pb-8">

    <!-- กล่องล็อกอินสำหรับประชาชน -->
    <section id="citizen-login-box" class="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4 shadow-2xs">
      <div>
        <h2 class="text-base font-bold text-zinc-900">เข้าสู่ระบบติดตามสถานะความช่วยเหลือ</h2>
        <p class="text-xs text-zinc-500 mt-0.5">กรอกเบอร์โทรศัพท์ที่ใช้แจ้งเหตุ เพื่อดูสถานะและตำแหน่งของทีมกู้ภัยที่กำลังเดินทางมา</p>
      </div>

      <form onsubmit="handleCitizenLogin(event)" class="space-y-3">
        <div>
          <label class="block text-xs font-medium text-zinc-600 mb-1">เบอร์โทรศัพท์ที่แจ้งเหตุไว้ *</label>
          <input type="tel" id="track-phone-input" inputmode="tel" placeholder="08XXXXXXXX" required
            class="w-full font-mono-num text-base font-semibold bg-zinc-50 border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900 focus:outline-none focus:border-zinc-900 focus:bg-white" />
        </div>
        <button type="submit" class="w-full py-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-semibold text-sm transition">
          🔍 ค้นหาและเกาะติดสถานะสด
        </button>
      </form>
    </section>

    <!-- หน้าจอเกาะติดสถานะสด (แสดงเมื่อล็อกอินสำเร็จ) -->
    <div id="live-tracking-dashboard" class="hidden space-y-4">

      <!-- แถบข้อมูลผู้ล็อกอิน + ปุ่มออกจากระบบ -->
      <div class="bg-zinc-900 text-white rounded-2xl px-4 py-3 flex items-center justify-between">
        <div>
          <div class="text-[11px] text-zinc-400">กำลังติดตามเคสของเบอร์</div>
          <div id="tracked-phone-label" class="font-mono-num text-sm font-bold text-emerald-400">-</div>
        </div>
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-800 text-[10px] text-zinc-300 font-mono-num">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span> LIVE 5s
          </span>
          <button type="button" onclick="logoutCitizen()" class="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200">
            เปลี่ยนเบอร์
          </button>
        </div>
      </div>

      <!-- การ์ดสถานะความคืบหน้า (3 ขั้นตอน) -->
      <section class="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-2xs">
        <div class="flex items-center justify-between">
          <span id="track-status-badge" class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
            กำลังรอหน่วยกู้ภัยรับงาน...
          </span>
          <span id="track-case-code" class="font-mono-num text-xs text-zinc-400">#-</span>
        </div>

        <!-- Stepper 3 ขั้น -->
        <div class="grid grid-cols-3 gap-1.5 pt-1 text-center text-[11px]">
          <div id="step-1" class="p-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold">
            1. รับแจ้งเหตุแล้ว
          </div>
          <div id="step-2" class="p-2 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-400 font-medium">
            2. กู้ภัยกำลังมา
          </div>
          <div id="step-3" class="p-2 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-400 font-medium">
            3. ช่วยเหลือสำเร็จ
          </div>
        </div>

        <!-- การ์ดข้อมูลทีมกู้ภัยที่กำลังมาถึง -->
        <div id="rescuer-info-card" class="hidden p-3.5 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-[11px] font-semibold text-blue-700">🚨 เจ้าหน้าที่ผู้รับภารกิจ</div>
              <div id="rescuer-name-text" class="text-sm font-bold text-zinc-900">-</div>
              <div id="rescuer-distance-text" class="text-xs font-mono-num text-blue-800 font-semibold mt-0.5">กำลังคำนวณระยะห่าง...</div>
            </div>
            <a id="rescuer-call-btn" href="#" class="px-3.5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-2xs whitespace-nowrap">
              📞 โทรหากู้ภัย
            </a>
          </div>
        </div>
      </section>

      <!-- แผนที่เรดาร์แสดงตำแหน่งคุณ vs ตำแหน่งกู้ภัยสด -->
      <section class="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-2xs">
        <div class="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-xs">
          <span class="font-bold text-zinc-900">🗺️ แผนที่ติดตามตำแหน่งสด</span>
          <div class="flex items-center gap-3 text-[11px]">
            <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span> จุดของคุณ</span>
            <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block"></span> ทีมกู้ภัย</span>
          </div>
        </div>
        <div id="track-live-map"></div>
      </section>

      <!-- บันทึกประวัติการดำเนินการ (Timeline) -->
      <section class="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2.5 shadow-2xs">
        <h3 class="text-xs font-bold text-zinc-900">📋 บันทึกการประสานงานล่าสุด</h3>
        <div id="track-logs-list" class="space-y-2 text-xs">
          <div class="text-zinc-400">กำลังโหลดข้อมูล...</div>
        </div>
      </section>

      <!-- ศูนย์พักพิงใกล้เคียง -->
      <section class="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2.5 shadow-2xs">
        <h3 class="text-xs font-bold text-zinc-900">🏥 ศูนย์พักพิงที่เปิดให้บริการใกล้คุณ</h3>
        <div id="nearby-shelters-list" class="space-y-2 text-xs">
          <div class="text-zinc-400 text-center py-3">กำลังค้นหาศูนย์พักพิง...</div>
        </div>
      </section>
    </div>
  </main>

  <!-- Toast Alert -->
  <div id="toast" class="hidden fixed top-16 inset-x-4 z-[1000] px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-center"></div>

  <script>
    const API_BASE = window.location.origin.includes('http') ? `${window.location.origin}/api` : 'http://localhost:3000/api';

    let currentLat = 13.7391;
    let currentLng = 100.8702;
    let batteryLevel = 100;
    let map = null;
    let marker = null;

    // ตัวแปรสำหรับหน้าติดตามสถานะสด
    let trackedPhone = localStorage.getItem('aquasafe_citizen_phone') || '';
    let trackTimer = null;
    let trackMap = null;
    let victimTrackMarker = null;
    let rescuerTrackMarker = null;
    let routeLine = null;

    function switchTopMode(mode) {
      const isReport = mode === 'report';
      document.getElementById('sos-form-view').classList.toggle('hidden', !isReport);
      document.getElementById('sos-track-view').classList.toggle('hidden', isReport);

      document.getElementById('mode-report-btn').className = isReport
        ? 'py-2 rounded-lg bg-white text-red-700 shadow-2xs transition'
        : 'py-2 rounded-lg text-red-100 hover:text-white transition';
      document.getElementById('mode-track-btn').className = !isReport
        ? 'py-2 rounded-lg bg-white text-red-700 shadow-2xs transition'
        : 'py-2 rounded-lg text-red-100 hover:text-white transition';

      if (isReport) {
        stopLiveTracking();
        setTimeout(() => map && map.invalidateSize(), 150);
      } else {
        if (trackedPhone) {
          document.getElementById('track-phone-input').value = trackedPhone;
          startLiveTracking(trackedPhone);
        }
      }
    }

    // 1. ดึงระดับแบตเตอรี่จริงของมือถือ
    async function initBatteryMonitor() {
      try {
        if ('getBattery' in navigator) {
          const battery = await navigator.getBattery();
          const updateBat = () => {
            batteryLevel = Math.round(battery.level * 100);
            document.getElementById('battery-text').innerText = `${batteryLevel}%`;
            if (batteryLevel <= 15) {
              document.getElementById('battery-badge').className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400 text-zinc-950 font-bold text-[11px] font-mono-num animate-pulse';
            }
          };
          updateBat();
          battery.addEventListener('levelchange', updateBat);
        }
      } catch (e) {}
    }

    // 2. แผนที่หน้าแจ้งเหตุ
    function initMiniMap() {
      map = L.map('sos-mini-map', { zoomControl: false }).setView([currentLat, currentLng], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

      marker = L.marker([currentLat, currentLng], { draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        currentLat = pos.lat;
        currentLng = pos.lng;
        updateCoordsUI('ปักหมุดตำแหน่งเอง');
      });
    }

    function updateCoordsUI(label) {
      document.getElementById('gps-badge').innerText = `📍 ${label}`;
      document.getElementById('coords-display').innerText = `${currentLat.toFixed(5)}, ${currentLng.toFixed(5)}`;
    }

    function detectLocation() {
      const badge = document.getElementById('gps-badge');
      badge.innerText = '📍 กำลังค้นหาพิกัด GPS...';

      if (!navigator.geolocation) {
        updateCoordsUI('อุปกรณ์ไม่รองรับ GPS (โปรดลากหมุด)');
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          currentLat = pos.coords.latitude;
          currentLng = pos.coords.longitude;
          if (map && marker) {
            map.setView([currentLat, currentLng], 16);
            marker.setLatLng([currentLat, currentLng]);
          }
          updateCoordsUI(`จับพิกัด GPS สำเร็จ (±${Math.round(pos.coords.accuracy)} ม.)`);
        },
        () => updateCoordsUI('กรุณาเปิด GPS หรือลากหมุดบนแผนที่'),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }

    function adjustCount(inputId, delta, minVal) {
      const el = document.getElementById(inputId);
      const next = Math.max(minVal, (parseInt(el.value, 10) || 0) + delta);
      el.value = next;

      const totalEl = document.getElementById('total-victims');
      const vSum = (parseInt(document.getElementById('vg-bedridden').value, 10) || 0)
                 + (parseInt(document.getElementById('vg-elderly').value, 10) || 0)
                 + (parseInt(document.getElementById('vg-infant').value, 10) || 0);
      if (vSum > parseInt(totalEl.value, 10)) {
        totalEl.value = vSum;
      }
    }

    // 3. ส่งสัญญาณแจ้งเหตุ SOS -> บันทึกเบอร์และเข้าสู่โหมดติดตามสดทันที
    async function submitSOS(e) {
      e.preventDefault();
      const btn = document.getElementById('submit-sos-btn');
      const phone = document.getElementById('sos-phone').value.trim();
      const name = document.getElementById('sos-name').value.trim();

      if (!phone || phone.length < 9) {
        showToast('กรุณากรอกเบอร์โทรศัพท์ที่ติดต่อได้ให้ถูกต้อง', 'error');
        return;
      }

      btn.disabled = true;
      btn.innerText = '⏳ กำลังส่งสัญญาณไปยังศูนย์บัญชาการ...';

      const payload = {
        phone_number: phone,
        full_name: name || null,
        latitude: currentLat,
        longitude: currentLng,
        needs: {
          evacuate: document.getElementById('need-evacuate').checked,
          food_water: document.getElementById('need-food').checked,
          medicine: document.getElementById('need-medicine').checked
        },
        vulnerable_groups: {
          bedridden: parseInt(document.getElementById('vg-bedridden').value, 10) || 0,
          elderly: parseInt(document.getElementById('vg-elderly').value, 10) || 0,
          infant: parseInt(document.getElementById('vg-infant').value, 10) || 0
        },
        total_victims: parseInt(document.getElementById('total-victims').value, 10) || 1,
        battery_level: batteryLevel,
        source_channel: 'app_online'
      };

      try {
        const res = await fetch(`${API_BASE}/sos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.error || 'ส่งข้อมูลไม่สำเร็จ');

        trackedPhone = phone;
        localStorage.setItem('aquasafe_citizen_phone', phone);
        localStorage.setItem('aquasafe_citizen_name', name);

        showToast('✓ ส่งพิกัดสำเร็จ! กำลังเปิดหน้าติดตามทีมกู้ภัยสด', 'success');
        switchTopMode('track');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerText = '🚨 ส่งสัญญาณขอความช่วยเหลือทันที';
      }
    }

    // 4. ระบบล็อกอินติดตามสถานะสดสำหรับประชาชน
    function handleCitizenLogin(e) {
      e.preventDefault();
      const phone = document.getElementById('track-phone-input').value.trim();
      if (!phone || phone.length < 9) {
        showToast('กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง', 'error');
        return;
      }
      trackedPhone = phone;
      localStorage.setItem('aquasafe_citizen_phone', phone);
      startLiveTracking(phone);
    }

    function logoutCitizen() {
      stopLiveTracking();
      trackedPhone = '';
      localStorage.removeItem('aquasafe_citizen_phone');
      document.getElementById('live-tracking-dashboard').classList.add('hidden');
      document.getElementById('citizen-login-box').classList.remove('hidden');
      document.getElementById('track-phone-input').value = '';
    }

    function startLiveTracking(phone) {
      document.getElementById('citizen-login-box').classList.add('hidden');
      document.getElementById('live-tracking-dashboard').classList.remove('hidden');
      document.getElementById('tracked-phone-label').innerText = phone;

      fetchLiveTrackData(phone);
      stopLiveTracking();
      trackTimer = setInterval(() => fetchLiveTrackData(phone), 5000);
    }

    function stopLiveTracking() {
      if (trackTimer) {
        clearInterval(trackTimer);
        trackTimer = null;
      }
    }

    async function fetchLiveTrackData(phone) {
      try {
        const res = await fetch(`${API_BASE}/sos/track/${encodeURIComponent(phone)}`);
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'ไม่พบข้อมูลการแจ้งเหตุของเบอร์นี้', 'error');
          logoutCitizen();
          return;
        }

        const c = data.case;
        const logs = data.logs || [];
        const rescuer = data.rescuer;

        document.getElementById('track-case-code').innerText = `#${c.case_id.slice(0, 8).toUpperCase()}`;

        // อัปเดต Stepper สถานะ 3 ขั้น
        const badge = document.getElementById('track-status-badge');
        const step2 = document.getElementById('step-2');
        const step3 = document.getElementById('step-3');

        if (c.status === 'pending') {
          badge.innerText = '⏳ รอหน่วยกู้ภัยรับงาน...';
          badge.className = 'px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800';
          step2.className = 'p-2 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-400 font-medium';
          step3.className = 'p-2 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-400 font-medium';
        } else if (c.status === 'claimed') {
          badge.innerText = '🚨 หน่วยกู้ภัยรับงานแล้ว กำลังเดินทาง!';
          badge.className = 'px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 animate-pulse';
          step2.className = 'p-2 rounded-xl bg-blue-600 border border-blue-600 text-white font-bold';
          step3.className = 'p-2 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-400 font-medium';
        } else {
          badge.innerText = '✓ ช่วยเหลือสำเร็จ (ปิดเคสแล้ว)';
          badge.className = 'px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800';
          step2.className = 'p-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold';
          step3.className = 'p-2 rounded-xl bg-emerald-600 border border-emerald-600 text-white font-bold';
        }

        // แสดงการ์ดข้อมูลทีมกู้ภัย & ระยะห่างสด
        const rescuerCard = document.getElementById('rescuer-info-card');
        if (rescuer && c.status === 'claimed') {
          rescuerCard.classList.remove('hidden');
          document.getElementById('rescuer-name-text').innerText = rescuer.full_name;
          const distText = rescuer.distance_meters >= 1000
            ? `ห่างจากคุณ ${(rescuer.distance_meters / 1000).toFixed(2)} กม.`
            : `ห่างจากคุณ ${rescuer.distance_meters.toLocaleString()} เมตร`;
          document.getElementById('rescuer-distance-text').innerText = `📍 ${distText} (อัปเดตสด)`;
          document.getElementById('rescuer-call-btn').href = `tel:${rescuer.phone_number}`;
        } else if (c.status === 'claimed') {
          rescuerCard.classList.remove('hidden');
          document.getElementById('rescuer-name-text').innerText = c.assigned_team_name || 'ทีมปฏิบัติการภาคสนาม';
          document.getElementById('rescuer-distance-text').innerText = 'กำลังเข้าพื้นที่ช่วยเหลือ';
          document.getElementById('rescuer-call-btn').href = 'tel:1669';
        } else {
          rescuerCard.classList.add('hidden');
        }

        // อัปเดตแผนที่ติดตามสด
        updateTrackLiveMap(c, rescuer);

        // อัปเดตประวัติการประสานงาน (Logs)
        const logsEl = document.getElementById('track-logs-list');
        logsEl.innerHTML = logs.map(l => {
          const timeStr = new Date(l.created_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
          return `
            <div class="flex items-start gap-2 p-2 rounded-lg bg-zinc-50 border border-zinc-100">
              <span class="font-mono-num text-[11px] text-zinc-400 whitespace-nowrap">${timeStr}</span>
              <div class="text-zinc-800">${l.note || l.new_status}</div>
            </div>
          `;
        }).join('');

        loadNearbyShelters(c.latitude, c.longitude);
      } catch (err) {
        console.error(err);
      }
    }

    function updateTrackLiveMap(sosCase, rescuer) {
      if (!trackMap) {
        trackMap = L.map('track-live-map', { zoomControl: false }).setView([sosCase.latitude, sosCase.longitude], 15);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(trackMap);
      }
      setTimeout(() => trackMap.invalidateSize(), 100);

      // หมุดผู้ประสบภัย (สีแดง)
      if (!victimTrackMarker) {
        victimTrackMarker = L.circleMarker([sosCase.latitude, sosCase.longitude], {
          radius: 9, fillColor: '#DC2626', color: '#fff', weight: 3, fillOpacity: 1
        }).addTo(trackMap).bindPopup('<b>จุดของคุณ</b>');
      } else {
        victimTrackMarker.setLatLng([sosCase.latitude, sosCase.longitude]);
      }

      // หมุดเจ้าหน้าที่กู้ภัยสด (สีน้ำเงิน)
      if (rescuer && rescuer.latitude && rescuer.longitude) {
        if (!rescuerTrackMarker) {
          rescuerTrackMarker = L.circleMarker([rescuer.latitude, rescuer.longitude], {
            radius: 10, fillColor: '#2563EB', color: '#fff', weight: 3, fillOpacity: 1
          }).addTo(trackMap).bindPopup(`<b>🚨 ${rescuer.full_name}</b>`);
        } else {
          rescuerTrackMarker.setLatLng([rescuer.latitude, rescuer.longitude]);
        }

        // ลากเส้นประระหว่างทีมกู้ภัยกับจุดของผู้แจ้งเหตุ
        const latlngs = [
          [rescuer.latitude, rescuer.longitude],
          [sosCase.latitude, sosCase.longitude]
        ];
        if (!routeLine) {
          routeLine = L.polyline(latlngs, { color: '#2563EB', weight: 3, dashArray: '6, 8' }).addTo(trackMap);
        } else {
          routeLine.setLatLngs(latlngs);
        }

        trackMap.fitBounds(L.latLngBounds(latlngs), { padding: [45, 45], maxZoom: 16 });
      } else {
        if (rescuerTrackMarker) {
          trackMap.removeLayer(rescuerTrackMarker);
          rescuerTrackMarker = null;
        }
        if (routeLine) {
          trackMap.removeLayer(routeLine);
          routeLine = null;
        }
        trackMap.setView([sosCase.latitude, sosCase.longitude], 15);
      }
    }

    async function loadNearbyShelters(lat, lng) {
      const listEl = document.getElementById('nearby-shelters-list');
      try {
        const res = await fetch(`${API_BASE}/shelters`);
        const data = await res.json();
        const shelters = (data.shelters || []).map(s => {
          const dist = calcDistanceKm(lat, lng, s.latitude, s.longitude);
          return { ...s, dist };
        }).sort((a, b) => a.dist - b.dist).slice(0, 3);

        if (shelters.length === 0) {
          listEl.innerHTML = `<div class="text-zinc-400 text-center py-2">ยังไม่มีข้อมูลศูนย์พักพิงในพื้นที่</div>`;
          return;
        }

        listEl.innerHTML = shelters.map(s => {
          const gmaps = `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${s.latitude},${s.longitude}`;
          return `
            <div class="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
              <div>
                <div class="font-bold text-zinc-900">${s.name}</div>
                <div class="text-[11px] text-zinc-500 font-mono-num">
                  ห่าง ${s.dist.toFixed(1)} กม. • รองรับ ${s.current_occupancy}/${s.capacity} คน
                </div>
              </div>
              <a href="${gmaps}" target="_blank" class="px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white font-semibold text-[11px] whitespace-nowrap">
                🧭 นำทาง
              </a>
            </div>
          `;
        }).join('');
      } catch (e) {}
    }

    function calcDistanceKm(lat1, lon1, lat2, lon2) {
      const R = 6371;
      const dLat = (lat2 - lat1) * Math.PI / 180;
      const dLon = (lon2 - lon1) * Math.PI / 180;
      const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                Math.sin(dLon/2) * Math.sin(dLon/2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    }

    function showToast(msg, type) {
      const toast = document.getElementById('toast');
      toast.innerText = msg;
      toast.className = `fixed top-16 inset-x-4 z-[1000] px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-center ${
        type === 'error' ? 'bg-red-600 text-white' : 'bg-zinc-900 text-white'
      }`;
      toast.classList.remove('hidden');
      setTimeout(() => toast.classList.add('hidden'), 3200);
    }

    // เริ่มต้นการทำงาน
    const savedPhone = localStorage.getItem('aquasafe_citizen_phone');
    const savedName = localStorage.getItem('aquasafe_citizen_name');
    if (savedPhone) document.getElementById('sos-phone').value = savedPhone;
    if (savedName) document.getElementById('sos-name').value = savedName;

    initBatteryMonitor();
    initMiniMap();
    detectLocation();
  </script>
</body>
</html>