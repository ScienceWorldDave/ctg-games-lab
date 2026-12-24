@echo off
powershell.exe -NoProfile -Command "$p=Join-Path ([Environment]::GetFolderPath('Startup')) 'Pelagia Room 2.lnk'; if(Test-Path -LiteralPath $p){Remove-Item -LiteralPath $p}; Write-Host 'Pelagia sign-in shortcut removed.'"
pause
