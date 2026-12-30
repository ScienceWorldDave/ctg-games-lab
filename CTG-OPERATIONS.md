# CTG Games Lab production notes

## One atlas for the gallery

The Windows gallery runs the local Node server on port 8080. Set `/project1/webrender1` to `http://127.0.0.1:8080/gallery.html` at 7420 × 2400 and open `http://127.0.0.1:8080/operator.html` in the operator browser. The same atlas and crop rectangles serve Bioluminescent Forest, Moth Debugger, Pelagia and the Environment Editor. Switch games in Live mode. Open the Environment Editor from Live to send its scene and calibration settings to the atlas, and use Games to return to gameplay. The operator browser stores the editor scene locally.

Adding `environment=1` directly still opens the standalone Environment output. The Environment renderer now defaults to 50% for its offscreen color and depth buffers. The final 7420 × 2400 output and crop coordinates stay at full size. Rendering waits on the previous GPU submission before drawing another frame.

In Pelagia Live, **Native projection resolution** renders the five surfaces at 3100 × 1200, 2924 × 1200, 1920 × 1200, 1920 × 1200 and 2400 × 1920. The status line reports completed atlas frames per second. Physical projector alignment and VisVis performance remain to be verified on site.

## Cloud development and Windows production

GitHub main is the development copy. The following Site catalog instructions apply only to legacy installs. Publish each production release with the regenerated `dist/release.json`. The catalog records hashes for the shared web assets and includes the gallery runtime scripts from `gallery/`.

On a production PC, run `Pull Games.cmd` between shows. It downloads and verifies the release, backs up replaced files, and stops on conflicting local edits. Use `Stop.cmd` then `Start.cmd` after a pull, and refresh both the operator view and the Web Render TOP. Node.js runs the updater and local server. TouchDesigner runs the show. Use the GitHub workflow in README.md for new deployments.

Older installations using the hosted catalog stop if a file disappears. For the first update after the retired game was removed, copy the updated `gallery/pull-games.mjs` from this checkout to `tools/pull-games.mjs` in that installation before running `Pull Games.cmd`. This applies only to installations with `.games-release.json`. The Git installer handles the change directly. Both methods back up unmodified retired assets in `Game backups`.

## VisVis installation inputs

VisVis is the planned Windows production target with an RTX 4090 and 64 GB RAM. Keep these files in the Site source repository for packaging.

- `touchdesigner/WebGL Games.toe` is the canonical saved project from the test machine. It was saved in TouchDesigner 2025.33230.
- `touchdesigner/ScienceWorld_CTG_Walls.tox` is the external wall component referenced by the saved project. The current project resolves it to the original operator's Desktop. During packaging, place it next to the `.toe` and point `/project1/ScienceWorld_CTG_Walls`'s External `.tox` parameter at `project.folder + '/ScienceWorld_CTG_Walls.tox'`.
- `touchdesigner/layout.json` is the 7420 × 2400 atlas crop preset. Copy it to the fresh installation's `dist/layout.json`. Preserve the installed layout and projector mapping during routine game updates.
- `gallery/send_tracking.py` and `gallery/build_outputs.py` are the production helper sources. The release catalog already ships them. The crop helper expects the current installation at `C:\CTG\CTG-Local`.
- The fresh package needs a matching release catalog, web assets, gallery runtime and Windows launchers. Check the TouchDesigner license, tracking feed, GPU assignment and projector routing on VisVis during commissioning.

Store the project and layout outside `dist/` so they travel with Site source and can be packaged for a clean install. Routine `Pull Games.cmd` updates leave the saved TouchDesigner project and the installation's layout in place.

## Install from GitHub on Windows

Install Git for Windows, Node.js 22 or later, and TouchDesigner for projection.
In PowerShell, from the parent folder where you want your source checkout, run:

```powershell
git clone https://github.com/ScienceWorldDave/ctg-games-lab.git
cd ctg-games-lab
node tools/install-gallery.mjs
```

The installer defaults to `C:\CTG\CTG-Local`. To use another empty folder, pass
its full path as the final argument. If you run `build_outputs.py` at a different
location, update its layout path to match the installation.

