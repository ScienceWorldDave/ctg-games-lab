@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $shell=New-Object -ComObject WScript.Shell; $link=$shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'Pelagia Room 2.lnk')); $link.TargetPath=(Resolve-Path '.\Start Room 2.cmd').Path; $link.WorkingDirectory=(Get-Location).Path; $link.WindowStyle=7; $link.Save(); Write-Host 'Pelagia will launch when this Windows account signs in.'"
pause
