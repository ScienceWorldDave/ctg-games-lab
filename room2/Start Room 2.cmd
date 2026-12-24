@echo off
setlocal
cd /d "%~dp0"
if not exist "Runtime\electron.exe" (
 echo Extract the complete Room 2 zip first.
 pause
 exit /b 1
)
:run
start "" /wait "Runtime\electron.exe" %*
if "%errorlevel%"=="0" exit /b 0
timeout /t 5 /nobreak >nul
goto run