Run `Start.cmd` in the installation folder and open
[the operator view](http://127.0.0.1:8080/operator.html). Open the installed
`touchdesigner/WebGL Games.toe`, point the external wall component at the
adjacent `.tox` as described above, and check tracking and projector routing.
Configure [frame recovery](#performance) before the first show. The gallery URL is `http://127.0.0.1:8080/gallery.html`.

## Update a GitHub installation

Between shows, run `Stop.cmd` in the installation folder. In a PowerShell window
opened in the checkout on branch `main`, run:

```powershell
git status --short
git pull --ff-only
if ($LASTEXITCODE -eq 0) { node tools/install-gallery.mjs }
```

Use the same destination argument if you installed to a custom location. Run
`Start.cmd` again and refresh the operator view and the Web Render TOP. The
installer only copies the layout preset, TouchDesigner project and wall
component when those files are missing, so existing calibration stays in place.

In GitHub Desktop, choose `main`, then use **Fetch origin** and **Pull origin**
to replace the Git pull step. Run the installer afterward.

This procedure follows commits on GitHub's `main` branch. ChatGPT Sites
publishes from its own repository. A Sites change must reach GitHub before a
GitHub installation can pull it. Existing installations that use
`Pull Games.cmd` follow the hosted Sites release catalog.


## Pelagia gallery check

For the current GitHub release, stop playback between shows and run these commands in the source checkout. The installer uses the existing Git installation at `C:\CTG\CTG-Local` by default. If you originally supplied a custom destination, pass the same path to the installer.

```powershell
git fetch origin
if ($LASTEXITCODE -eq 0) { git switch main }
if ($LASTEXITCODE -eq 0) { git pull --ff-only origin main }
if ($LASTEXITCODE -eq 0) { node tools/install-gallery.mjs }
```

1. Run `Start.cmd` in the installation folder. Refresh the operator browser and Web Render TOP. Keep the Web Render TOP at `http://127.0.0.1:8080/gallery.html`, 7420 × 2400. Leave the installation layout, crop TOPs and wall component in place.
2. Open [Live](http://127.0.0.1:8080/operator.html), select **Pelagia** and configure tracking and OSC below. The atlas starts at native resolution. Live reports the rate of atlas GPU fence completions observed by the browser. Turning off **Native projection resolution** halves each internal dimension while preserving the atlas and all crops.
3. Stand over the pearl at the common 1.54 m eye height. Check that the shell brightens underfoot. A slow walk attracts individual fish. Run, then slow down for five seconds before they return. Look for continuous silhouettes, lighting and shadows between the walls and the floor. In Live, drag on the floor plan to add one temporary visitor alongside real tracks. With two nearby stationary people the schools turn turquoise, then a manta banks down from a wall and passes beneath their shared position. The floor outside the playable quadrilateral stays black.
4. To check projection without a tracker, temporarily use `http://127.0.0.1:8080/gallery.html?game=pelagia&demo=2` in the same TOP. This drives the full atlas from two simulated visitors and bypasses Live. Restore the normal URL to return to operator control. The simulator tab alone never projects its simulated visitors.
5. In World view, toggle **Guides** and check the labelled gallery, projection eye and dashed sight lines. The overlay stays local to the operator. At the default simulator speed the first visitor startles the flounder after about 15 seconds. For manual testing, face Wall 2 from the pearl and walk 2.43 m left and 1.18 m forward. The trigger radius is 0.85 m. Watch the fish cross to the chest on Wall 2. After it returns to the sand, move more than 1.28 m away before the next approach.
6. Compare visitors in Gallery and World with **Hide people** off. After a crab emerges, approach its ledge slowly and stop within 1.65 m for two seconds. Look for a raised claw, then jump or duck to startle the crab and nearby swimmers. Check the high wall schools too. For automatic detection the tracker must report visitor height. Verify that standing up again does not trigger a second reaction. Live also offers **Jump** and **Duck** for the temporary visitor.

## Tracking and sound

Use the **Live** tab of the [local operator](http://127.0.0.1:8080/operator.html).
The two network panels work even with the projection closed. Apply each panel
separately. The server saves both in `ctg-network.json` next to `server.mjs` on
VisVis. Updates preserve this file. Start with the existing TouchDesigner bridge
and OSC output disabled until the endpoints are configured.

### Check floor alignment in Live

Open **Tracking debug** below Floor view and turn on **Show floor markers**.
The game can be paused while tracking remains live. Each track has a yellow
48 cm ring and a cross at its corrected centre on the floor. Match the number
to the X and Z readout. The ring is clipped at the floor boundary. Near the
walls, game movement keeps its 13 cm inset. **OUT** reports a position outside
the tracked floor, including the exit. **M** is a test mouse in floor coordinates
and bypasses the tracking correction.

1. Face wall 2. The origin is its junction with wall 1. Positive X goes right
   along wall 2 and positive Z goes toward the exit. Start at the centre and
   check several known points along opposite edges.
2. If both ends miss by the same amount, use **Shift X** or **Shift Z** in cm.
   If opposite ends miss in opposite directions, adjust **Width X** or **Depth Z**.
   Use **Rotation** for a tilted axis. Positive angles turn clockwise on the plan.
   Scale and rotation use the common projection centre, then the shifts apply.
3. **Input ranges · UV** sets each normalized endpoint in metres before those
   adjustments. Only normalized sources use these endpoints. Reverse a pair
   to flip an axis. Metric-only bridge rows still use all five trims. **Reset
   trims** preserves the UV ranges. **Reset ranges to floor** preserves trims.
4. Look for **Saved locally** and check the floor again. Turn off the markers
   before resuming. Trims persist on VisVis across games and restarts. Markers
   switch off on game reload or when the last Live viewer disconnects.

The public simulator previews corrections on synthetic markers only. The dots
remain the simulated walkers. Its sliders never read or change VisVis settings.
The two SVG links in Tracking debug show the same surveyed wall orientation.
Regenerate the standalone maps with `node tools/experience-maps.mjs <output-folder>`.

### TUIO in

1. On Augmenta, send TUIO over UDP to the IPv4 address of VisVis. Use an unused port such as 3333. If TouchDesigner already owns that port, disable its TUIO In DAT or use a second destination port. Allow inbound UDP on the gallery network. Leave the Web Render TOP and projection mapping running.
2. Expand **TUIO in**, choose **Augmenta · TUIO**, and enter the same port. Local IP is the VisVis network interface or `0.0.0.0` for all interfaces. Sender IP is an optional filter for the Augmenta machine. Choose **Auto · TUIO** and **Apply input**.
3. Check the detected profile, update rate, last packet age and count. The UDP diagnostics count raw datagrams before sender filtering and OSC decoding. Zero UDP packets indicates a delivery, bind or firewall issue. Filtered packets indicate a sender mismatch. Invalid packets show the decoder error. Packets with no frame show OSC addresses and argument tags to help select the correct profile. Switching away from direct TUIO releases the UDP socket. Walk to known corners and check the Live floor view. Floor mapping defaults to the full bounding rectangle. If the old TouchDesigner chain used custom `math_x` and `math_y` output ranges, copy their endpoints in metres. Reverse endpoints to flip an axis. The game still excludes the exit and limits play to 20 visitors. The TUIO count is before that mask.
4. Check a stationary visitor's displayed height. The estimate is twice the centroid height. Default scale is 4 metres per unit of w. Jump speed starts at 0.65 m/s and uses the existing spike filter and cooldown. If no w appears, select a height-bearing output in Augmenta. The jump pulse uses Pelagia's existing accepted jump interaction, including its cooldown. This release adds no new shockwave visuals.
5. To revert, choose **TouchDesigner bridge** and apply. Enable the previous TUIO In DAT and sender again. **Mouse only** disables external tracking. Drag in Live and use Space to test interactions.

The local server forwards accepted frames immediately to the projection. No
TouchDesigner frame callback is required for direct tracking. The browser uses
short-lived session IDs for motion, with no visitor accounts or history on disk.
Lost input clears players after 500 ms. Source changes clear motion history.

Auto reads OSC messages or bundles with TUIO 3D, 2.5D and 2D cursor or blob
profiles. It uses set, alive and frame sequence messages. For example,
`/tuio/25Dcur` carries `set ID u v w …`. A 2D profile lacks height, so it
cannot drive jumps. If the five columns are the output of a TouchDesigner DAT,
start with Auto. Select **OSC · 5 fields** only for a dedicated stream of OSC
messages with exactly `ID u v w timecode` per message. Bundle simultaneous
rows together when possible. This mode accepts any address on that port.
Timecode is ignored. Motion timing uses local packet arrival.

### Performance

The acceptance test is a sustained 60 unique atlas images per second in
TouchDesigner with visitors active. Keep the independent frame-difference
counter running. The Live panel counts GPU fences observed by the browser.
A completed fence cannot tell whether the TOP received that frame.

Set **Number of Frame Buffers** to **12**, **Maximum Render Frame Rate**
to **60** and **Use Shared Texture** to **On** on `/project1/webrender1`.
Use the normal gallery URL without `perf=1` during shows. The checked-in
template still has six buffers and needs the following setup. When
TouchDesigner misses ticks, the recovery DAT consumes one extra queued image per
recovery frame, up to twelve. It leaves normal frames alone. The WebGL
submission queue described below is independent.

The installer preserves calibrated projects. For new and existing installations,
back up the project and make these changes between shows. A buffer change
restarts the embedded browser. If the DAT is missing, create an Execute DAT
named `atlas_catchup` under `/project1`, paste the contents of
[`atlas_catchup.py`](touchdesigner/atlas_catchup.py) into it and enable
**Frame Start**. Keep a single copy separate from the tracking DAT.
Save the project, reselect Pelagia in Live and check the output for
several 63-second circuits. Run `python tools/atlas-catchup-test.py`
to check the recovery logic outside TouchDesigner.

At 7420 x 2400 on VisVis, six buffers still allowed backward steps after
missed ticks. In matching tests with five deliberate stalls of 50 to 120 ms,
twelve buffers alone produced 116 reversals in 1,919 transitions. With
recovery enabled, the TOP skipped forward over the 17 missed ticks with
no reversals or repeats. The next 11,459 transitions advanced one image
each. This checks image order at the TOP, before the projectors.

For an intermittent hitch, leave the Web Render TOP on the normal gallery
URL. In Pelagia, open **Live → Performance → Copy diagnostics** a couple
of seconds after a hitch, before reloading. The copy includes up to 120
one-second samples with peak callback and submission intervals in ms.
Compare those gaps with the peak CPU, render, relay and fence times in the
same second. At 60 Hz a 33 ms submission gap is about two frame intervals.
If the submission intervals stay near 16.7 ms while the image stalls, check
the unique TOP frames and the output chain as well.

The Pelagia operator window targets 30 draws/s for its 3D preview to leave
more GPU time for the projection. **Present** restores unrestricted preview
updates. The floor plan, inputs and projection keep their own update rates.
The normal show skips GPU timer queries. For a detailed GPU comparison,
follow these steps between shows.

1. Use `http://127.0.0.1:8080/gallery.html?perf=1` in the existing Web Render TOP. Select Pelagia in Live after changing the URL. Keep 7420 × 2400, native projection resolution, MSAA and tracking unchanged. Let textures and shaders warm up.
2. Run for at least 70 seconds with multiple people walking, chasing schools and triggering the chest. This covers a full 63-second manta circuit. Record the unique TOP FPS and use **Live → Performance → Copy diagnostics** before changing the URL. The copy includes recent per-second measurements.
3. For a one-frame queue comparison, repeat with `http://127.0.0.1:8080/gallery.html?perf=1&queue=1` and reselect Pelagia. This changes the queue limit alone. The default allows up to two unfinished submissions for Pelagia. A second submission can cost latency under sustained GPU load. Other games retain the original limit of one.
4. To isolate a disconnect, keep the same URL loaded, stop the CTG server for 20 seconds and restart it. Leave the TOP running throughout. Reopen Live if needed and copy diagnostics after reconnection. Compare the offline rows with connected rows without visitors, since disconnecting also clears tracking. A page reload, game switch or URL change starts a fresh history.
5. Restore `http://127.0.0.1:8080/gallery.html` for the final unique-frame measurement with detailed instrumentation off. Confirm the game and native setting in Live.

The projection page keeps the last 120 one-second samples in memory for
Pelagia and for any game with `perf=1`. The page console function `window.ctgPerformance()` returns the
full JSON history even while disconnected. For a standalone visual readout,
use `?perf=hud` and capture the TOP directly. The HUD changes pixels and
can bias frame differencing. Use the clean `?perf=1` URL for comparisons.

| Reading | Interpretation |
| --- | --- |
| 60 callbacks/s, 30 submissions/s and frequent queue-full skips | The browser is running the game loop but withholding draws. Compare the two queue settings. |
| About 30 callbacks/s with few skips | Check callback CPU work, visibility and scheduling. Low callback cost alone does not rule out GPU backpressure or browser throttling. |
| 60 submissions and fence completions/s with only 30 unique TOP images/s | Investigate presentation and texture delivery between the embedded browser and TouchDesigner. |
| CPU work or sampled GPU work regularly over 16.67 ms | Investigate the expensive phases on that processor. Aim for under 13 ms on each where possible. |

CPU and GPU work can overlap. The CPU callback includes simulation, relay
and any rendering submitted that callback. CPU child rows overlap their
parents. GPU wall and floor rows describe the same work as the all-view
breakdown by pass. GPU query results arrive asynchronously. A dash means
unavailable data. A one-second GPU p95 may represent only a few samples.
Fence duration includes the wait until a callback observes completion.
Pending at poll counts callbacks where at least one prior fence remained
unfinished. Only a full queue forces a skip. Pausing the operator preview
leaves the atlas and tracking active.

Pelagia keeps 150 shallow and 864 background fish. Shallow leaders steer
around predicted manta passes and the background lanes are timed to the
manta circuit. Individual fish may overlap during visitor interactions.
Per-view instance counts exclude the shared full-school shadow pass.

### OSC out

1. On the audio PC, set [Pelagia Audio](pelagia-audio/README.md) to an unused UDP port such as 9000. Allow inbound UDP from VisVis. Route sound and Dante entirely on this PC.
2. In **OSC out**, set Audio PC IP and the same port, select **Send event pulses**, then **Apply output**. **Test pulse** sends `/ctg/test`. Verify it at the receiver. The local counter records sends without confirming delivery.
3. Trigger on the rising edge. Each address carries one OSC int32 argument, 1 immediately then 0 after 60 ms by default (20–500 ms adjustable). Overlapping triggers on the same channel share the current pulse. Different channels are independent. The recent list shows the last 20 pulses, filterable by game.
4. The live projection is the single event source. Operator windows, demo playback, hosted and independent simulators stay silent. The sender repeats crab presence every eight seconds while visible so receivers can join mid-scene. Positions, IDs and levels stay local.

| OSC channel | Trigger |
| --- | --- |
| `/ctg/test` | Operator test |
| `/ctg/pelagia/visitor/enter` | Visitor enters |
| `/ctg/pelagia/school/curious` | First curious fish approaches a calm visitor |
| `/ctg/pelagia/school/scare` | Fast movement scares the school |
| `/ctg/pelagia/jump/cavitation` | Accepted jump |
| `/ctg/pelagia/pearl` | Pearl illuminates |
| `/ctg/pelagia/manta/approach` | Manta invited |
| `/ctg/pelagia/manta/start` | Begin the long bell phrase 5.775 s before each large manta crossing, including uninvited passes |
| `/ctg/pelagia/manta/dive` | Resync the bass drop 2.2 s before the crossing |
| `/ctg/pelagia/crab/show` | First crab visible and periodic refresh while crabs remain |
| `/ctg/pelagia/crab/hide` | Last visible crab retreats |
| `/ctg/pelagia/crab/wave` | A claw starts a greeting |
| `/ctg/pelagia/whale/approach` | Brass starts 4.16 s before whale shark broadside |
| `/ctg/pelagia/manta/pass` | Large manta reaches the basin centre or its invited target |
| `/ctg/pelagia/flounder/scurry` | Flounder leaves sand |
| `/ctg/pelagia/chest/open` | Flounder hits lid |
| `/ctg/pelagia/octopus/reach` | Arm starts to reach |
| `/ctg/pelagia/chest/close` | Lid shuts |
| `/ctg/pelagia/flounder/return` | Return swim starts |
| `/ctg/pelagia/flounder/bury` | Flounder settles into sand |
| `/ctg/forest/entry` | Entry wave |
| `/ctg/forest/jump` | Jump wave |
| `/ctg/forest/tree/charge` | Root begins charging |
| `/ctg/forest/tree/awake` | Tree reaches full charge |
| `/ctg/forest/tree/sleep` | Charge drains completely |
| `/ctg/bugs/jump` | Jump blast |
| `/ctg/bugs/laser` | Manual laser fires |
| `/ctg/bugs/rapid/start` | Rapid fire activated |
| `/ctg/bugs/rapid/volley` | Rapid volley |
| `/ctg/bugs/spray` | Spray triggered |
| `/ctg/bugs/freeze` | Freeze starts |
| `/ctg/bugs/thaw` | Freeze ends |
| `/ctg/bugs/discharge` | Capacitor discharges |
| `/ctg/bugs/exit` | Shot reaches exit |
| `/ctg/bugs/impact` | Wall impact |
| `/ctg/bugs/splat` | Target pops |
| `/ctg/bugs/level/clear` | Last target cleared |
| `/ctg/bugs/level/start` | Next level starts |

Run `node --experimental-eventsource tools/network-test.mjs` from the source
checkout for a temporary local installation and UDP loopback test. For older
catalog-based installations, copy this release's `gallery/pull-games.mjs` to
the installation's `tools/pull-games.mjs` once before running Pull Games so
the updater recognizes `network.mjs`. GitHub installations use the installer above.
