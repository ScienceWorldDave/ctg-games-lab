@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $c=Get-Content -Raw .\school-receiver.json | ConvertFrom-Json; $v=[ipaddress]$c.bind; $r=[ipaddress]$c.sender; $p=[int]$c.port; if(!$v -or !$r -or $p -lt 1024 -or $p -gt 65535 -or $r.ToString() -eq '0.0.0.0' -or $v.ToString() -eq '0.0.0.0'){throw 'Run Pair Room 2 first.'}; $id='CTG-Pelagia-School-In'; if(Get-NetFirewallRule -Name $id -ErrorAction SilentlyContinue){Remove-NetFirewallRule -Name $id}; New-NetFirewallRule -Name $id -DisplayName 'CTG Pelagia school from Room 2' -Profile Private,Domain -Direction Inbound -Action Allow -Protocol TCP -LocalAddress ($v.ToString()) -RemoteAddress ($r.ToString()) -LocalPort $p"
pause
