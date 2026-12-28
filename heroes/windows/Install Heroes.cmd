@echo off
setlocal
cd /d "%~dp0..\.."
set "DEST=%~1"
if not defined DEST set "DEST=C:\CTG\Pelagia-Heroes"
set "RUNTIME=%~2"
if not defined RUNTIME set "RUNTIME=C:\CTG\Pelagia-Room2\Runtime"
if exist "%DEST%\.pelagia-heroes" set "RUNTIME=%DEST%\Runtime"
if not exist "%RUNTIME%\electron.exe" (
 echo Could not find Electron in "%RUNTIME%". See HEROES.md for setup.
 pause
 exit /b 1
)
set "ELECTRON_RUN_AS_NODE=1"
"%RUNTIME%\electron.exe" "%CD%\tools\install-heroes.mjs" "%DEST%" "%RUNTIME%"
if errorlevel 1 (
 echo Heroes installation failed.
 pause
 exit /b 1
)
pause
