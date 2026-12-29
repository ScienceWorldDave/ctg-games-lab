# Pelagia Audio 1.2

Windows x64 gallery player for VisVis OSC and six discrete ASIO outputs. The executable and all 24 original recordings are checked in. The audio PC needs Git for Windows for updates and a running Dante Virtual Soundcard for playback. It can run offline between updates.

## Update an existing gallery PC

1. Close the player window. Run the following once from Command Prompt if there is no checkout on this PC.

   ```cmd
   git clone --single-branch --branch main https://github.com/ScienceWorldDave/ctg-games-lab.git C:\CTG\ctg-games-lab
   ```

2. Double-click **Update Pelagia Audio.cmd** at the checkout root. It pulls main with fast-forward only, stages and verifies the runtime files, backs up the previous application folder beside it when changed, and installs to `C:\CTG\Pelagia-Audio`. For another installation path, supply it as the first argument. Keep the installation outside the checkout. The helper uses the shell bundled with Git.
3. Start `C:\CTG\Pelagia-Audio\Pelagia-Audio.exe`. Confirm version 1.2, the expected speaker assignments and a VisVis test pulse. Repeat steps 2 and 3 for subsequent updates. Windows sign-in and firewall rules that already reference this location can keep using it.
4. For rollback close the player, rename the new installation and move the saved folder back to its original name. Remove old backup folders once the replacement is confirmed.

The previous ZIP build can be upgraded in place. Its settings remain in `%LOCALAPPDATA%\PelagiaAudio\room.ini` under the same Windows account. The updater never writes this file. It keeps the prior application and any extra files in the backup. Copy any custom files forward separately. Keep PC settings outside Git.

For a checkout-only install, run `pelagia-audio\Pelagia-Audio.exe` directly. Close it before each `git pull --ff-only origin main`. If changing the EXE path, update the firewall rule and re-save the sign-in option from the desired copy. Choose one running copy.

## Set up and check 5.1

- Start DVS on the wired Dante interface in ASIO mode at 48 kHz with at least 16 outputs. The gallery preset assumes the order below. Confirm transmit subscriptions to the receiving DSP in Dante Controller.
- In Setup, select the Dante driver. Use **Set 11-16 / Sub last** only if the entire preset suits your installation. You can edit individual output numbers instead. Existing values are retained on upgrade.
- Lower the master, leave Mute all off and enable **Speaker check**. Select **Save & connect**. Test each physical speaker, starting quietly. Switch off Speaker check to resume music. The test follows the active LFE assignment. Verify it says 16 before testing the sub.
- For unattended use, save both **Connect automatically** and **Open Pelagia Audio at Windows sign-in**. The player retries a saved driver if it is unavailable. Never commit the INI, station configuration or IP addresses.

| Output preset | Speaker | Test |
| --- | --- | --- |
| 11 | Left | 440 Hz |
| 12 | Right | 440 Hz |
| 13 | Centre | 440 Hz |
| 14 | Left surround | 440 Hz |
| 15 | Right surround | 440 Hz |
| 16 | Sub / LFE | 58 to 32 Hz over 3 seconds |

Check master, trim, mute, routing and DSP filters if silent. Physical calibration remains a room task.

## Balance the subwoofer

In **Live mix**, **Music to sub** starts enabled at 50%. This is the send level for the low end of each playing instrument. The pad and slit drums make the largest contributions. The five full-range outputs keep their original sound. Every part follows its own fader, mute, arrangement and animal cues. Quiet or high passages may produce little sub activity.

- Toggle **Music to sub** while the pad or drums are playing to compare. Adjust the slider and click **Save & connect**. Switching it off restores the previous manta-only feed.
- **Manta / Sub drop** adjusts the original effect independently. The music bass dips during the descent, goes silent on the sub for 150 ms at the crossing, then returns over 1.1 seconds. Muting the drop leaves the music bass alone.
- **Sub / LFE** trim in Setup adjusts both signals on the assigned physical output. The speaker check sweep bypasses the music and drop faders. If the room DSP also sends bass from the main channels to the sub, compare with the new send disabled before raising the level. The player cannot mute bass routed separately by that DSP.

