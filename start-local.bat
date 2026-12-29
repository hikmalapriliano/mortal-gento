@echo off
echo Menjalankan Kaizan vs Shura 3D (Mode WiFi LAN Multiplayer)...
start "" http://localhost:8000
where node >nul 2>nul
if %errorlevel%==0 (
  node scripts/lan-server.mjs
) else (
  echo Node.js tidak ditemukan, menjalankan server statis Python (tanpa WiFi LAN)...
  python -m http.server 8000
)
