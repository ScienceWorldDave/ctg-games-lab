# Pelagia • School of fish
Room 2 touchscreen and projector / Room 3 VisVis
Windows x64, release 1.0

## Before bringing it onto the floor

Use a wired exhibit LAN. Reserve an IPv4 address for each PC. Run ipconfig in a Command Prompt on each PC and use the Ethernet adapter's IPv4 address. Both PCs must be able to reach each other. The visitor station only needs outbound TCP to VisVis on port 8787. This build handles one schooling station. The operator, tracking controls and atlas continue to use VisVis loopback.

Keep the current gallery installation and TouchDesigner project intact. Use the two new folders side by side with the current installation during commissioning. Back up any local edits. The ZIPs include all game assets. The kiosk includes Electron. VisVis uses the existing Node.js 22 or later installation.

## 1. VisVis

1. Extract Pelagia-VisVis.zip into C:\CTG so that C:\CTG\Pelagia-VisVis\Start.cmd exists. Work from the extracted folder. At a maintenance break, stop the older CTG server with its Stop.cmd. Close any operator tabs. Only one server can use port 8080.
2. In Pelagia-VisVis run Pair Room 2.cmd as the exhibit account. Type the VisVis IPv4 address, then the Room 2 IPv4 address. Enter the current installed gallery folder or accept C:\CTG\CTG-Local. Enter a single hyphen only for a fresh install. The wizard copies available ctg-network.json, dist\layout.json and dist\CTGWalls.obj into the new folder. Existing settings in the original folder are left alone. Local changes to other game files are not imported.
3. Pairing creates school-receiver.json and station.json beside Start.cmd. Copy station.json to a USB drive for Room 2. Keep both files private. Pairing again issues a new shared key and requires recopying station.json.
4. On a Private or Domain exhibit network, run Allow Room 2.cmd as administrator if local firewall changes are permitted. It creates or replaces the rule named CTG-Pelagia-School-In for inbound TCP 8787 on the specified VisVis address from the Room 2 address only. If IT manages the firewall or the connection is on another profile, have IT apply that same restriction. Keep port 8080 on loopback. Avoid a broad Windows app exception for Node. School messages are authenticated and the paint is sent in clear over the trusted exhibit LAN.
5. Run Start.cmd. Leave the console open. Check for the line beginning "Room 2 schools on". In the existing TouchDesigner project reload the Web Render TOP at http://127.0.0.1:8080/gallery.html with the original 7420 x 2400 atlas and mapping. Keep the existing tracking, wall outputs, .toe and .tox. If it was already running, force a page reload so the new shaders and scripts load.
6. Open http://127.0.0.1:8080/operator.html on VisVis. In Live select Pelagia, unpause and confirm the TOP is rendering. Open http://127.0.0.1:8080/schools/status locally. "Ready" means the renderer has checked in. "Waiting for Pelagia" means it is paused, offline or showing other content. "Transferring" includes the last few seconds of the previous transition. A 404 means the listener is disabled or this is the older server.
7. For unattended operation, point the existing gallery start routine at this folder's Start.cmd after acceptance. Keep the original gallery folder for recovery.

## 2. Room 2 kiosk

1. Extract Pelagia-Room2.zip into C:\CTG. Keep Runtime and the scripts together. Use a folder writable by the kiosk account. Copy the paired station.json beside C:\CTG\Pelagia-Room2\Start Room 2.cmd. No npm install, web server or internet connection is required on this PC.
2. In Windows Display settings choose Extend these displays. Set the ELO 16 by 9 touchscreen as the main display and the 16 by 10 projector as the other display. Use the native resolutions, typically 1920 x 1080 and 1920 x 1200. Connect the ELO USB touch cable. Use Control Panel > Tablet PC Settings > Setup to align touch to the ELO only. Turn off sleep and screensavers for exhibit hours. Keep power and display connections stable.
3. Run Start Room 2.cmd. The touch UI includes the single fish and paint surface. The projection shows the school on black. For a one-monitor bench check run Preview on one screen.cmd instead. This preview can submit a real school if paired. The editor works offline. Release is available when Room 3 and the local renderers are ready.
4. Paint a distinctive stripe on each flank. Change a slider and check both views. Press Release school once. Follow the school left to Wall 2. Test acceptance below before enabling automatic launch.
5. Press Ctrl+Alt+Shift+Q with a maintenance keyboard to close the app. To start it on sign-in run Enable startup.cmd once as the kiosk account. This adds a shortcut in that user's Startup folder. Disable startup.cmd removes that shortcut. Configure automatic Windows sign-in separately through the site's existing management process if required. Reboot and verify. This app provides fullscreen operation and restart handling. Windows account lockdown and update scheduling remain site settings.

