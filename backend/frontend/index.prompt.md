<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AQUASAFE — Unified Rescue & Flood Telemetry</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    body {
      font-family: 'Inter', 'IBM Plex Sans Thai', sans-serif;
      background-color: #FAFAFA;
      color: #18181B;
      -webkit-font-smoothing: antialiased;
    }
    .font-mono-num {
      font-family: 'JetBrains Mono', monospace;
      font-variant-numeric: tabular-nums;
    }
    #map {
      height: calc(100vh - 56px);
      z-index: 1;
      background: #E4E4E7;
    }
    ::-webkit-scrollbar { width: 4px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: #E4E4E7; border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: #A1A1AA; }

    .ping-dot { position: relative; }
    .ping-dot::after {
      content: '';
      position: absolute;
      inset: -4px;
      border-radius: 9999px;
      border: 1.5px solid #EF4444;
      animation: ripple 1.8s cubic-bezier(0, 0.2, 0.8, 1) infinite;
    }
    @keyframes ripple {
      0% { transform: scale(0.8); opacity: 1; }
      100% { transform: scale(2.1); opacity: 0; }
    }
    .leaflet-popup-content-wrapper {
      border-radius: 8px !important;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08) !important;
      border: 1px solid #E4E4E7 !important;
      padding: 0 !important;
    }
    .leaflet-popup-content {
      margin: 14px 16px !important;
      font-family: 'Inter', 'IBM Plex Sans Thai', sans-serif !important;
    }
  </style>
