# Pelagia Heroes kiosk

This station uses one Windows PC with an ELO touchscreen and an extended projector. The projector stays black behind the animal, including during the lower-right exit. Pair with VisVis to release painted animals into Room 3. Unpaired and one-screen installations play the exit locally.

## Browser preview

Open [Heroes](https://scienceworlddave.github.io/ctg-games-lab/heroes/) to try the kiosk on one screen. For a second display, choose **Projector** on the opening screen, move the new window to the second display and double-click to enter fullscreen. Keep both windows in the same browser on the same computer.

To see the handoff in a browser, keep [Pelagia](https://scienceworlddave.github.io/ctg-games-lab/#game=pelagia) running in another visible window of the same browser profile. Release in Heroes and watch the right edge of Wall 2. The two pages exchange preview designs in memory. They have no connection to the gallery.

## Shape and paint

The sliders show dimensions in metres on the straight, resting mesh. The turtle flipper measurement follows the shoulder-to-tip joint chain. Manta wing depth is the front-to-back chord at 48% of the distance to the wingtip. Tail length starts where the free tail leaves the disc.

Paint the ray from above. The turtle UV map has the head above the shell and the four flippers in swimming position. Each flipper includes its joint. The separate belly on the right includes the rim around its edge.

The shark body opens out from the side so the top edge of the shape reaches the spine and the bottom edge reaches the middle of the belly. Its design repeats on the other flank. Paint the forked tail on the left, the two dorsal fins above the body and the remaining fins below. The small pelvic and large pectoral fins have separate left and right shapes. Each fin uses the same paint on both faces. Paint can reach right up to the five dark gill slits.

Drag the swimming preview in any direction with a finger or mouse to inspect your work. From the initial view, drag up to see the underside. The projector follows your rotation while the painting surface stays put. You can also focus the preview and use the arrow keys to rotate or Home to restore the view. **Reset** restores both shape and view while keeping the paint. When released, the animal turns back into its swim.

Tap a colour for solid paint or a texture for its own colours. **Brush** and **Erase** work wherever any part of the circle touches the animal. With **Fill**, tap inside the animal to cover it. Turtle eyes and mouth and shark eyes, mouth and gill slits stay visible. Three idle minutes clear an unfinished design.

Choose **Turtle**, **Shark** or **Manta** to borrow another animal's skin. On the matching animal, brushing with its own skin restores the original markings in place. Filling with it restores the whole skin. **Erase** always reveals the original skin. The other textures are Circuit, Flannel, Fur, Tiger, Bark, Melon, Leaves and Flowers.

## Pair Heroes with Room 3

1. While playback is stopped, update VisVis from Git using [the gallery install steps](README.md#shared-development-and-updates). Update Heroes from the same revision using the installer below. The shark and turtle UV maps require matching versions. Existing pairs can skip steps 2 and 3.
2. On VisVis, run **Pair Heroes.cmd** from the installed gallery folder. Enter the wired VisVis and Heroes IPv4 addresses. The installer uses separate files and TCP port 8788 so the fish kiosk pairing stays intact.
3. Run **Allow Heroes.cmd** as administrator on VisVis. Copy only `hero-station.json` to the Heroes PC beside **Start Heroes.cmd**. Keep `hero-receiver.json` on VisVis. Both contain a private pairing key and must stay outside the checkout.
4. Restart the gallery server and reload the Web Render TOP with Pelagia running. Start Heroes with the projector connected. When paired, the kiosk waits for the projection to stage the paint and confirm the start time. If the room is busy or offline the visitor can retry without losing the design.

Each species has one visitor slot. The previous animal swims away during the kiosk exit. The newcomer swims in at the same edge as the fish schools, adjusts speed for nearby animals and joins the turtle circuit, outer manta route or whale shark passes. The interactive manta retains its own visitor path. Whale sharks leave view between passes. Designs live in memory until replaced or the gallery server stops.

For a commissioning check, paint different colours on the shell and belly, release twice in succession, then test a maximum-size ray and shark. Check the doorway seam, tail clearance, and frame times on all five surfaces. The local VisVis status URL is `http://127.0.0.1:8080/heroes/status` on the default port.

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
- Choose each animal in turn, change its shape, draw an identifiable mark and release it. Confirm that its design appears on the projector and swims fully off the lower right edge before the next visit.
- With a single display, the launcher uses preview mode automatically. **Preview on one screen.cmd** also forces that mode with two displays attached. Finish a design before adding or removing a screen, as switching modes resets the station.
- Press **Ctrl+Alt+Shift+Q** to exit. To update, close Heroes, pull the latest main branch and run **Install Heroes.cmd** again from the checkout. For a custom installation, supply the same destination as the first argument. An existing Heroes installation reuses its own runtime.
