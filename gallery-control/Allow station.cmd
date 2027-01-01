@echo off
setlocal
echo Run as administrator on the station. Use the wired addresses from setup.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $local=[ipaddress](Read-Host 'Station wired IPv4'); $remote=[ipaddress](Read-Host 'VisVis wired IPv4'); if($remote.AddressFamily -ne 'InterNetwork' -or $remote.ToString() -eq '0.0.0.0' -or $local.AddressFamily -ne 'InterNetwork'){throw 'Invalid addresses'}; Get-NetIPAddress -IPAddress ($local.ToString()) -ErrorAction Stop | Out-Null; $id='CTG-VisVis-Control'; if(Get-NetFirewallRule -Name $id -ErrorAction SilentlyContinue){Remove-NetFirewallRule -Name $id}; New-NetFirewallRule -Name $id -DisplayName 'CTG Gallery control from VisVis' -Profile Private,Domain -Direction Inbound -Action Allow -Protocol TCP -LocalAddress ($local.ToString()) -RemoteAddress ($remote.ToString()) -LocalPort 8790"
pause
