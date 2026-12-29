@echo off
echo Menjalankan Kaizan vs Shura 3D di http://localhost:8000 ...
echo Tekan Ctrl+C untuk berhenti.
start "" http://localhost:8000
python -m http.server 8000
