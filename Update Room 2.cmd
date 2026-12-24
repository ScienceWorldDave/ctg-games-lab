@echo off
setlocal
cd /d "%~dp0"
set "DEST=%~1"
if not defined DEST set "DEST=C:\CTG\Pelagia-Room2"
if not exist "%DEST%\Runtime\electron.exe" goto missing
if not exist "%DEST%\station.json" goto missing
git switch main || goto failed
git pull --ff-only origin main || goto failed
set ELECTRON_RUN_AS_NODE=1
"%DEST%\Runtime\electron.exe" "%CD%\tools\install-room2.mjs" "%DEST%" || goto failed
echo Updated. Start Room 2 from the existing installation.
pause
exit /b 0
:missing
echo Check the destination. Keep Runtime and station.json in your original Room 2 folder.
:failed
echo Update incomplete.
pause
exit /b 1