## Address and timing changes

Close the affected app before editing its JSON with Notepad. Keep the quotes around addresses and the shared key. Keep port and idleSeconds numeric. Restart after editing.

- Room 2 station.json uses host for the VisVis IPv4 address, port for the listener, and key for the private pairing value. editorDisplay defaults to "primary" and projectorDisplay to "secondary". Either can instead be the quoted numeric display ID or exact display label in station.log. The Windows display number may differ from that ID. Set both explicitly when using three or more monitors. preview defaults to false. idleSeconds defaults to 120 with a minimum of 30.
- VisVis school-receiver.json uses bind for its own wired IPv4 address, sender for the Room 2 IPv4 address, and the same port and key. Set enabled to false to disable the separate listener. After changing addresses or port, update the restricted firewall rule as well. Re-run Allow Room 2.cmd as administrator on a managed-by-you Private or Domain network.
- VisVis sets gapMetres to 6.096 for the unprojected 20 feet and metresPerSecond to 1.7. Supported ranges are 0 to 10 metres and 0.9 to 2.4 metres per second. The kiosk receives this timing when releasing.

## Acceptance check and troubleshooting

- The kiosk sends the slider values and a compressed 1024 x 650 RGBA paint layer once per release. The gallery checks the pairing and loads the paint into WebGL before scheduling the cue. A short preparation delay is expected. A failed preparation leaves the design available until the idle reset. A network or power loss after the final acknowledgement can still disrupt a cue.
- From the scheduled start, the first fish centre crosses the left edge in Room 2 at 2.6 seconds. With default timing the leading fish reaches the right edge of Wall 2 at about 6.2 seconds. The last crosses out of Room 2 at 9.6 seconds. The overlap is about 3.4 seconds. Check the bottom two thirds of the physical doorway on site. The oldest active shallow school heads out through the left edge of Wall 1. New fish then join Pelagia's visitor interactions.
- The five original shallow schools are replaced in order. After five releases the next release retires the first visitor design. The deep ambient shoals remain. Reloading the Web Render TOP can restore the five residents from the server. Stopping the VisVis server clears visitor designs. No paint archive is written.
- Check both projector and ELO after a reboot and a projector power cycle. Look at station.log for display IDs, launch and connection errors. Missing display, network, mismatched key, paused game or a stopped TOP will prevent a new handoff. After a release, visitors can edit the next design while Room 3 finishes the previous transition.
- If offline, run Test-NetConnection VISVIS_IP -Port 8787 in PowerShell on the kiosk, replacing VISVIS_IP with the actual address. Confirm the console address, network profile, firewall, host and sender, and that both pairing files came from the same run. Ensure VisVis has the correct wired address before starting the server. If the listener could not bind, restart Start.cmd after the network comes up.
- Commission with at least six different designs, including small fish at maximum count. Confirm the first design leaves, paint stretches as expected, no fish cross the lintel, no controls appear on the projector and no release begins while the TOP is paused. Measure unique frames at the Web Render TOP and final outputs under normal tracking and NDI load. A local software render does not establish gallery frame rate.
- To roll back, quit the kiosk, run Disable startup.cmd if needed and stop the new VisVis server with Stop.cmd. Start the original CTG-Local server, restore the original start routine and reload the TOP and operator. Remove the dedicated rule if it was added locally using PowerShell as administrator with Remove-NetFirewallRule -Name CTG-Pelagia-School-In. Preserve the original TouchDesigner setup.

## Source build

From the repository run node tools/test.mjs, node tools/audio-test.mjs, node tools/room2-test.mjs and node tools/release.mjs. For a fresh gallery folder use node tools/install-gallery.mjs C:\CTG\Pelagia-VisVis. Extract the official Electron v45.8.2 win32-x64 runtime into C:\CTG\Pelagia-Room2\Runtime and run node tools/install-room2.mjs C:\CTG\Pelagia-Room2. The verified runtime ZIP SHA-256 is 995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3. Leave the runtime license files in place. Production pairing files belong outside the repository.
