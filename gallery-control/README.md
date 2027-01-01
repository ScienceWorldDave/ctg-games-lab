# VisVis gallery control

On VisVis open **Gallery control** in the [local operator](http://127.0.0.1:8080/operator.html), or bookmark [the control panel](http://127.0.0.1:8080/control). Each large button affects every included station and optionally the Delta timeline. No internet connection is needed for either mode.

## First installation between shows

Use the wired gallery addresses throughout. Keep them stable with reservations or your existing static configuration. Each PC needs Node.js 22 or newer and a separate Git for Windows checkout of the main branch. On a new PC, connect the Wi-Fi dongle and run

```cmd
git clone --single-branch --branch main https://github.com/ScienceWorldDave/ctg-games-lab.git C:\CTG\ctg-games-lab
```

On existing PCs use `git pull --ff-only origin main` in the correct checkout. Move the dongle to the next PC once its updates finish.

1. **VisVis** — Use your existing Update VisVis.cmd launcher. Alternatively stop the gallery server, pull in the checkout, run `node tools\install-gallery.mjs "C:\CTG\CTG-Local"` with your actual Git-managed installation folder, and start its Start.cmd. Refresh Live and the Web Render TOP. The installer remembers the source checkout. Open the panel and select **Setup**.
2. **Each station** — Use the Windows account where your normal PM2 commands work. Keep it signed in with the desktop accessible. Check that Pelagia has its own installation outside Git. Close Pelagia and put the station in Molly mode. Update Fish and Heroes once to get the maintenance exit hook. For existing installations, from the updated checkout use the matching command below, substituting the actual folder. Close any old launcher waiting to restart the application.
3. In that checkout open **gallery-control → Set up station.cmd** as the ordinary exhibit user. Choose the station’s wired IPv4 and enter VisVis’s wired IPv4. Select the role. Compare the displayed PM2 list with the app that should stop for Pelagia. Verify the application path before typing YES. This starts a local helper and creates a minimized sign-in shortcut for that user. Copy the station address and private pairing key to the matching row on VisVis. If prompted by Windows, decline broad network access and use the scoped rule in step 4.
4. On the same station run **Allow station.cmd** as administrator. Enter the two wired addresses again. This allows TCP 8790 only from VisVis to that address on Private and Domain networks. For a Public gallery interface, have the network administrator configure an equivalent restricted rule for the correct interface and policy. Keep the Wi-Fi interface out of the rule.
5. On VisVis, tick **Include** for the stations you want and **Save setup**. Leave unused rows blank. You can save a pair without including it in group switches. Use **Status** to check the reported name, PM2 ID, state and application window. The small Molly and Pelagia buttons test one PC at a time and leave Delta and other PCs alone.
6. After testing each PC, optionally enable the Live projection checkbox. Open Live with TouchDesigner rendering the normal gallery URL. On a Pelagia switch VisVis will select and unpause Pelagia and wait for it to render. A Molly switch leaves that renderer alone and uses the Molly Delta cue to select the other NDI sources.

| Station role | PM2 choice | Typical application path |
| --- | --- | --- |
| fish | 0, verify locally | C:\CTG\Pelagia-Room2\Runtime\electron.exe |
| audio | 1, verify Ableton | C:\CTG\Pelagia-Audio\Pelagia-Audio.exe |
| heroes | Select from the local list | C:\CTG\Pelagia-Heroes\Runtime\electron.exe |
| custom | Select from the local list | A dedicated Windows .exe that opens its own visible window and accepts normal Close |

For an existing Fish installation use `node tools\install-room2.mjs "C:\CTG\Pelagia-Room2"`. For Heroes use `node tools\install-heroes.mjs "C:\CTG\Pelagia-Heroes"`. For initial installs follow the matching application guide in the repository. Use the installed Audio player with its own settings. Disable any competing Pelagia auto-launch options if the PC should start in Molly mode. The helper does not impose a mode at boot.

The Terrain row is reserved for a custom app. Keep it excluded until you confirm its PM2 process and a compatible dedicated executable. A shared browser, HTML file or launcher that exits after opening a different process cannot be controlled by matching its executable. The helper never closes all browser or Electron processes. It launches the configured program directly, so a separate launcher's crash-restart loop does not apply.

## Delta commissioning

Use the IP of the **DeltaServer leader** controlling the show, which can be different from the machine running DeltaGUI. Use the existing show with both sets of NDI sources on one timeline. Check that the selected cue positions are valid on the loaded show, that the correct sources are live, and that external timecode or automation will not immediately move the playhead back.

1. In DeltaGUI check Preferences → Communications and the primary interface. Enable TCP External Control on the isolated control LAN if needed. Use the configured port, normally 23. A change of interface or port may require a planned DeltaServer restart. For sites running Delta Web Service, select Web Service instead and use its HTTP port, normally 80. Web Service needs an integer frame rate. Restrict access to trusted equipment.
2. On VisVis enter the leader IPv4, protocol, port and timeline number. Keep **Include in both modes** off and save. Use **Read playhead**. Compare its transport state and time against DeltaGUI. A missing or unrecognized reply blocks switching. For TCP, check DeltaServer’s external control traffic log for the returned SHORTSTATUS format. You can try the other configured protocol explicitly. The controller never falls back automatically.
3. Set the show's frame rate and the two different timecodes in HH:MM:SS:FF. The final field counts frames from zero. For a first test, clear **Play after seek**, enable Delta, save, and use **Check connections**. If you only want to test Delta, exclude all stations and turn off Live selection first.
4. With the gallery clear, test both buttons and compare each stopped frame and projected NDI input to the intended cue. Enable **Play after seek** if the show should run from there. Verify playback, audio routing and app content before admitting visitors. Restore the intended Include settings.

## Normal switching and recovery

- **Check connections** reads the selected equipment without switching. All checks must succeed. The panel reports the last observation with its time. Refresh status after a reboot or a manual change.
- **Pelagia mode** optionally selects the live projection, stops each chosen PM2 process, launches the local Pelagia app and checks for a visible window. **Molly mode** closes the specific Pelagia app, waits for exit, then starts and checks the paired PM2 process. Matching both PM2 ID and name guards against reassigned IDs. These checks cannot measure whether audio is audible or NDI is showing the correct content.
- Only after station success does VisVis stop Delta, verify stopped, seek, verify the exact position and optionally play. Repeating a group switch will cue Delta again. A failed check sends no mode changes. If any station fails during a switch, other stations may already have switched. Delta stays on its previous transport until all stations confirm. A failed Pelagia launch attempts to restore a previously working PM2 app if Pelagia is confirmed closed.
- If Delta fails after Stop, it can remain stopped. Check DeltaGUI and the individual PC statuses before retrying. Use per-PC buttons for recovery or correct the fault and repeat the group switch. If necessary, exit Fish or Heroes with Ctrl+Alt+Shift+Q and use the usual local PM2 commands. Verify the ID with `pm2 list` first. Do not use two controllers at the same time.

## Individual updates

Move Wi-Fi to the target computer while keeping wired Ethernet connected. **Git pull** updates only its clean HTTPS main checkout. **Pull + install** does both operations for an existing Fish, Heroes or Audio installation while that PC is in Molly mode and Pelagia is closed. Fish needs disk space for a staged copy of the installation. Wait for the result before unplugging Wi-Fi. Custom stations use Git pull only. VisVis uses Git pull only while running. Apply the pulled files between shows with the local gallery installer and restart as above. The displayed Git hash refers to the checkout.

## Local files and removal

The panel binds to the VisVis loopback server. Pairing settings stay in `%LOCALAPPDATA%\VisVisControl\settings.json`. Each station keeps its own private key, local app selection and bounded log under `%LOCALAPPDATA%\VisVisStation`. Keep both directories private. Station requests use a unique TLS pre-shared key and a source IP check. Only the built-in actions are available. Delta uses its own control protocol on the trusted LAN.

To change PM2 selection, replace a key, or refresh the installed helper after a helper update, run setup again, enter the new key on VisVis and sign out and back in on the station. For an address change, update the firewall rule too. To remove the helper, remove VisVis Station from `shell:startup`, sign out of that account, remove the CTG-VisVis-Control firewall rule and remove the station row on VisVis. Delete the old local configuration only when no longer needed.

[7thSense External Control commands](https://portal.7thsense.one/user-guides/resources/ExternalControlHelp.html) · [Delta ports](https://portal.7thsense.one/user-guides/MC255-managing-servers/ports_ports-used.html) · [Delta Web Service API](https://portal.7thsense.one/user-guides/pdf-library/Delta%20web%20interface%20apps/M136-4%20DWS%20API%20Specification.pdf)

Run `node --test gallery-control/*.test.cjs` with Node.js 22 or later from the checkout. Tests use local stand-ins for hardware. Commission the actual installation between shows.
