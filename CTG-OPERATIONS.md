# CTG Games Lab production notes

## One atlas for the gallery

The Windows gallery runs the local Node server on port 8080. Set `/project1/webrender1` to `http://127.0.0.1:8080/gallery.html` at 7420 × 2400 and open `http://127.0.0.1:8080/operator.html` in the operator browser. The same atlas and crop rectangles serve Bioluminescent Forest, Moth Debugger, Pelagia and the Environment Editor. Switch games in Live mode. Open the Environment Editor from Live to send its scene and calibration settings to the atlas, and use Games to return to gameplay. The operator browser stores the editor scene locally.

Adding `environment=1` directly still opens the standalone Environment output. The Environment renderer now defaults to 50% for its offscreen color and depth buffers. The final 7420 × 2400 output and crop coordinates stay at full size. Rendering waits on the previous GPU submission before drawing another frame.

In Pelagia Live, **Native projection resolution** renders the five surfaces at 3100 × 1200, 2924 × 1200, 1920 × 1200, 1920 × 1200 and 2400 × 1920. The status line reports completed atlas frames per second. Physical projector alignment and VisVis performance remain to be verified on site.

## Cloud development and Windows production

The Site source is the development copy. Publish each production release with the regenerated `dist/release.json`. The catalog records hashes for the shared web assets and includes the gallery runtime scripts from `gallery/`.

On a production PC, run `Pull Games.cmd` between shows. It downloads and verifies the release, backs up replaced files, and stops on conflicting local edits. Use `Stop.cmd` then `Start.cmd` after a pull, and refresh both the operator view and the Web Render TOP. Node.js runs the updater and local server. TouchDesigner runs the show. Development and publishing take place in the Site.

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
The Web Render TOP uses `http://127.0.0.1:8080/gallery.html`.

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

For the Git test branch, stop playback between shows and run these commands in the source checkout. The installer uses the existing Git installation at `C:\CTG\CTG-Local` by default. If you originally supplied a custom destination, pass the same path to the installer.

```powershell
git fetch origin
if ($LASTEXITCODE -eq 0) { git switch pelagia-world }
if ($LASTEXITCODE -eq 0) { git pull --ff-only origin pelagia-world }
if ($LASTEXITCODE -eq 0) { node tools/install-gallery.mjs }
```

1. Run `Start.cmd` in the installation folder. Refresh the operator browser and Web Render TOP. Keep the Web Render TOP at `http://127.0.0.1:8080/gallery.html`, 7420 × 2400. Leave the installation layout, crop TOPs and wall component in place.
2. Open [Live](http://127.0.0.1:8080/operator.html), select **Pelagia** and enable **Sound** on the projection if needed. The atlas starts at native resolution. Live reports completed atlas frames per second. Turning off **Native projection resolution** halves each internal dimension while preserving the atlas and all crops.
3. Stand over the pearl at the common 1.54 m eye height. Check that the shell brightens underfoot. A slow walk attracts individual fish. Run, then slow down for five seconds before they return. Look for continuous silhouettes, lighting and shadows between the walls and the floor. In Live, drag on the floor plan to add one temporary visitor alongside real tracks. With two nearby stationary people the schools turn turquoise, then a manta banks down from a wall and passes beneath their shared position. The floor outside the playable quadrilateral stays black.
4. To check projection without a tracker, temporarily use `http://127.0.0.1:8080/gallery.html?game=pelagia&demo=2` in the same TOP. This drives the full atlas from two simulated visitors and bypasses Live. Restore the normal URL to return to operator control. The simulator tab alone never projects its simulated visitors.
5. In World view, toggle **Guides** and check the labelled gallery, projection eye and dashed sight lines. The overlay stays local to the operator. At the default simulator speed the first visitor startles the flounder after about 15 seconds. For manual testing, face Wall 2 from the pearl and walk 2.43 m left and 1.18 m forward. The trigger radius is 0.85 m. Watch the fish cross to the chest on Wall 2. After it returns to the sand, move more than 1.28 m away before the next approach.

For rollback, stop the server, switch to `main`, run the installer against the same destination and restart. The hosted Sites updater follows a separate release history.