The loader derives a mono bass track from each stereo recording, including one-shot bells and accordion trills. It filters forward and backward at 48 kHz with a 22 Hz high-pass and 100 Hz low-pass, and stores the result at 6 kHz. This uses about 50 MiB of extra memory. Each voice feeds the sub once before spatial panning. The existing 5.1 mapping, OSC messages and VisVis installation are unchanged.

## Link VisVis

Use the normal [VisVis update](../README.md#shared-development-and-updates) and restart the gallery server. Reload the projection and Live view. The crab, whale shark and manta additions ship in the normal installation. Retire the former optional patch.

On the audio PC choose the local OSC IPv4 or 0.0.0.0, UDP 9000 and the allowed VisVis sender IP. Allow inbound UDP for the player from that sender on the gallery network. In VisVis Live, set **OSC out** to the audio PC's address and matching port, enable **Send event pulses** and select **Apply output**. Confirm **Test pulse** appears as /ctg/test in Live mix. This is silent. Local audition buttons work independently of the network.

[Channel list](../CTG-OPERATIONS.md#osc-out). The live projection alone sends events. The accordion bed follows visible crabs, with a presence refresh every eight seconds and one trill per wave onset. The whale shark triggers a swelling brass phrase timed to peak at broadside. The local whale cycle is a selectable fallback. The manta invitation gently lifts the bells. The scheduled 5.775 s approach leads into the crossing. The dive locks the sub to the final 2.2 s even with an older sender. If the drop ends late in the room, measure the offset and adjust Manta advance in milliseconds. Allow for display, network and audio latency.

## Adjust the music in Git

**Evolving mix** is on by default. The current section appears above the faders. Turn it off for the original fixed mix. The switch crossfades over three seconds while the music keeps playing. Use Save & connect to remember the choice.

Edit [arrangement.csv](arrangement.csv) on main for the next pull. No executable rebuild is needed for score changes. The player reads the file at startup. Keep the header, 1 to 96 rows, plain ASCII names of 1 to 20 characters without commas, and five whole percentages from 0 to 100. A malformed or missing file falls back to the fixed mix and displays a warning.

Each row lasts 16 seconds. Values scale the five backing parts relative to the original mix. Zero rests that part completely after the fade. Drums take two seconds to change, strings and flute about four to six seconds, and pad 7.5 seconds. Keep at least one sustained or rhythmic voice available in each row. Visitor accents can briefly lift a resting part. Animal voices follow their own cues. Manual mutes and faders remain in control.

The supplied 23 sections take 6 minutes 8 seconds. They move independently over the 4 minute 16 second harmonic loop. The two cycles first realign after 98 minutes 8 seconds. The clock in Live mix shows the harmonic loop.

## Development

Rebuild from source on Windows with Zig 0.13.0 on PATH using `source\build.cmd`. Commit the rebuilt EXE with native changes. Update the installer asset count when changing the set of recordings. The decoder is dr_mp3 by David Reid and contributors, with license text in [dr_mp3.h](source/dr_mp3.h). No Dante driver or ASIO SDK is redistributed.

On Linux with Node 24 and GCC, run these from the repository root.

```sh
node tools/pelagia-audio-test.mjs /tmp/pelagia-pulses.bin
node --experimental-eventsource tools/network-test.mjs
cd pelagia-audio
gcc -O3 -c source/decode.c -o /tmp/pelagia-dec.o
g++ -O3 source/test.cpp /tmp/pelagia-dec.o -o /tmp/pelagia-test
/tmp/pelagia-test /tmp/pelagia-pulses.bin
```

To listen off site, render one arrangement cycle with example events from the same mixer. From pelagia-audio after compiling the decoder above, run

```sh
g++ -O3 source/preview.cpp /tmp/pelagia-dec.o -o /tmp/pelagia-preview
/tmp/pelagia-preview /tmp/pelagia.f32
ffmpeg -f f32le -ar 48000 -ac 2 -i /tmp/pelagia.f32 -af volume=1.23 -c:a libmp3lame -b:a 256k /tmp/pelagia.mp3
```

The preview is a stereo fold-down. Check peak level after score changes. The tests use real loopback UDP packets and a simulated ASIO device. Validate the unsigned Windows build on the target machine before a live session.
