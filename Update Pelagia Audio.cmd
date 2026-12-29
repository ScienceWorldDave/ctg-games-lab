@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
title Pelagia Audio update
echo Checking Pelagia Audio and Git...
tasklist /FI "IMAGENAME eq Pelagia-Audio.exe" /NH | findstr /I /C:"Pelagia-Audio.exe" >nul
if not errorlevel 1 (
 echo The player is still running. Close it and run this update again.
 goto failed
)
git --version || goto failed
git rev-parse --show-toplevel || goto failed
set "currentRef="
for /f "delims=" %%B in ('git symbolic-ref --quiet HEAD') do set "currentRef=%%B"
if not defined currentRef (
 echo No active branch. Check the Git status below before switching to main.
 git status -sb
 goto failed
)
if not "%currentRef%"=="refs/heads/main" (
 echo This checkout needs main. Current Git status follows.
 git status -sb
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
