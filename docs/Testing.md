# Desktop validation

## Automated checks

Run the commands in the [README](../README.md). Node tests cover activity mapping, clocks, interruptions, expiry, expression intensity and reaction timing. Rust tests cover protected refresh, CSRF, competing rejections, the pending submission slot, verbatim text, reconnects, matching replies to poses, saved room choices and display placement. The production build also runs TypeScript. A Vite size warning is expected for the lazy Three.js chunk.

## Jasmine and the Starlight companion

Jasmine uses six facial shapes and the companion’s 30 expression presets. The client controls her brows, gaze, eyelids, cheeks, mouth and head movement. The mouth follows the expression only. The rig keeps the original 65 Mixamo joints and adds three hair controls and four forearm controls. The shared character has 22,595 triangles and eleven clips in 4,311,436 bytes. Its SHA-256 is `e0b8b98855b6749f38add66cd9a76104f229d78a37112959ec6e657d01b84089`.

- The Blender and Three.js checks covered 4,785 motion samples, 3,120 continuous replay frames, 2,478 interruption poses and 1,620 expression samples. No tested pose showed a fold at either elbow or a hair intersection against the arms and body below the nape. Maximum measured planted-foot drift was 3.62 mm. The largest measured grip or support gap was 9.72 mm at the heel. The long locks retain visible facets at extreme zoom.
- The standard Monitor framing leaves room for the outstretched hand during play and the book during reading. Drag, Center and Close-up remain available. The production browser check captured 58 Desktop views and 54 WebUI views using simulated events and replies. Both views passed with no browser errors, warnings or shader failures. Tests covered compact and expanded layouts, mobile viewport emulation, interruptions, reconnects, saved camera choice, reduced motion and recovery from WebGL context loss.
- In headless Edge on a GeForce RTX 4070 SUPER, 48 samples per view and client gave a 10 ms median interval between frames. Monitor submitted 67 draw calls and 131,330 triangles per frame during play. Isometric submitted 62 draw calls and 128,386 triangles. Both counts include shadows.
- All 23 Desktop Node tests, 13 native tests and seven shared renderer tests passed. The unsigned 0.1.5 Windows x64 executable contains the same four GLBs, manifest, heart SVG, Studio and expression modules as the production build. The app and installer both include the six icon sizes. Checks did not install the package, sign in to a live server or exercise physical mobile hardware.

## Earlier Amber bedroom checks · December 17, 2026

The 0.1.5 x64 rebuild embeds the same four GLBs and manifest verified on the active-agent-room WebUI. Both builds use the same revised eleven actions, with Jasmine’s original appearance, rig and activity timings. See `SourceArt/ReadingRoom/Amber/README.md` in the WebUI checkout for the full authoring, parity and test commands.

- Nine native release tests passed during the room build. Eight Desktop Node tests and four shared renderer tests passed during the motion update. The Blender and Three.js sweep checked 4,651 samples in 26 groups. Peak planted sole drift was 6.97 mm. Both bed transfers passed 289 support checks each. Head support was checked at 769 points through the resting loop. All tested support gaps were below 10 mm.
- The production frontend ran in Edge with simulated native events. The 48 Desktop captures include both cameras, close-up, quiet mode, 720 × 520 compact layout, all activities, interrupted play, reconnect, work expiry, recovery from context loss and switching to Illustrated 2D and back. Reduced motion stopped continuous drawing.
- In the 1360 × 860 window during play, 48 callbacks per view gave a 10 ms median frame interval on an RTX 4070 SUPER. The full scene submitted 65 draw calls in Monitor and 60 in Isometric including shadow passes.
- Packaging completed locally. The checks above did not install the new build or connect it to a live server. The separate integration run below predates the bedroom update.

## Room and expression update

- A fresh preference file defaults to 3D Monitor. The native regression also loads explicit saved values from the previous format.
- In Edge, the room selectors preserved the camera across Illustrated 2D and the Room shortcut. Changing perspective cleared Close-up. A simulated WebGL failure offered both recovery actions. Room settings focused the selector and Retry recreated the canvas after WebGL was restored.
- The real Moonrise component was reviewed at 312 × 452 CSS pixels using synthetic states for all 30 expression identifiers. Checks covered reduced motion, a sad reply while reading, interrupted play, a frustrated reply, rest, thought processing, waving and reconnect. Repeated snapshots and restoration did not replay accents.
- Hosted schema checks used brief synthetic content for replies, thoughts, comprehension, contemplation and play reflections. See the API room cost notes for the measured token counts and weekly assumptions.

## Original local Windows exercise

The integration run used the room branch at API commit `6fff2a9` with independent MongoDB, Redis, API, worker and Caddy containers. A deterministic local model stand-in returned schema-shaped answers with short delays. The application used the normal HTTPS endpoints. No canned answers, test credentials, QA certificate, server components or provider settings are part of the app. Decisions was disabled for this original exercise.

| Exercise | Result |
| --- | --- |
| Install and launch | Installed the x64 NSIS build for the current user. After fixing a startup ordering race, alternated installed and standalone builds across five starts. Each restored the account and fetched one initial history. |
| Authentication | Created a guest, registered that account, restored it from DPAPI, observed rotation, and signed out. The credential disappeared, the server session was revoked and Moonrise hid. Expiring a fresh guest session in the test database returned the sign-in screen. |
| Shared chat | Sent from both windows, checked matching history and original wording. Forced an isolated room failure, sent once, delayed history with HTTP 503 and restored it. One submission reached the API, both histories recovered and the floating bubble said “New reply” with previews off. |
| Activities | Used disposable room fixtures to reach reading, play and rest. Observed worker processing, reading reflection, work indicators, interrupted and resumed cube timing, creator pause and resume, and progression with the viewer closed. Checked Monitor view with packaged GLB textures and the illustrated and floating poses. |
| Window behavior | Closed Pocket Chat, used the companion Journal shortcut to restore it, and launched a second instance. Dragged the native companion on a negative-origin display, verified the same coordinates after restart, then dismissed it and verified the preference. |
| Degraded operation | Checked API outage and recovery, disabled room, missing profile, delayed history, invalidated session and offline startup. The WebGL failure fallback and scaled layouts were exercised with browser fixtures. |
| Motion | Short simultaneous WebView animation callback samples were near 60 Hz during play. These measure callback cadence, not sustained GPU frame delivery. |

The disposable stack was stopped and the client-specific test trust file removed after the run. The client requires a separately running backend for normal use.

## Hardware and provider checks still open

1. With both windows visible, use a physical double-click on the tray icon to restore Pocket Chat. Check the tray's Settings, companion toggle and Quit entries. Ensure the app exits and then opens as a single process.
2. Drag the floating companion across monitors with different DPI settings, disconnect the second monitor and restore the companion. Confirm its grab point, scale and controls remain on screen. The automated checks cover saved coordinates and work-area clamping only.
3. Use a real model with the room enabled, Decisions `state` enabled, and a test writing. Confirm a reading advances its cursor after contemplation, play records a reflection, and any emotional changes come from the API. Confirm a different user's conversation shows work without a personal reply notification.
4. On target hardware, watch a longer 3D session with the companion visible, then with both windows hidden. Check sustained frame delivery and GPU use. With reduced motion, poses should stay legible while the server activity continues. Check context loss on a physical WebView2 device as well.