</head>
<body class="overflow-hidden selection:bg-zinc-900 selection:text-white">

  <!-- Minimalist Top Header -->
  <header class="h-14 bg-white border-b border-zinc-200 px-4 lg:px-6 flex items-center justify-between gap-2">
    <div class="flex items-center gap-2.5">
      <div class="w-2.5 h-2.5 rounded-full bg-zinc-900"></div>
      <span class="font-semibold tracking-tight text-sm text-zinc-900">AQUASAFE</span>
      <span class="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 hidden sm:inline">COMMAND HQ</span>
      <span class="text-zinc-300 hidden md:inline">/</span>
      <select id="province-select" onchange="changeProvince()" class="bg-zinc-50 border border-zinc-200 text-xs font-medium text-zinc-800 rounded-md px-2.5 py-1 focus:outline-none focus:border-zinc-900 cursor-pointer">
        <option value="13.7815,100.5025">กรุงเทพฯ (บางพลัด / ธนบุรี)</option>
      </select>
    </div>

    <div class="flex items-center gap-2.5">
      <div id="telemetry-pill" class="hidden xl:flex items-center gap-3 text-[11px] font-mono-num bg-zinc-50 border border-zinc-200 px-3 py-1 rounded-md text-zinc-600">
        <span id="weather-info">🌧️ -- mm | 🌡️ --°C</span>
        <span class="text-zinc-300">|</span>
        <span id="flood-info">🌊 RIVER: --</span>
      </div>

      <button onclick="exportCSV()" title="ดาวน์โหลดรายงาน CSV" class="hidden sm:flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 transition cursor-pointer">
        CSV
      </button>

      <button id="polling-btn" onclick="togglePolling()" class="flex items-center gap-1.5 text-[11px] font-mono-num px-2.5 py-1 rounded border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 transition cursor-pointer">
        <span id="polling-dot" class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
        <span id="polling-text">LIVE</span>
      </button>

      <div id="api-status" class="flex items-center gap-1.5 text-xs text-zinc-500">
        <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
        <span class="font-mono-num text-[11px]">SYNC</span>
      </div>

      <button onclick="syncAllData()" title="ซิงค์ข้อมูลทันที" class="text-xs font-medium text-zinc-600 hover:text-zinc-900 transition flex items-center gap-1 cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
      </button>
    </div>
  </header>

  <!-- Main Grid -->
  <div class="grid grid-cols-12 h-[calc(100vh-56px)]">

    <!-- Left Sidebar -->
    <aside class="col-span-12 lg:col-span-4 xl:col-span-3 bg-white border-r border-zinc-200 flex flex-col h-full overflow-hidden">
      
      <!-- 3-Way Segmented Switcher -->
      <div class="p-3 border-b border-zinc-200">
        <div class="grid grid-cols-3 bg-zinc-100 p-1 rounded-lg text-[11px] font-medium">
          <button id="tab-rescue" onclick="switchTab('rescue')" class="py-1.5 rounded-md bg-white text-zinc-900 shadow-xs transition cursor-pointer">
            ภารกิจ (<span id="case-count" class="font-mono-num">0</span>)
          </button>
          <button id="tab-citizen" onclick="switchTab('citizen')" class="py-1.5 rounded-md text-zinc-500 hover:text-zinc-900 transition cursor-pointer">
            แจ้ง SOS
          </button>
          <button id="tab-poi" onclick="switchTab('poi')" class="py-1.5 rounded-md text-zinc-500 hover:text-zinc-900 transition cursor-pointer">
            ปักหมุดจุด
          </button>
        </div>
      </div>

      <!-- PANEL 1: รายการเคส & จ่ายงาน -->
      <div id="panel-rescue" class="flex-1 overflow-y-auto flex flex-col">
        <div class="px-3 py-2 border-b border-zinc-100 flex items-center justify-between text-[10px] text-zinc-500 bg-zinc-50/70">
          <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-red-500"></span> P1</span>
          <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-400"></span> P2</span>
          <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span> จ่ายงานแล้ว</span>
          <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-red-600 ring-1 ring-amber-400"></span> หน่วยสด</span>
          <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-xs bg-blue-600"></span> พักพิง</span>
        </div>

        <div id="cases-list" class="divide-y divide-zinc-100 flex-1">
          <p class="text-center text-zinc-400 text-xs py-12">กำลังซิงค์ข้อมูลจากฐานข้อมูล...</p>
        </div>
      </div>

      <!-- PANEL 2: ฟอร์มส่งสัญญาณ SOS (สำหรับศูนย์รับแจ้งทางโทรศัพท์) -->
      <div id="panel-citizen" class="hidden flex-1 overflow-y-auto p-5 space-y-4">
        <button type="button" onclick="getRealLocation()" class="w-full py-2 px-3 rounded-md border border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-zinc-900 text-xs font-medium flex items-center justify-center gap-2 transition cursor-pointer">
          📍 ดึงตำแหน่ง GPS ปัจจุบันของฉัน
        </button>

        <form id="sos-form" onsubmit="submitSOS(event)" class="space-y-3.5 text-xs">
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">เบอร์ติดต่อผู้ประสบภัย *</label>
              <input type="text" id="phone_number" placeholder="08XXXXXXXX" required
                class="w-full font-mono-num bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900 transition" />
            </div>
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">ชื่อ / จุดสังเกต</label>
              <input type="text" id="full_name" placeholder="เช่น บ้านลุงสมชาย"
                class="w-full bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900 transition" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">Latitude</label>
              <input type="number" step="any" id="latitude" value="13.7391" required
                class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900 transition" />
            </div>
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">Longitude</label>
              <input type="number" step="any" id="longitude" value="100.8702" required
                class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900 transition" />
            </div>
          </div>

          <div>
            <label class="block text-zinc-500 mb-1 font-medium">ความต้องการเร่งด่วน</label>
            <div class="grid grid-cols-3 gap-2">
              <label class="flex items-center justify-center gap-1 border border-zinc-200 rounded-md py-2 px-1.5 cursor-pointer hover:bg-zinc-50 has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-900 has-[:checked]:text-white transition">
                <input type="checkbox" id="need_evacuate" checked class="hidden" />
                <span>อพยพด่วน</span>
              </label>
              <label class="flex items-center justify-center gap-1 border border-zinc-200 rounded-md py-2 px-1.5 cursor-pointer hover:bg-zinc-50 has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-900 has-[:checked]:text-white transition">
                <input type="checkbox" id="need_food" checked class="hidden" />
                <span>อาหาร/น้ำ</span>
              </label>
              <label class="flex items-center justify-center gap-1 border border-zinc-200 rounded-md py-2 px-1.5 cursor-pointer hover:bg-zinc-50 has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-900 has-[:checked]:text-white transition">
                <input type="checkbox" id="need_medicine" class="hidden" />
                <span>ยา/แพทย์</span>
              </label>
            </div>
          </div>

          <div>
            <label class="block text-zinc-500 mb-1 font-medium">กลุ่มเปราะบาง (คน)</label>
            <div class="grid grid-cols-3 gap-2">
              <div class="border border-zinc-200 rounded-md p-2">
                <span class="block text-[10px] text-zinc-400 mb-0.5">ติดเตียง</span>
                <input type="number" id="vg_bedridden" value="0" min="0" class="w-full font-mono-num text-sm font-medium text-zinc-900 focus:outline-none" />
              </div>
              <div class="border border-zinc-200 rounded-md p-2">
                <span class="block text-[10px] text-zinc-400 mb-0.5">ผู้สูงอายุ</span>
                <input type="number" id="vg_elderly" value="0" min="0" class="w-full font-mono-num text-sm font-medium text-zinc-900 focus:outline-none" />
              </div>
              <div class="border border-zinc-200 rounded-md p-2">
                <span class="block text-[10px] text-zinc-400 mb-0.5">เด็กเล็ก</span>
                <input type="number" id="vg_infant" value="0" min="0" class="w-full font-mono-num text-sm font-medium text-zinc-900 focus:outline-none" />
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">ผู้ประสบภัยรวม</label>
              <input type="number" id="total_victims" value="1" min="1" required
                class="w-full font-mono-num bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900 transition" />
            </div>
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">แบตเตอรี่ (%)</label>
              <input type="number" id="battery_level" value="50" min="1" max="100" required
                class="w-full font-mono-num bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900 transition" />
            </div>
          </div>

          <button type="submit" class="w-full py-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs tracking-wide transition cursor-pointer">
            บันทึกแจ้งเหตุเข้าระบบ (SOS)
          </button>
        </form>
      </div>

      <!-- PANEL 3: ฟอร์มปักหมุดจุดน้ำท่วม & ศูนย์พักพิง -->
      <div id="panel-poi" class="hidden flex-1 overflow-y-auto p-5 space-y-4">
        <div class="p-2.5 rounded-md bg-zinc-50 border border-zinc-200 text-[11px] text-zinc-600">
          💡 <b>วิธีจัดการหมุด:</b> คลิกแผนที่เพื่อปักหมุดใหม่ หรือคลิกที่หมุดเดิมบนแผนที่เพื่อ <b>อัปเดตยอดเข้าพัก / ลบจุดน้ำท่วม</b>
        </div>

        <div class="grid grid-cols-2 gap-2 text-xs font-medium">
          <button type="button" id="poi-type-hazard" onclick="switchPoiForm('hazard')" class="py-2 px-2 rounded-md border border-orange-500 bg-orange-50 text-orange-700 flex items-center justify-center gap-1.5 cursor-pointer">
            <span class="w-2 h-2 rotate-45 bg-orange-500"></span> จุดน้ำท่วม
          </button>
          <button type="button" id="poi-type-shelter" onclick="switchPoiForm('shelter')" class="py-2 px-2 rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 flex items-center justify-center gap-1.5 cursor-pointer">
            <span class="w-2 h-2 rounded-xs bg-blue-600"></span> ศูนย์พักพิง
          </button>
        </div>

        <!-- ฟอร์ม 3A: จุดน้ำท่วม -->
        <form id="hazard-form" onsubmit="submitHazard(event)" class="space-y-3.5 text-xs">
          <div>
            <label class="block text-zinc-500 mb-1 font-medium">ประเภทจุดเฝ้าระวัง</label>
            <select id="hazard_type" class="w-full bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900">
              <option value="deep_water">น้ำท่วมขังสูง / ถนนถูกตัดขาด (Deep Water)</option>
              <option value="power_line">กระแสไฟฟ้ารั่ว / เสาไฟล้ม (Power Line)</option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">Latitude</label>
              <input type="number" step="any" id="haz_lat" value="13.7391" required
                class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-md px-3 py-2 text-zinc-900" />
            </div>
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">Longitude</label>
              <input type="number" step="any" id="haz_lng" value="100.8702" required
                class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-md px-3 py-2 text-zinc-900" />
            </div>
          </div>

          <div>
            <label class="block text-zinc-500 mb-1 font-medium">ระดับน้ำโดยประมาณ (เซนติเมตร)</label>
            <input type="number" id="water_depth_cm" value="60" min="0" required
              class="w-full font-mono-num bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900" />
          </div>

          <div>
            <label class="block text-zinc-500 mb-1 font-medium">จุดสังเกต / รายละเอียดเพิ่มเติม</label>
            <input type="text" id="hazard_description" placeholder="เช่น หน้าซอย 5 รถเล็กห้ามผ่าน"
              class="w-full bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900" />
          </div>

          <button type="submit" class="w-full py-2.5 rounded-md bg-orange-600 hover:bg-orange-500 text-white font-medium text-xs tracking-wide transition cursor-pointer">
            ปักหมุดแจ้งจุดน้ำท่วม / อุปสรรค
          </button>
        </form>

        <!-- ฟอร์ม 3B: ศูนย์พักพิง -->
        <form id="shelter-form" onsubmit="submitShelter(event)" class="hidden space-y-3.5 text-xs">
          <div>
            <label class="block text-zinc-500 mb-1 font-medium">ชื่อศูนย์พักพิงชั่วคราว</label>
            <input type="text" id="shelter_name" placeholder="เช่น โรงเรียนวัดบวรมงคล" required
              class="w-full bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">Latitude</label>
              <input type="number" step="any" id="sh_lat" value="13.7391" required
                class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-md px-3 py-2 text-zinc-900" />
            </div>
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">Longitude</label>
              <input type="number" step="any" id="sh_lng" value="100.8702" required
                class="w-full font-mono-num bg-zinc-50 border border-zinc-200 rounded-md px-3 py-2 text-zinc-900" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">ความจุสูงสุด (คน)</label>
              <input type="number" id="shelter_capacity" value="200" min="1" required
                class="w-full font-mono-num bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900" />
            </div>
            <div>
              <label class="block text-zinc-500 mb-1 font-medium">เข้าพักแล้ว (คน)</label>
              <input type="number" id="shelter_occupancy" value="0" min="0" required
                class="w-full font-mono-num bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900" />
            </div>
          </div>

          <div>
            <label class="block text-zinc-500 mb-1 font-medium">เบอร์โทรผู้ประสานงานศูนย์</label>
            <input type="text" id="shelter_phone" placeholder="02-XXX-XXXX"
              class="w-full font-mono-num bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900" />
          </div>

          <div>
            <label class="block text-zinc-500 mb-1 font-medium">ที่ตั้ง / จุดสังเกต</label>
            <input type="text" id="shelter_address" placeholder="เช่น อาคารอเนกประสงค์ ชั้น 2"
              class="w-full bg-white border border-zinc-200 rounded-md px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900" />
          </div>

          <button type="submit" class="w-full py-2.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs tracking-wide transition cursor-pointer">
            ปักหมุดเปิดศูนย์พักพิง
          </button>
        </form>
      </div>
    </aside>

    <!-- Right Map Canvas -->
    <main class="col-span-12 lg:col-span-8 xl:col-span-9 relative">
      <div id="map"></div>

      <!-- Layer & Radar Filter Toggles -->
      <div class="absolute top-4 right-4 z-[900] flex flex-wrap items-center gap-2">
        <button id="toggle-units" onclick="toggleLayer('units')" class="bg-white/95 backdrop-blur-xs border border-zinc-200 px-3 py-1.5 rounded-md text-[11px] font-medium text-zinc-800 shadow-xs flex items-center gap-1.5 hover:border-zinc-400 transition cursor-pointer">
          <span class="w-2 h-2 rounded-full bg-red-600"></span> หน่วยภาคสนาม (<span id="unit-count" class="font-mono-num">0</span>)
        </button>
        <button id="toggle-radar" onclick="toggleRadar()" class="bg-white/95 backdrop-blur-xs border border-zinc-200 px-3 py-1.5 rounded-md text-[11px] font-medium text-zinc-800 shadow-xs flex items-center gap-1.5 hover:border-zinc-400 transition cursor-pointer">
          <span id="radar-dot" class="w-2 h-2 rounded-full bg-sky-500"></span> เรดาร์ฝน
        </button>
        <button id="toggle-shelters" onclick="toggleLayer('shelters')" class="bg-white/95 backdrop-blur-xs border border-zinc-200 px-3 py-1.5 rounded-md text-[11px] font-medium text-zinc-800 shadow-xs flex items-center gap-1.5 hover:border-zinc-400 transition cursor-pointer">
          <span class="w-2 h-2 rounded-xs bg-blue-600"></span> ศูนย์พักพิง (<span id="shelter-count" class="font-mono-num">0</span>)
        </button>
        <button id="toggle-hazards" onclick="toggleLayer('hazards')" class="bg-white/95 backdrop-blur-xs border border-zinc-200 px-3 py-1.5 rounded-md text-[11px] font-medium text-zinc-800 shadow-xs flex items-center gap-1.5 hover:border-zinc-400 transition cursor-pointer">
          <span class="w-2 h-2 rotate-45 bg-orange-500"></span> จุดน้ำท่วม (<span id="hazard-count" class="font-mono-num">0</span>)
        </button>
      </div>

      <!-- Minimal Toast -->
      <div id="toast" class="hidden fixed bottom-6 right-6 z-[1000] px-4 py-2.5 rounded-md shadow-lg text-xs font-medium border transition-all"></div>
    </main>

  </div>

  <!-- ===================================================================== -->
  <!-- MODAL: หน้าต่างจ่ายงานให้เจ้าหน้าที่ / อาสาสมัคร (DISPATCH MODAL)     -->
  <!-- ===================================================================== -->
  <div id="dispatch-modal" class="hidden fixed inset-0 z-[1100] bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4">
    <div class="bg-white border border-zinc-200 rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4">
      <div class="flex items-center justify-between border-b border-zinc-100 pb-3">
        <div>
          <span class="text-[10px] font-mono-num font-semibold text-blue-600 uppercase">COMMAND DISPATCH</span>
          <h3 class="text-base font-semibold text-zinc-900">มอบหมายภารกิจให้หน่วยปฏิบัติการ</h3>
        </div>
        <button onclick="closeDispatchModal()" class="text-zinc-400 hover:text-zinc-900 text-lg cursor-pointer">✕</button>
      </div>

      <div id="dispatch-case-summary" class="p-3 rounded-lg bg-zinc-50 border border-zinc-200 text-xs space-y-1">
      </div>

      <div class="space-y-3 text-xs">
        <div>
          <label class="block text-zinc-600 font-medium mb-1">เลือกหน่วยกู้ภัย หรือ ทีมอาสาสมัครที่รับผิดชอบ</label>
          <select id="dispatch-unit-select" class="w-full bg-white border border-zinc-300 rounded-lg px-3 py-2.5 text-zinc-900 font-medium focus:outline-none focus:border-zinc-900">
          </select>
        </div>

        <div>
          <label class="block text-zinc-600 font-medium mb-1">คำสั่งการ / หมายเหตุถึงคนหน้างาน (ถ้ามี)</label>
          <input type="text" id="dispatch-note-input" placeholder="เช่น นำเรือท้องแบนเข้าทางซอย 4 หรือ ส่งชุดถุงยังชีพ 3 ชุด"
            class="w-full bg-white border border-zinc-200 rounded-lg px-3 py-2 text-zinc-900 focus:outline-none focus:border-zinc-900" />
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 pt-2">
        <button onclick="closeDispatchModal()" class="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-600 hover:bg-zinc-50 cursor-pointer">
          ยกเลิก
        </button>
        <button onclick="confirmDispatch()" class="px-5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer">
          ยืนยันการจ่ายงาน
        </button>
      </div>
    </div>
  </div>

  <script>
    const API_BASE = window.location.origin.includes('http') ? `${window.location.origin}/api` : 'http://localhost:3000/api';
    let centerLat = 13.7391;
    let centerLng = 100.8702;
    let latestCases = [];
    let availableTeams = [];
    let onlineFieldUnits = [];
    let selectedDispatchCaseId = null;

    const PROVINCES = [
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

    const provSelect = document.getElementById('province-select');
    provSelect.innerHTML = PROVINCES.map(p => `<option value="${p.lat},${p.lng}">${p.n}</option>`).join('');

    const map = L.map('map', { zoomControl: false }).setView([centerLat, centerLng], 14);
    L.control.zoom({ position: 'bottomleft' }).addTo(map);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri'
    }).addTo(map);

    let searchCircle = L.circle([centerLat, centerLng], {
      color: '#18181B', weight: 1, dashArray: '4, 6', fillColor: '#18181B', fillOpacity: 0.015, radius: 50000
    }).addTo(map);

    const baseIcon = L.divIcon({
      className: 'custom-base',
      html: `<div style="background:#18181B; color:#fff; width:24px; height:24px; border-radius:6px; display:flex; align-items:center; justify-content:center; border:2px solid #fff; box-shadow:0 2px 8px rgba(0,0,0,0.2); font-size:10px; font-weight:600; font-family:'JetBrains Mono',monospace;">HQ</div>`,
      iconSize: [24, 24], iconAnchor: [12, 12]
    });
    let hqMarker = L.marker([centerLat, centerLng], { icon: baseIcon }).addTo(map)
      .bindPopup(`<div style="font-size:12px;"><strong style="color:#18181B;">จุดศูนย์กลางปฏิบัติการ</strong><br><span style="color:#71717A;">รัศมีค้นหา 50 กม.</span></div>`);

    let sosLayer = L.layerGroup().addTo(map);
    let sheltersLayer = L.layerGroup().addTo(map);
    let hazardsLayer = L.layerGroup().addTo(map);
    let fieldUnitsLayer = L.layerGroup().addTo(map);

    let rainLayer = null;
    let radarEnabled = true;
    let layerVisibility = { shelters: true, hazards: true, units: true };
    let tempClickMarker = null;

    async function renderFieldUnits() {
      try {
        const res = await fetch(`${API_BASE}/field/units`);
        if (!res.ok) return;
        const data = await res.json();
        onlineFieldUnits = data.units || [];
        document.getElementById('unit-count').innerText = onlineFieldUnits.length;

        fieldUnitsLayer.clearLayers();
        onlineFieldUnits.forEach(u => {
          const isRescuer = u.role === 'rescuer';
          const bg = isRescuer ? '#DC2626' : '#D97706';
          const label = isRescuer ? '🚨 กู้ภัย' : '🦺 อาสา';
          const icon = L.divIcon({
            className: 'field-unit-pin',
            html: `<div style="background:${bg}; color:#fff; padding:2px 8px; border-radius:999px; border:2px solid #fff; box-shadow:0 2px 8px rgba(0,0,0,0.35); font-size:11px; font-weight:700; white-space:nowrap;">${label}</div>`,
            iconSize: [64, 24], iconAnchor: [32, 12]
          });
          L.marker([u.latitude, u.longitude], { icon, zIndexOffset: 1000 }).addTo(fieldUnitsLayer)
            .bindPopup(`
              <div style="font-size:12px; min-width:180px;">
                <span style="font-size:10px; font-weight:700; color:${bg};">${isRescuer ? 'OFFICIAL RESCUER' : 'VOLUNTEER'} • ONLINE</span><br>
                <b>${u.full_name}</b><br>
                โทร: <a href="tel:${u.phone_number}" style="color:#2563EB; font-weight:600;">${u.phone_number}</a><br>
                เขต: ${u.zone || '-'}
              </div>
            `);
        });
      } catch (e) {}
    }

    async function loadTeams() {
      try {
        const res = await fetch(`${API_BASE}/teams`);
        if (res.ok) {
          const data = await res.json();
          availableTeams = data.teams || [];
        }
      } catch (e) {}
    }

    async function loadRainRadar() {
      try {
        const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
        if (!res.ok) return;
        const data = await res.json();
        const frames = (data.radar && data.radar.past) || [];
        if (!frames.length) return;
        const latest = frames[frames.length - 1];
        if (rainLayer) map.removeLayer(rainLayer);
        rainLayer = L.tileLayer(`${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`, {
          opacity: 0.45, maxNativeZoom: 7, maxZoom: 19, attribution: 'Radar &copy; RainViewer'
        });
        if (radarEnabled) rainLayer.addTo(map);
      } catch (e) {}
    }

    function toggleRadar() {
      radarEnabled = !radarEnabled;
      const btn = document.getElementById('toggle-radar');
      const dot = document.getElementById('radar-dot');
      if (radarEnabled && rainLayer) {
        rainLayer.addTo(map);
        btn.classList.remove('opacity-40');
        dot.className = 'w-2 h-2 rounded-full bg-sky-500';
      } else if (rainLayer) {
        map.removeLayer(rainLayer);
        btn.classList.add('opacity-40');
        dot.className = 'w-2 h-2 rounded-full bg-zinc-400';
      }
    }

    async function fetchTelemetry() {
      try {
        const [wRes, fRes] = await Promise.all([
          fetch(`https://api.open-meteo.com/v1/forecast?latitude=${centerLat}&longitude=${centerLng}&current=temperature_2m,precipitation&timezone=Asia%2FBangkok`),
          fetch(`https://flood-api.open-meteo.com/v1/flood?latitude=${centerLat}&longitude=${centerLng}&daily=river_discharge&forecast_days=3`)
        ]);
        if (wRes.ok) {
          const w = await wRes.json();
          document.getElementById('weather-info').innerText = `🌧️ ${w.current.precipitation} mm | 🌡️ ${Math.round(w.current.temperature_2m)}°C`;
        }
        if (fRes.ok) {
          const f = await fRes.json();
          const q = f.daily && f.daily.river_discharge ? f.daily.river_discharge[0] : null;
          document.getElementById('flood-info').innerText = q != null ? `🌊 RIVER: ${q.toFixed(1)} m³/s` : `🌊 RIVER: N/A`;
        }
      } catch (e) {}
    }

    map.on('click', function(e) {
      const lat = e.latlng.lat.toFixed(6);
      const lng = e.latlng.lng.toFixed(6);
      document.getElementById('latitude').value = lat;
      document.getElementById('longitude').value = lng;
      document.getElementById('haz_lat').value = lat;
      document.getElementById('haz_lng').value = lng;
      document.getElementById('sh_lat').value = lat;
      document.getElementById('sh_lng').value = lng;

      if (tempClickMarker) map.removeLayer(tempClickMarker);
      const pinIcon = L.divIcon({
        className: 'temp-pin',
        html: `<div style="width:14px; height:14px; background:#18181B; border:2.5px solid #fff; border-radius:50%; box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
        iconSize: [14, 14], iconAnchor: [7, 7]
      });
      tempClickMarker = L.marker([lat, lng], { icon: pinIcon }).addTo(map)
        .bindPopup(`<div style="font-size:11px; font-family:'JetBrains Mono',monospace;">PIN: ${lat}, ${lng}</div>`).openPopup();
    });

    function changeProvince() {
      const [lat, lng] = document.getElementById('province-select').value.split(',').map(Number);
      centerLat = lat;
      centerLng = lng;
      hqMarker.setLatLng([lat, lng]);
      searchCircle.setLatLng([lat, lng]);
      map.flyTo([lat, lng], 13, { duration: 0.8 });
      syncAllData();
      fetchTelemetry();
    }

    function createCaseIcon(priority, status) {
      let color = '#EF4444';
      let pingClass = 'ping-dot';
      if (status !== 'pending') { color = '#10B981'; pingClass = ''; }
      else if (priority === 2) { color = '#F59E0B'; pingClass = ''; }
      else if (priority >= 3) { color = '#10B981'; pingClass = ''; }

      return L.divIcon({
        className: 'custom-sos',
        html: `<div class="${pingClass}" style="background:${color}; width:16px; height:16px; border-radius:9999px; border:2.5px solid #FFFFFF; box-shadow:0 2px 6px rgba(0,0,0,0.25);"></div>`,
        iconSize: [16, 16], iconAnchor: [8, 8]
      });
    }

    const shelterIcon = L.divIcon({
      className: 'custom-shelter',
      html: `<div style="background:#2563EB; color:#fff; width:22px; height:22px; border-radius:5px; display:flex; align-items:center; justify-content:center; border:2px solid #fff; box-shadow:0 2px 6px rgba(37,99,235,0.35); font-size:11px; font-weight:700; font-family:'JetBrains Mono',monospace;">H</div>`,
      iconSize: [22, 22], iconAnchor: [11, 11]
    });

    const hazardIcon = L.divIcon({
      className: 'custom-hazard',
      html: `<div style="background:#F97316; color:#fff; width:20px; height:20px; transform:rotate(45deg); border-radius:3px; display:flex; align-items:center; justify-content:center; border:2px solid #fff; box-shadow:0 2px 6px rgba(249,115,22,0.35);"><span style="transform:rotate(-45deg); font-size:11px; font-weight:700;">!</span></div>`,
      iconSize: [20, 20], iconAnchor: [10, 10]
    });

    async function syncAllData() {
      const statusEl = document.getElementById('api-status');
      try {
        const [sosRes, shelterRes, hazardRes] = await Promise.all([
          fetch(`${API_BASE}/sos/nearby?lat=${centerLat}&lng=${centerLng}&radius=50000`),
          fetch(`${API_BASE}/shelters`),
          fetch(`${API_BASE}/hazards`)
        ]);

        if (!sosRes.ok) throw new Error('API Error');

        const sosData = await sosRes.json();
        const shelterData = shelterRes.ok ? await shelterRes.json() : { shelters: [] };
        const hazardData = hazardRes.ok ? await hazardRes.json() : { hazards: [] };

        latestCases = sosData.cases || [];
        statusEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span class="text-zinc-600 font-mono-num text-[11px]">ONLINE</span>`;

        renderCases(latestCases);
        renderShelters(shelterData.shelters || []);
        renderHazards(hazardData.hazards || []);
        renderFieldUnits();
      } catch (err) {
        statusEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-red-500"></span><span class="text-red-600 font-mono-num text-[11px]">OFFLINE</span>`;
      }
    }

    function renderShelters(shelters) {
      document.getElementById('shelter-count').innerText = shelters.length;
      sheltersLayer.clearLayers();
      shelters.forEach(s => {
        const available = Math.max(0, s.capacity - s.current_occupancy);
        L.marker([s.latitude, s.longitude], { icon: shelterIcon }).addTo(sheltersLayer)
          .bindPopup(`
            <div style="min-width:210px;">
              <span style="font-family:'JetBrains Mono',monospace; font-size:10px; font-weight:600; color:#2563EB;">SHELTER • ศูนย์พักพิง</span>
              <div style="font-weight:600; font-size:13px; color:#18181B; margin:4px 0;">${s.name}</div>
              <div style="font-family:'JetBrains Mono',monospace; font-size:11px; background:#EFF6FF; color:#1D4ED8; padding:4px 8px; border-radius:4px; margin-bottom:8px;">
                ว่าง ${available} / ${s.capacity} ที่ (พักอยู่ ${s.current_occupancy})
              </div>
              <div style="display:flex; gap:4px; align-items:center; margin-bottom:6px;">
                <input type="number" id="occ-${s.shelter_id}" value="${s.current_occupancy}" min="0" max="${s.capacity}"
                  style="width:70px; font-family:'JetBrains Mono',monospace; font-size:11px; border:1px solid #D4D4D8; border-radius:4px; padding:4px 6px;" />
                <button onclick="updateShelterOcc('${s.shelter_id}')"
                  style="flex:1; background:#2563EB; color:#fff; border:none; border-radius:4px; padding:5px 8px; font-size:11px; font-weight:500; cursor:pointer;">
                  อัปเดตยอดพัก
                </button>
              </div>
              <button onclick="closeShelter('${s.shelter_id}')"
                style="width:100%; background:#F4F4F5; color:#71717A; border:1px solid #E4E4E7; border-radius:4px; padding:4px; font-size:10px; cursor:pointer;">
                ปิดศูนย์พักพิงชั่วคราวนี้
              </button>
            </div>
          `);
      });
    }

    function renderHazards(hazards) {
      document.getElementById('hazard-count').innerText = hazards.length;
      hazardsLayer.clearLayers();
      const typeLabel = {
        deep_water: 'น้ำท่วมขังสูง / ถนนถูกตัดขาด',
        power_line: 'กระแสไฟฟ้ารั่ว / เสาไฟล้ม'
      };
      hazards.forEach(h => {
        L.marker([h.latitude, h.longitude], { icon: hazardIcon }).addTo(hazardsLayer)
          .bindPopup(`
            <div style="min-width:195px;">
              <span style="font-family:'JetBrains Mono',monospace; font-size:10px; font-weight:600; color:#EA580C;">HAZARD • จุดเฝ้าระวัง</span>
              <div style="font-weight:600; font-size:13px; color:#18181B; margin:4px 0;">${typeLabel[h.hazard_type] || 'จุดน้ำท่วมเฝ้าระวัง'}</div>
              ${h.description ? `<div style="font-size:11px; color:#52525B; margin-bottom:4px;">จุดสังเกต: ${h.description}</div>` : ''}
              <div style="font-family:'JetBrains Mono',monospace; font-size:11px; background:#FFF7ED; color:#C2410C; padding:4px 8px; border-radius:4px; margin-bottom:8px;">
                ระดับน้ำ: ${h.water_depth_cm || 0} cm
              </div>
              <button onclick="closeHazard('${h.hazard_id}')"
                style="width:100%; background:#059669; color:#fff; border:none; border-radius:4px; padding:6px 8px; font-size:11px; font-weight:500; cursor:pointer;">
                ✓ น้ำลด / เคลียร์เส้นทางแล้ว
              </button>
            </div>
          `);
      });
    }

    async function updateShelterOcc(shelterId) {
      const val = document.getElementById(`occ-${shelterId}`).value;
      try {
        const res = await fetch(`${API_BASE}/shelters/${shelterId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ current_occupancy: parseInt(val, 10) || 0 })
        });
        if (!res.ok) throw new Error('อัปเดตไม่สำเร็จ');
        showToast('อัปเดตจำนวนผู้เข้าพักเรียบร้อย', 'success');
        map.closePopup();
        syncAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function closeShelter(shelterId) {
      try {
        const res = await fetch(`${API_BASE}/shelters/${shelterId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_active: false })
        });
        if (!res.ok) throw new Error('ปิดศูนย์ไม่สำเร็จ');
        showToast('ปิดศูนย์พักพิงออกจากแผนที่แล้ว', 'success');
        map.closePopup();
        syncAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function closeHazard(hazardId) {
      try {
        const res = await fetch(`${API_BASE}/hazards/${hazardId}/close`, { method: 'PATCH' });
        if (!res.ok) throw new Error('ปิดจุดเฝ้าระวังไม่สำเร็จ');
        showToast('✓ เคลียร์จุดน้ำท่วมออกจากแผนที่เรียบร้อย', 'success');
        map.closePopup();
        syncAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    // =========================================================================
    // ระบบจ่ายงานให้เจ้าหน้าที่ / อาสาสมัคร (DISPATCH MODAL LOGIC)
    // =========================================================================
    function openDispatchModal(caseId) {
      const c = latestCases.find(item => item.case_id === caseId);
      if (!c) return;
      selectedDispatchCaseId = caseId;

      document.getElementById('dispatch-case-summary').innerHTML = `
        <div class="flex justify-between font-semibold text-zinc-900">
          <span>${c.full_name || 'ผู้แจ้งเหตุฉุกเฉิน'} (${c.phone_number})</span>
          <span class="font-mono-num">P${c.priority_level} • ${c.total_victims} คน</span>
        </div>
        <div class="text-zinc-500">พิกัด: ${c.latitude}, ${c.longitude} (ห่าง ${c.distance_meters} ม.)</div>
      `;

      const selectEl = document.getElementById('dispatch-unit-select');
      let optionsHtml = '';

      if (onlineFieldUnits.length > 0) {
        optionsHtml += `<optgroup label="🟢 หน่วยภาคสนามที่เข้ากะออนไลน์อยู่ตอนนี้ (${onlineFieldUnits.length})">`;
        optionsHtml += onlineFieldUnits.map(u => {
          const icon = u.role === 'rescuer' ? '🚨' : '🦺';
          return `<option value="${u.team_id || ''}|${u.full_name} (โทร ${u.phone_number})">${icon} ${u.full_name} — ${u.zone || 'พร้อมปฏิบัติงาน'}</option>`;
        }).join('');
        optionsHtml += `</optgroup>`;
      }

      if (availableTeams.length > 0) {
        optionsHtml += `<optgroup label="📋 ทีมปฏิบัติการหลักในระบบ">`;
        optionsHtml += availableTeams.map(t =>
          `<option value="${t.team_id}|${t.team_name}">🚤 ${t.team_name}</option>`
        ).join('');
        optionsHtml += `</optgroup>`;
      }

      optionsHtml += `
        <optgroup label="🦺 มอบหมายชุดอาสาสมัคร">
          <option value="|🦺 อาสาสมัครชุดเคลื่อนที่เร็ว (ส่งเสบียง/สำรวจ)">🦺 อาสาสมัครชุดเคลื่อนที่เร็ว (ส่งเสบียง/สำรวจ)</option>
          <option value="|🦺 อาสาสมัครเรือท้องแบน (อพยพพื้นที่น้ำตื้น)">🦺 อาสาสมัครเรือท้องแบน (อพยพพื้นที่น้ำตื้น)</option>
          <option value="|🏥 หน่วยแพทย์อาสาฉุกเฉิน (รับผู้ป่วยกลุ่มเปราะบาง)">🏥 หน่วยแพทย์อาสาฉุกเฉิน (รับผู้ป่วยกลุ่มเปราะบาง)</option>
        </optgroup>
      `;

      selectEl.innerHTML = optionsHtml;
      document.getElementById('dispatch-note-input').value = '';
      document.getElementById('dispatch-modal').classList.remove('hidden');
    }

    function closeDispatchModal() {
      document.getElementById('dispatch-modal').classList.add('hidden');
      selectedDispatchCaseId = null;
    }

    async function confirmDispatch() {
      if (!selectedDispatchCaseId) return;
      const rawVal = document.getElementById('dispatch-unit-select').value;
      const [teamId, unitName] = rawVal.split('|');
      const customNote = document.getElementById('dispatch-note-input').value.trim();
      const fullNote = `ศูนย์บัญชาการจ่ายงานให้ [${unitName}]${customNote ? ' — คำสั่ง: ' + customNote : ''}`;

      try {
        const res = await fetch(`${API_BASE}/sos/${selectedDispatchCaseId}/claim`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            team_id: teamId || null,
            actor_user_id: null,
            dispatch_note: fullNote
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'จ่ายงานไม่สำเร็จ');

        showToast(`✓ จ่ายงานให้ "${unitName}" เรียบร้อย`, 'success');
        closeDispatchModal();
        map.closePopup();
        syncAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    function renderCases(cases) {
      const listEl = document.getElementById('cases-list');
      document.getElementById('case-count').innerText = cases.length;
      sosLayer.clearLayers();

      if (cases.length === 0) {
        listEl.innerHTML = `<p class="text-center text-zinc-400 text-xs py-12">ไม่มีเคสรอความช่วยเหลือในรัศมี 50 กม.</p>`;
        return;
      }

      listEl.innerHTML = '';
      cases.forEach(c => {
        const isPending = c.status === 'pending';
        const dotColor = !isPending ? 'bg-emerald-500' :
                         c.priority_level === 1 ? 'bg-red-500' :
                         c.priority_level === 2 ? 'bg-amber-400' : 'bg-emerald-500';
        const priorityText = c.priority_level === 1 ? 'P1 CRITICAL' :
                             c.priority_level === 2 ? 'P2 URGENT' : 'P3 NORMAL';
        const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`;
        const assignedLabel = c.dispatch_note || (c.assigned_team_name ? `รับผิดชอบโดย: ${c.assigned_team_name}` : 'มอบหมายหน่วยปฏิบัติการแล้ว');

        const needsList = [];
        if (c.needs?.evacuate) needsList.push('🚤 อพยพ');
        if (c.needs?.food_water) needsList.push('🍱 อาหาร/น้ำ');
        if (c.needs?.medicine) needsList.push('💊 ยา');

        const vg = c.vulnerable_groups || {};
        const vgList = [];
        if (vg.bedridden > 0) vgList.push(`ติดเตียง ${vg.bedridden}`);
        if (vg.elderly > 0) vgList.push(`สูงอายุ ${vg.elderly}`);
        if (vg.infant > 0) vgList.push(`เด็ก ${vg.infant}`);

        const marker = L.marker([c.latitude, c.longitude], {
          icon: createCaseIcon(c.priority_level, c.status)
        }).addTo(sosLayer);

        marker.bindPopup(`
          <div style="min-width:220px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <span style="font-family:'JetBrains Mono',monospace; font-size:10px; font-weight:600; color:#71717A;">${priorityText}</span>
              <span style="font-family:'JetBrains Mono',monospace; font-size:11px; color:#18181B;">${c.distance_meters.toLocaleString()}m</span>
            </div>
            <div style="font-weight:600; font-size:13px; color:#18181B; margin-bottom:2px;">${c.full_name || 'ผู้แจ้งเหตุฉุกเฉิน'}</div>
            <div style="font-family:'JetBrains Mono',monospace; font-size:11px; color:#52525B; margin-bottom:6px;">
              ${c.phone_number} • ${c.total_victims} PAX • BAT ${c.battery_level}%
            </div>
            ${vgList.length ? `<div style="font-size:10px; color:#B91C1C; margin-bottom:6px;">กลุ่มเปราะบาง: ${vgList.join(', ')}</div>` : ''}
            ${!isPending ? `<div style="font-size:11px; background:#ECFDF5; color:#047857; padding:4px 8px; border-radius:4px; margin-bottom:8px;">✓ ${assignedLabel}</div>` : ''}
            <div style="display:flex; gap:6px;">
              <a href="${gmapsUrl}" target="_blank" style="flex:1; text-align:center; border:1px solid #E4E4E7; color:#18181B; padding:6px; border-radius:6px; font-size:11px; text-decoration:none;">นำทาง</a>
              ${isPending
                ? `<button onclick="openDispatchModal('${c.case_id}')" style="flex:2; background:#18181B; color:#fff; border:none; padding:6px 10px; border-radius:6px; font-size:11px; font-weight:500; cursor:pointer;">จ่ายงาน / รับเคส</button>`
                : `<button onclick="resolveCase('${c.case_id}')" style="flex:2; background:#059669; color:#fff; border:none; padding:6px 10px; border-radius:6px; font-size:11px; font-weight:500; cursor:pointer;">✓ ปิดเคสสำเร็จ</button>`
              }
            </div>
          </div>
        `);

        const row = document.createElement('div');
        row.className = 'p-4 hover:bg-zinc-50/80 transition';
        row.innerHTML = `
          <div class="flex items-center justify-between mb-1.5">
            <div class="flex items-center gap-2">
              <span class="w-2 h-2 rounded-full ${dotColor}"></span>
              <span class="font-mono-num text-[11px] font-medium text-zinc-500">${priorityText}</span>
            </div>
            <span class="font-mono-num text-xs text-zinc-500">${c.distance_meters.toLocaleString()} m</span>
          </div>

          <div class="flex items-baseline justify-between mb-1">
            <h3 class="text-sm font-medium text-zinc-900">${c.full_name || 'ผู้แจ้งเหตุฉุกเฉิน'}</h3>
            <span class="font-mono-num text-xs text-zinc-500">${c.phone_number}</span>
          </div>

          ${(needsList.length || vgList.length) ? `
            <div class="flex flex-wrap gap-1 mb-2">
              ${needsList.map(n => `<span class="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px]">${n}</span>`).join('')}
              ${vgList.map(v => `<span class="px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-[10px] font-medium">${v}</span>`).join('')}
            </div>
          ` : ''}

          ${!isPending ? `<div class="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 mb-2">✓ ${assignedLabel}</div>` : ''}

          <div class="flex items-center justify-between text-[11px] text-zinc-500 font-mono-num mb-3">
            <span>VICTIMS: ${c.total_victims}</span>
            <span class="${c.battery_level <= 15 ? 'text-red-600 font-semibold' : ''}">BAT: ${c.battery_level}%</span>
          </div>

          <div class="flex items-center gap-1.5">
            <button onclick="focusCase(${c.latitude}, ${c.longitude})" class="px-2 py-1.5 rounded border border-zinc-200 hover:border-zinc-400 text-[11px] font-medium text-zinc-600 transition cursor-pointer">
              ดูจุด
            </button>
            <a href="${gmapsUrl}" target="_blank" class="px-2 py-1.5 rounded border border-zinc-200 hover:border-zinc-400 text-[11px] font-medium text-zinc-600 transition">
              นำทาง
            </a>
            ${isPending
              ? `<button onclick="openDispatchModal('${c.case_id}')" class="flex-1 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-[11px] font-medium text-white transition cursor-pointer">
                  จ่ายงาน / มอบหมาย
                </button>`
              : `<button onclick="resolveCase('${c.case_id}')" class="flex-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-medium text-white transition cursor-pointer">
                  ✓ ปิดเคสสำเร็จ
                </button>`
            }
          </div>
        `;
        listEl.appendChild(row);
      });
    }

    function focusCase(lat, lng) {
      map.flyTo([lat, lng], 17, { duration: 0.8 });
    }

    function getRealLocation() {
      if (!navigator.geolocation) {
        showToast('เบราว์เซอร์ไม่รองรับการดึง GPS', 'error');
        return;
      }
      showToast('กำลังค้นหาพิกัด GPS...', 'success');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(6);
          const lng = pos.coords.longitude.toFixed(6);
          document.getElementById('latitude').value = lat;
          document.getElementById('longitude').value = lng;
          document.getElementById('haz_lat').value = lat;
          document.getElementById('haz_lng').value = lng;
          document.getElementById('sh_lat').value = lat;
          document.getElementById('sh_lng').value = lng;

          if (tempClickMarker) map.removeLayer(tempClickMarker);
          tempClickMarker = L.marker([lat, lng]).addTo(map)
            .bindPopup(`📍 ตำแหน่ง GPS จริงของคุณ<br>${lat}, ${lng}`).openPopup();
          map.flyTo([lat, lng], 16, { duration: 0.8 });
          showToast(`ดึงพิกัดสำเร็จ (±${Math.round(pos.coords.accuracy)} ม.)`, 'success');
        },
        () => showToast('ไม่สามารถเข้าถึง GPS ได้ กรุณาคลิกเลือกจุดบนแผนที่แทน', 'error'),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }

    async function submitSOS(e) {
      e.preventDefault();
      const payload = {
        phone_number: document.getElementById('phone_number').value.trim(),
        full_name: document.getElementById('full_name').value.trim() || null,
        latitude: parseFloat(document.getElementById('latitude').value),
        longitude: parseFloat(document.getElementById('longitude').value),
        needs: {
          evacuate: document.getElementById('need_evacuate').checked,
          food_water: document.getElementById('need_food').checked,
          medicine: document.getElementById('need_medicine').checked
        },
        vulnerable_groups: {
          bedridden: parseInt(document.getElementById('vg_bedridden').value) || 0,
          elderly: parseInt(document.getElementById('vg_elderly').value) || 0,
          infant: parseInt(document.getElementById('vg_infant').value) || 0
        },
        total_victims: parseInt(document.getElementById('total_victims').value) || 1,
        battery_level: parseInt(document.getElementById('battery_level').value) || 50,
        source_channel: 'command_hq'
      };

      try {
        const res = await fetch(`${API_BASE}/sos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'ส่ง SOS ไม่สำเร็จ');

        if (tempClickMarker) map.removeLayer(tempClickMarker);
        showToast(`ส่ง SOS สำเร็จ (ระดับ P${data.data.priority_level})`, 'success');
        switchTab('rescue');
        await syncAllData();
        map.flyTo([payload.latitude, payload.longitude], 16, { duration: 0.8 });
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function submitHazard(e) {
      e.preventDefault();
      const payload = {
        reported_by: null,
        hazard_type: document.getElementById('hazard_type').value,
        latitude: parseFloat(document.getElementById('haz_lat').value),
        longitude: parseFloat(document.getElementById('haz_lng').value),
        water_depth_cm: parseInt(document.getElementById('water_depth_cm').value) || 0,
        description: document.getElementById('hazard_description').value.trim() || null
      };

      try {
        const res = await fetch(`${API_BASE}/hazards`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'บันทึกจุดน้ำท่วมไม่สำเร็จ');

        if (tempClickMarker) map.removeLayer(tempClickMarker);
        document.getElementById('hazard_description').value = '';
        showToast('ปักหมุดจุดน้ำท่วมบนแผนที่เรียบร้อย', 'success');
        await syncAllData();
        map.flyTo([payload.latitude, payload.longitude], 16, { duration: 0.8 });
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function submitShelter(e) {
      e.preventDefault();
      const payload = {
        name: document.getElementById('shelter_name').value,
        latitude: parseFloat(document.getElementById('sh_lat').value),
        longitude: parseFloat(document.getElementById('sh_lng').value),
        capacity: parseInt(document.getElementById('shelter_capacity').value) || 100,
        current_occupancy: parseInt(document.getElementById('shelter_occupancy').value) || 0,
        contact_phone: document.getElementById('shelter_phone').value,
        address: document.getElementById('shelter_address').value
      };

      try {
        const res = await fetch(`${API_BASE}/shelters`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'บันทึกศูนย์พักพิงไม่สำเร็จ');

        if (tempClickMarker) map.removeLayer(tempClickMarker);
        document.getElementById('shelter_name').value = '';
        document.getElementById('shelter_address').value = '';
        showToast('ปักหมุดเปิดศูนย์พักพิงเรียบร้อย', 'success');
        await syncAllData();
        map.flyTo([payload.latitude, payload.longitude], 16, { duration: 0.8 });
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    async function resolveCase(caseId) {
      try {
        const res = await fetch(`${API_BASE}/sos/${caseId}/resolve`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actor_user_id: null,
            note: 'ปิดเคสโดยศูนย์บัญชาการหลัก (Command HQ)'
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'ไม่สามารถปิดเคสได้');

        showToast('✓ ปิดเคสเรียบร้อย ผู้ประสบภัยปลอดภัยแล้ว', 'success');
        syncAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    function exportCSV() {
      if (!latestCases.length) {
        showToast('ไม่มีข้อมูลเคสสำหรับส่งออก', 'error');
        return;
      }
      let csv = '\uFEFFรหัสเคส,ผู้แจ้งเหตุ,เบอร์โทร,ระดับวิกฤต,สถานะ,การมอบหมายงาน,จำนวนคน,แบตเตอรี่(%),ระยะทาง(ม.),ละติจูด,ลองจิจูด\n';
      latestCases.forEach(c => {
        csv += `${c.case_id},"${c.full_name || '-'}",${c.phone_number},P${c.priority_level},${c.status},"${c.dispatch_note || c.assigned_team_name || '-'}",${c.total_victims},${c.battery_level},${c.distance_meters},${c.latitude},${c.longitude}\n`;
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AquaSafe_SOS_${new Date().toISOString().slice(0,10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }

    function toggleLayer(type) {
      layerVisibility[type] = !layerVisibility[type];
      const layer = type === 'shelters' ? sheltersLayer : type === 'hazards' ? hazardsLayer : fieldUnitsLayer;
      const btn = document.getElementById(`toggle-${type}`);
      if (layerVisibility[type]) {
        map.addLayer(layer);
        btn.classList.remove('opacity-40');
      } else {
        map.removeLayer(layer);
        btn.classList.add('opacity-40');
      }
    }

    let isPolling = true;
    let pollingInterval = setInterval(syncAllData, 8000);

    function togglePolling() {
      isPolling = !isPolling;
      const dot = document.getElementById('polling-dot');
      const text = document.getElementById('polling-text');
      if (isPolling) {
        pollingInterval = setInterval(syncAllData, 8000);
        dot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse';
        text.innerText = 'LIVE';
        syncAllData();
      } else {
        clearInterval(pollingInterval);
        dot.className = 'w-1.5 h-1.5 rounded-full bg-zinc-400';
        text.innerText = 'PAUSED';
      }
    }

    function switchTab(tab) {
      document.getElementById('panel-rescue').classList.toggle('hidden', tab !== 'rescue');
      document.getElementById('panel-citizen').classList.toggle('hidden', tab !== 'citizen');
      document.getElementById('panel-poi').classList.toggle('hidden', tab !== 'poi');

      const activeCls = 'py-1.5 rounded-md bg-white text-zinc-900 shadow-xs transition cursor-pointer';
      const inactiveCls = 'py-1.5 rounded-md text-zinc-500 hover:text-zinc-900 transition cursor-pointer';

      document.getElementById('tab-rescue').className = tab === 'rescue' ? activeCls : inactiveCls;
      document.getElementById('tab-citizen').className = tab === 'citizen' ? activeCls : inactiveCls;
      document.getElementById('tab-poi').className = tab === 'poi' ? activeCls : inactiveCls;
    }

    function switchPoiForm(type) {
      const isHazard = type === 'hazard';
      document.getElementById('hazard-form').classList.toggle('hidden', !isHazard);
      document.getElementById('shelter-form').classList.toggle('hidden', isHazard);

      document.getElementById('poi-type-hazard').className = isHazard
        ? 'py-2 px-2 rounded-md border border-orange-500 bg-orange-50 text-orange-700 flex items-center justify-center gap-1.5 cursor-pointer'
        : 'py-2 px-2 rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 flex items-center justify-center gap-1.5 cursor-pointer';

      document.getElementById('poi-type-shelter').className = !isHazard
        ? 'py-2 px-2 rounded-md border border-blue-600 bg-blue-50 text-blue-700 flex items-center justify-center gap-1.5 cursor-pointer'
        : 'py-2 px-2 rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 flex items-center justify-center gap-1.5 cursor-pointer';
    }

    function showToast(msg, type) {
      const toast = document.getElementById('toast');
      toast.innerText = msg;
      toast.className = `fixed bottom-6 right-6 z-[1000] px-4 py-2.5 rounded-md shadow-lg text-xs font-medium border ${
        type === 'success' ? 'bg-zinc-900 border-zinc-800 text-white' : 'bg-red-50 border-red-200 text-red-700'
      }`;
      toast.classList.remove('hidden');
      setTimeout(() => toast.classList.add('hidden'), 3500);
    }

    loadTeams();
    syncAllData();
    loadRainRadar();
    fetchTelemetry();
  </script>
</body>
</html>