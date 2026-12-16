# CTG Games Lab production notes

## One atlas for the gallery

The Windows gallery runs the local Node server on port 8080. Set `/project1/webrender1` to `http://127.0.0.1:8080/gallery.html` at 7420 × 2400 and open `http://127.0.0.1:8080/operator.html` in the operator browser. The same atlas and crop rectangles serve Bioluminescent Forest, Moth Debugger, Heartwood and the Environment Editor. Switch games in Live mode. Open the Environment Editor from Live to send its scene and calibration settings to the atlas, and use Games to return to gameplay. The operator browser stores the editor scene locally.

Adding `environment=1` directly still opens the standalone Environment output. The Environment renderer now defaults to 50% for its offscreen color and depth buffers. The final 7420 × 2400 output and crop coordinates stay at full size. Rendering waits on the previous GPU submission before drawing another frame.

In Heartwood Live, **Native projection resolution** renders the five surfaces at 3100 × 1200, 2924 × 1200, 1920 × 1200, 1920 × 1200 and 2400 × 1920. The status line reports completed atlas frames per second. Preview and native modes each measured 60 completed atlas frames per second during the short TouchDesigner test with four incoming tracking points. The Environment scene rendered in the Web Render TOP after restarting TouchDesigner. Physical projector alignment and VisVis performance remain to be verified on site.

## Cloud development and Windows production

The Site source is the development copy. Publish each production release with the regenerated `dist/release.json`. The catalog records hashes for the shared web assets and includes the gallery runtime scripts from `gallery/`.

On a production PC, run `Pull Games.cmd` between shows. It downloads and verifies the release, backs up replaced files, and stops on conflicting local edits. Use `Stop.cmd` then `Start.cmd` after a pull, and refresh both the operator view and the Web Render TOP. Node.js runs the updater and local server. TouchDesigner runs the show. Development and publishing take place in the Site.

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
