@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $c=Get-Content -Raw .\hero-receiver.json | ConvertFrom-Json; $v=[ipaddress]$c.bind; $r=[ipaddress]$c.sender; $p=[int]$c.port; if(!$v -or !$r -or $p -lt 1024 -or $p -gt 65535 -or $r.ToString() -eq '0.0.0.0' -or $v.ToString() -eq '0.0.0.0'){throw 'Run Pair Heroes first.'}; $id='CTG-Pelagia-Hero-In'; if(Get-NetFirewallRule -Name $id -ErrorAction SilentlyContinue){Remove-NetFirewallRule -Name $id}; New-NetFirewallRule -Name $id -DisplayName 'CTG Pelagia hero from kiosk' -Profile Private,Domain -Direction Inbound -Action Allow -Protocol TCP -LocalAddress ($v.ToString()) -RemoteAddress ($r.ToString()) -LocalPort $p"
pause
