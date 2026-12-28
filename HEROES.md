# Pelagia Heroes kiosk

This station uses one Windows PC with an ELO touchscreen and an extended projector. The projector stays black behind the animal, including during its rightward exit. It runs independently of Room 3 without pairing.

## Browser preview

Open [Heroes](https://scienceworlddave.github.io/ctg-games-lab/heroes/) to try the kiosk on one screen. For a second display, choose **Projector** on the opening screen, move the new window to the second display and double-click to enter fullscreen. Keep both windows in the same browser on the same computer.

Choose a manta or turtle to paint from above. The shark is painted from the side and repeats the design on its other flank. The brush diameter defaults to 15% of the animal’s longest dimension. **Brush hardness** controls how gradually the colour fades at the edge. The outer radius stays fixed. **Fill** colours the whole animal. **Erase** uses the same diameter to reveal the natural markings. **Clear paint** removes all colour in one tap. Undo and redo keep the last ten edits.

**Reset** returns the three sliders to their starting positions and keeps the paint. **Release** plays the swim and returns to the animal choices. An unfinished design clears after three minutes of inactivity.

## Adjust the brush size

Open `kiosk-config.json` beside `Start Heroes.cmd`. Change `brushSizePercent` to a number from 1 to 100, save the file, then restart the kiosk. For example, `15` sets the diameter to 15% of the animal’s longest dimension. Updates keep this local setting. Missing or invalid settings fall back to 15%.

The [repository configuration](kiosk-config.json) sets the size for both web previews and new installations.

## Install on Windows

Use a local checkout of the main branch and an account that can write to the destination. The launcher can use a copy of the Electron runtime already on a Room 2 PC. The runtime itself stays out of Git.

1. From the checkout, run **heroes\\windows\\Install Heroes.cmd**. The defaults copy Electron from `C:\CTG\Pelagia-Room2\Runtime` to a new `C:\CTG\Pelagia-Heroes` installation. The installer leaves the original game and pairing untouched.
2. On a separate PC, supply a folder containing the complete extracted Windows x64 Electron distribution used for Room 2, including `electron.exe`, its DLLs and locales. From Command Prompt in the checkout, use the command below with your two paths. Choose a fresh destination outside the checkout.
3. In Windows display settings choose **Extend these displays** and make the touchscreen primary. Use the projector as the only secondary display at 1920 × 1080. Map the ELO touch input to the primary display in Tablet PC Settings.

```bat
heroes\windows\Install Heroes.cmd "C:\CTG\Pelagia-Heroes" "D:\Electron\Runtime"
```

The script runs the installer using Electron's bundled Node runtime. With Node.js 22 or newer installed, the equivalent command is `node tools/install-heroes.mjs "C:\CTG\Pelagia-Heroes" "D:\Electron\Runtime"`.

## Run and check

- In the installation folder, open **Start Heroes.cmd**. The editor appears on the touchscreen. Both windows load assets from one temporary address on the local PC. Close other fullscreen exhibits on this PC first.
- Choose each animal in turn, change its shape, draw an identifiable mark and release it. Confirm that its design appears on the projector and swims fully off the right edge before the next visit.
- With a single display, the launcher uses preview mode automatically. **Preview on one screen.cmd** also forces that mode with two displays attached. Finish a design before adding or removing a screen, as switching modes resets the station.
- Press **Ctrl+Alt+Shift+Q** to exit. To update, close Heroes, pull the latest main branch and run **Install Heroes.cmd** again from the checkout. For a custom installation, supply the same destination as the first argument. An existing Heroes installation reuses its own runtime.
