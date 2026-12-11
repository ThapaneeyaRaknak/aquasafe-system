const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

let mainWindow;

function startBackendServer() {
  try {
    // โหลดค่า .env จากโฟลเดอร์ backend ก่อนเริ่มรันเซิร์ฟเวอร์
    require('dotenv').config({ path: path.join(__dirname, 'backend', '.env') });
    // สั่งรันไฟล์ Backend Express Server อัตโนมัติ
    require(path.join(__dirname, 'backend', 'src', 'index.js'));
    console.log('✅ Backend Server started inside Electron');
  } catch (err) {
    console.error('❌ Failed to start backend:', err);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    icon: path.join(__dirname, 'icon.png'),
    title: 'AQUASAFE — Unified Rescue & Flood Telemetry',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // โหลดหน้าเว็บผ่าน Express Server (http://localhost:3000) เพื่อไม่ให้ติดปัญหาแผนที่และ CORS
  mainWindow.loadURL('http://localhost:3000');

  // เปิดลิงก์ภายนอก (เช่น Google Maps / โทรด่วน) ด้วยโปรแกรมของ Windows
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  startBackendServer();
  // รอ 1.5 วินาทีให้ Express พร้อมทำงาน แล้วเปิดหน้าต่างโปรแกรม
  setTimeout(createWindow, 1500);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});