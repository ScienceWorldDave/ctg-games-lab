@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
title Pelagia Audio update
echo Close the Pelagia Audio window before updating.
tasklist /FI "IMAGENAME eq Pelagia-Audio.exe" /NH | findstr /I /C:"Pelagia-Audio.exe" >nul
if not errorlevel 1 (
 echo The player is still running. Close it and run this update again.
 goto failed
)
git branch --show-current | findstr /X /L "main" >nul
if errorlevel 1 (
 echo Open the main branch in this checkout first.
 goto failed
)
git diff --quiet HEAD -- pelagia-audio tools/install-pelagia-audio.sh "Update Pelagia Audio.cmd"
if errorlevel 1 (
 echo The Git copy of the player has local edits. Save them before pulling.
 goto failed
)
git pull --ff-only origin main || goto failed
set "destination=C:/CTG/Pelagia-Audio"
if not "%~1"=="" set "destination=%~1"
rem Run the installer with the shell already bundled with Git for Windows.
git -c "alias.pelagia-deploy=!sh tools/install-pelagia-audio.sh" pelagia-deploy "%destination%" || goto failed
echo Done. Start Pelagia-Audio.exe in the installed folder.
pause
exit /b 0
:failed
echo Update incomplete. See the message above.
pause
exit /b 1
