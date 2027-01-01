# CTG Games Lab
## Shared development and updates

[Games Lab](https://scienceworlddave.github.io/ctg-games-lab/) · [Room 2 kiosk](https://scienceworlddave.github.io/ctg-games-lab/room2/) · [Hero kiosk](https://scienceworlddave.github.io/ctg-games-lab/heroes/)

Use this repository from either account. A push to main publishes the static preview through GitHub Actions. The previous ChatGPT Sites and Pull Games.cmd catalog are independent legacy copies. Do not use them for Git-based updates.

Run node tools/build-preview.mjs and serve _site over HTTP to test the lab and kiosks. The preview stages room2/ with shared dist/ modules and a browser-only bridge. Release animates locally and resets. No room connection or Electron required. Keep pairing files and runtimes outside Git.

Clone once on each computer into a separate source folder, e.g. from C:\CTG run
`git clone https://github.com/ScienceWorldDave/ctg-games-lab.git ctg-games-lab`.

* [VisVis gallery control](gallery-control/README.md) — switch between Molly and Pelagia, cue Delta and update one computer at a time on the gallery LAN.
* Pelagia Heroes — see [HEROES.md](HEROES.md) for touchscreen setup and pairing with Room 3. The browser preview is at `/heroes/`.
* Room 2 — exit the kiosk first. In the checkout run **Update Room 2.cmd**. It pulls main and uses the installed Electron runtime to refresh C:\CTG\Pelagia-Room2. Pass another installation path as the first argument if needed. Start Room 2.cmd from the installation. Preserve the runtime and station.json. See ROOM2.md for first-time setup.
* Pelagia Audio — close the player and run **Update Pelagia Audio.cmd** from the checkout. It pulls main and installs the prebuilt Windows player and recordings in C:\CTG\Pelagia-Audio. See [audio setup and score editing](pelagia-audio/README.md).
* VisVis — stop playback, run `git pull --ff-only origin main` on main and run `node tools/install-gallery.mjs` for the default `C:\CTG\CTG-Local` installation. If your installation is elsewhere, pass its existing folder as the last argument. The installer preserves calibrated projects. Check the [Web Render TOP buffers and frame recovery](CTG-OPERATIONS.md#performance) on new and existing installations. The installer refuses an unmarked nonempty destination. For a ZIP installation without .ctg-github-install, install to a fresh sibling folder and transfer local calibration, ctg-network.json, school-receiver.json and any hero-receiver.json before starting. Preserve any optional Control patches separately. Restart and reload the Web Render TOP.
* Compare `git rev-parse --short HEAD` on both PCs when updating the protocol. No push restarts exhibit hardware.


Serve dist over HTTP. The static lab uses WebGL 2 and the supplied metric gallery mesh. No build or remote asset services are required.

The simulator and projection run silently. The installed gallery can receive Augmenta directly and send [OSC event pulses](CTG-OPERATIONS.md#tracking-and-sound) to the [Pelagia Audio PC](pelagia-audio/README.md). Only the live projection sends game events.

## Controls

Drag the 3D view to orbit or look around inside the room. Scroll to zoom. The inside camera is at the gallery centre, 1.54 m above the floor. The floor map follows the camera heading. Move on the map with the mouse or arrow keys. In Drag players mode move a numbered person, use brackets to select, and press Space on the floor view to jump or Enter to fire. Simulator supports 1–20 walking players. Jump and Fire are manual controls. Present hides controls. Escape returns.

## Pelagia

Choose Pelagia in the lab. Open [two simulated visitors](http://127.0.0.1:8080/#game=pelagia&mode=simulate&count=2) on the installed server to watch the approach from above. Inside room looks through the calibrated screens at the common eye. Gallery and World show the same visitors. Hide people removes preview avatars from both. No avatars, controls or labels enter the projection.

* Nine background schools cruise high on the walls. Their short descents are staggered by seven seconds. The five interactive schools keep their floor visits.
* Each wall has a crab on a rock shelf. Leave the area clear for 6–13 seconds to watch one emerge. It stays on the ledge until startled. Approach within 1.65 m at up to 1.05 m/s and pause for two seconds for a wave. A faster approach or a jump or duck within 2.5 m sends it scurrying back. Drag players mode lets you try one wall at a time.
* For the whale shark, choose Inside room and restart Pelagia. The first broadside crosses the front wall about 14 seconds in. The 12.8 m shark returns every 158 seconds, changing its route around the gallery. Its skin chart and procedural markings are in `dist/pelagia-whale.js`.
* The green sea turtle circles the four walls in 63 seconds. Watch the front wall from 28 to 36 seconds for a bank at about three-quarters of life size, then follow it left as the larger manta passes overhead around 43 seconds. Edit the swim path in `dist/pelagia-turtle-route.js` and its mesh, stroke and materials in `dist/pelagia-turtle.js`.
* Stand over the pearl in the fluted shell for the best perspective. The rim brightens on arrival. The pearl sits directly below the shared eye at a height of 1.54 m.
* Stay still or walk at up to 1.05 m/s. Individual fish leave passing schools, inspect the visitor, follow for a while and rejoin. Amber fish turn turquoise near two or more people resting within 2.35 m. A pair attracts a manta, and solo visitors can summon one after three seconds of stillness.
* Running above 1.65 m/s scatters nearby fish. They avoid that visitor until five uninterrupted seconds at or below 1.05 m/s. Jumps and ducks scatter fish on the floor and nearby walls, including the high schools. Use Jump or Duck in the simulator, or Space and D with the floor plan focused. Other visitors can still attract fish away from the disturbance.
* The first two simulated visitors approach slowly, wait for a manta pass, dash away and slow down for the fish to return. Use Drag players to test other movements.

For projection, use the [gallery instructions](CTG-OPERATIONS.md#pelagia-gallery-check). Pelagia shares the lab's room mesh, projection math, tracking, operator snapshots and OSC output. The gallery advances the simulation once per frame. The operator receives the crab poses and both layers of fish from the projection. The whale shark and turtle follow the shared simulation clock. The scene uses its own indexed reef meshes, deforming mantas, instanced fish, local material maps, a directional depth map and an animated caustic texture. Each off-axis view gets a depth buffer, underwater light scattering, ambient occlusion, bloom and tone mapping. The WebGL 2 renderer uses floating-point colour targets when available. Three local WebP maps provide generated material textures. In browsers without WebGL 2, the simulator labels its reduced-detail CPU preview. It projects the animated animals and visitors against a baked image of the five reef surfaces. The projection output requires WebGL 2. No external downloads are needed at runtime.

Run `node tools/pelagia-test.mjs` to check visitor response, the dive trajectory, deterministic Live reconstruction with 20 people, audio automation and mesh integrity. Run `node tools/pelagia-textures-test.mjs` for delayed map loads when changing games, `node tools/pelagia-turtle-test.mjs` for the flipper stroke and `node tools/pelagia-turtle-route-test.mjs` for room, apparent size and manta clearance. Run `node tools/pelagia-crab-test.mjs` and `node tools/pelagia-startle-test.mjs` to check visits, gestures and local retreats.

## Bioluminescent Forest

[Enter the empty forest](https://ctg-games-lab.science-worl-6076.chatgpt.site/#game=forest&mode=visit&view=inside&present=1) or [see the five surfaces](https://ctg-games-lab.science-worl-6076.chatgpt.site/#game=forest&mode=visit&view=gallery&people=1). The browser starts in Tap mode. Tap the ground or floor map to stand there for six seconds. Tap a cedar to stand on its root. Try a second tree while the first visitor is still there. Drag to look around. Choose Simulator for automatic walkers. Show people adds figures to the preview only.

* The empty grove stays in natural woodland shade. Water flows, the buck fords the creek and owls circle just beyond the walls. Only visitor activity lights the forest. After the last person leaves, the glow fades over the tree discharge time, five seconds by default.
* A footstep sends light along the ground toward a cedar. The light stays low across the floor seam. Moths rise from roots beyond the walls. Stand still to invite a closer owl pass. The animals stay outside the room throughout their animation.
* Stay on a root for 4.5 seconds to wake its tree. Each of the eight trees shares its charge across visitors. Wake two together to send arcs of light through the grove.
* Adjust trail lifetime, spore density, tree discharge time, entry waves and jump waves in Parameters. Jump waves start enabled in a fresh browser simulation and remain opt-in for the gallery. The projection accepts live tracking. Tap mode runs only in the simulator.

The low foreground follows the measured gallery footprint, including the angled back wall. The 3D understory gains height gradually past the screens. Maple and alder leaves, cedar needles, sticks and sorrel lie over moss and gravel. The luminous effects are fantasy inspired by the Pacific Northwest.

Run `node tools/forest-test.mjs` for geometry, floor height, root continuity, empty-room lighting, paired activation and a 20-visitor simulation. Run `node tools/forest-routes-test.mjs` for wing, antler, hoof and doorway clearance across both model detail levels.

## Moth Debugger

Select an era or clear all 24 insects to advance. The six eras repeat with faster movement. Aim by moving, then click to fire. Adjust Aim smoothing and Aim movement to damp direction changes and ignore small movements. Sparks increase with movement and charge. Nearby components spark and send current out along their connected traces. Jump to shoot a laser and release a short-range pulse. Travel up to four metres first to increase its radius from 1.25 to 1.9 m. Step on the ice pad to freeze movement, shoot the gold fitting to arc to nearby insects, or shoot the lime chevrons for eight seconds of group rapid fire. Step on a pink can to release a six-second insect mist. Direct shots leave goo and cannot propagate to other insects. The settings link includes the current era. The next set of wall and floor maps preloads for the radial wipe.

## Rendering

The forest uses a single 3D scene for the four walls and floor. `forest-habitat.js` builds the terrain and cedar roots in gallery metres. `forest.js` integrates foot contact, charge and decay. `forest-motion.js` drives the animals, flight paths and light. `forest-render.js` renders through the five calibrated off-axis views from a common eye 1.54 m above the floor. The GPU shares depth and bloom buffers across views. Inside room and World view provide direct views of the same geometry. Browsers without WebGL 2 use a reduced-detail software renderer that caches the habitat between camera movements. The gallery projection requires WebGL 2.

For Moth Debugger, `render.js` renders the gallery and avatars. `laser.frag` shades the era textures, animated insects and surface effects. The public simulator runs locally in the browser without live tracking or projector output.

The wall coordinate starts at the door and traverses panels 3, 0, 1, 2 in order. The two reels straddle the corner at 26.18 m. The floor material, current path data and component positions are generated together by tools/backplanes.py. Run node tools/test.mjs for simulation checks.

## Environment editor · spatial foundation

Open `/?editor`. The public editor uses the reference output sizes from the gallery tests. After a manual pull the gallery's local editor reads its own layout.json and can display read-only tracking from the local sender. The public site never opens a tracking socket. Copy setup carries the numeric scene settings in a link. Use the same query on the local simulator for a gallery check.

* **Projected room** displays the five rendered textures on the actual screens. Drag to orbit. Near walls are hidden. The sphere should look distorted from outside.
* **Eye view** puts the observer at the shared projection origin. The checkerboard and equator should meet across each selected seam. The blank area above the walls is outside the projection.
* **World** displays the source meshes with the physical rig superimposed. Guides toggle the wireframe and eye rays. The grid and ID patterns are applied to the outputs only.
* Drag on the plan or enter X, Y, Z in metres. Y is up. Initial eye height is 1.54 m above the centre of the four floor vertices. The 30 cm edge margin applies only to editing the viewpoint.
* Select an output to inspect its raw raster. Texture scale changes render cost while keeping the final crop rectangles fixed. The CPU time includes command submission and guide drawing. GPU timings are sampled asynchronously on supported devices. The reduced CPU preview approximates lighting and uses analytical intersections in place of mesh draws.
* On the gallery PC, keep Web Render pointed at `gallery.html` and open the Environment Editor from the Live operator view to project its scene and calibration settings. Use Games to return to playback. Open gallery output still builds a standalone `gallery.html?environment=1` URL for calibration. Environment rendering defaults to 50% texture scale while retaining the full atlas. The grid and ID modes also show tracked positions on the floor.

The installed panels are ordered 3, 0, 1, 2, 4 for Walls 1–4 and the floor. The floor mask is the quadrilateral obtained by extending Wall 4 to Wall 1. The UV and atlas bounds remain 9.938725 × 10.287333 m to retain registration. The first 2.452 m of Wall 1 are scenic only. The open span from Wall 4 to the intersection ends a shot.

spatial.js constructs off-axis view-projection matrices from the physical screen axes. The floor camera covers its calibrated bounding rectangle and is masked during composition. stage.js provides indexed test geometry and a linear-light GGX material. environment.js shares mesh buffers, a depth buffer and a colour atlas across the five passes. Orbit, inspection and guide changes reuse cached textures. Run `node tools/spatial-test.mjs` alongside the simulation and audio tests.

## Phase 2

World grid uses gallery axes. Cyan marks integer X planes, amber marks integer Z planes, and white marks metre heights. On Wall 2 the Z plane is coincident and omitted. Each angled wall shows both families wherever they cross. Physical alignment is independent of the sweet spot.

Scene supports nested transforms, indexed primitives, static glTF 2.0 / GLB triangle meshes, base colour factors, material overrides, key angle, exposure, undo and redo. Select a .gltf together with its .bin files. Each imported scene becomes a single centred mesh fitted to 2 m. Use scale 1 for source dimensions. Drop files onto the editor or use Import 3D. The selection limit is 180 MB. Each model can contain up to one million vertices and one million triangles. Animated and rigged models import as undeformed geometry without playback or texture maps. Disable Draco and Meshopt compression. In World, drag the orange centre to move a root on X/Z, arcs to rotate, squares for axis scale or All for uniform scale. Projection → Show sweet spot on floor toggles a 38 cm ring and crosshair under the eye position. Parenting interprets the current transform in parent space. Ground puts the bottom of a visible root subtree at Y zero.

Save file exports a self-contained CTG-scene.json. Open file restores it. Copy rig link includes projection settings only. The Live operator view stores its current editor scene in the operator browser and sends it to the local atlas. For standalone playback, place CTG-scene.json alongside gallery.html on the local machine and use `gallery.html?environment=1&scene=file`. Scene data stays outside the release catalogue. Run `node tools/scene-test.mjs` for grid, model and projection checks.

See the [production and VisVis installation notes](CTG-OPERATIONS.md) for the atlas controls, TouchDesigner source files and Windows release workflow.
