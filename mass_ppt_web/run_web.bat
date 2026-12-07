@echo off
cd /d "%~dp0"
echo Starting Dongkwang Youth Mass PPT Studio...
start "" http://localhost:5173
npm run dev
