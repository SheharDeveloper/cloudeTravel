@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing (first time only)...
  call npm install
)
call npm start
pause
  