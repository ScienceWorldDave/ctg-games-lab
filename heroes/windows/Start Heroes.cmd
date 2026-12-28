@echo off
setlocal
cd /d "%~dp0"
if not exist "Runtime\resources\app\heroes\index.html" (
 echo Install Pelagia Heroes before starting it.
 pause
 exit /b 1
)
set "ELECTRON_RUN_AS_NODE="
start "" /wait "Runtime\electron.exe" %*
exit /b %errorlevel%
