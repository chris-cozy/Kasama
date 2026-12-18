# <img src="public/kasama.svg" width="34" height="34" alt=""> Kasama

Kasama is a Windows x64 client for the Synthetic Soul API. Pocket Chat and the floating companion share one sign-in and one conversation. Both display the active agent’s name. All agents currently share the Starlight portrait. The room simulation and model calls run on the server.

This repository contains the desktop client. A separate Synthetic Soul API and worker are required for sign-in, chat and room activities.

## First run

1. Start the separately managed room-enabled API and worker with their database, queue and configured model provider. See [Local API](#local-api).
2. Run the per-user installer in `src-tauri/target/release/bundle/nsis` or open `src-tauri/target/release/Kasama.exe` directly. Both use the same Windows account's preferences and session. The standalone build needs the Microsoft Edge WebView2 runtime. These are unsigned local builds.
3. Choose **Continue as guest** or **Sign in**. To keep a guest conversation across sign-outs, register the guest from **Settings** before signing out.
4. Select **Companion** in the top bar. Tap the portrait to interact, drag it to move, open its speech bubble to chat, or use the three dots to open a panel or your selected room in Pocket Chat. Reply text in floating notifications is off by default.

Press Enter to send in Pocket Chat or Shift+Enter for a new line. The magnifier searches server history. The eye button hides the interface and Escape restores it. New profiles open in **3D** with the **Monitor** camera. Existing room choices survive upgrades. Go to **Settings → Room style** to switch to Illustrated 2D. In 3D, choose Monitor or Isometric under **Camera perspective**. The Monitor view starts level, looking straight out of the computer. Drag the room to look around, or focus it and use the arrow keys. The camera stays at the screen and turns up to 25° left or right, 14° up and 18° down. Select **Center**, double-click the room or press Home while the room has focus to face forward. Close-up changes the magnification. During reading and play, the standard view leaves room for the book and reaching hand beside chat. Manual aiming holds the crop until you return to center. Switching perspectives resets the angle and zoom. If WebGL fails, choose **Retry** or **Room settings**.

### Starlight companion

- Tap the portrait repeatedly to move from surprise through curiosity and embarrassment to a pout. Pause for a few seconds to let the reaction settle.
- Sweep the pointer back and forth across the bangs without pressing, or hold the crown still for a quarter second. A headpat calms the companion immediately.
- Drag from the body or start moving immediately from the hair. The companion swings behind the pointer and bounces on release. Reduce motion keeps facial feedback and window movement while disabling animated reactions.

Gestures stay on the device. They do not send messages or change the agent's emotional state.

Starlight uses the active agent’s expression and adjusts its strength with matching emotion values. The face updates with the corresponding reply, then follows the next agent snapshot. **Reduce motion** keeps expressions visible and suppresses animated reactions. Settings also controls companion visibility and preview privacy.

Drag the avatar or chat header to move the floating window. Drag an edge or corner to resize it. Chat and portrait share one size and position, saved across launches. The starting size is 312 × 452 and the minimum is 284 × 340.

Closing the main window hides it to the tray. Closing the floating window turns off companion visibility. Double-click the tray icon or launch the app again to restore Pocket Chat. Use the tray menu for Settings, the companion toggle or **Quit**. Both views can be hidden without pausing server-side activity.

### Moving to Kasama

Quit the previous desktop app from its tray menu before opening Kasama. Windows may list the two installations separately. They share the same local data folder. Keep app data if removing the previous installation to preserve sign-in and preferences.

## Local API

The native client connects only to `https://localhost/v1`. Use the API repository's `codex/active-agent-room` branch and its README and `docs/READING_ROOM.md` for service setup. Configure the API's own environment, including its required secrets and model access. Keep those values out of this repository. The following settings are relevant to this client.

```dotenv
API_DOMAIN=localhost
LLM_MODE=hosted
GPT_FAST_MODEL=gpt-6-luna
GPT_QUALITY_MODEL=gpt-6.1-terra
ENVIRONMENT_ENABLED=true
DECISIONS_ENABLED=true
DECISIONS_MODEL=gpt-6-luna
DECISIONS_FEATURES=all
COST_TRACKING_ENABLED=true
```

Hosted autonomous activity can incur charges even with both windows closed. Apply room and Decisions settings to both API and worker. The server selects the active agent with `BOT_NAME` and grants creator controls when the account email matches `DEVELOPER_EMAIL`. Creator actions in Library include adding or archiving writing and pausing or resuming activities. The agent chooses when to read and play. All signed-in visitors to the same agent can see submitted works and their reflections.

For the existing full Docker Compose setup, run the following **from the API checkout** once its environment is configured. The shared network name below is the default. Skip creation if it already exists.

```powershell
docker network create synthetic-soul-shared
docker compose up -d --build
docker compose ps
```

Use a Caddy certificate trusted by Windows. Alternatively, for a locally managed Caddy instance, quit the app and copy **only the public root** from your own API proxy into the desktop client's trust directory. The client reads this optional file at launch. This leaves system-wide trust unchanged.

```powershell
$folder = Join-Path $env:LOCALAPPDATA 'app.syntheticsoul.desktop'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$ca = Join-Path $folder 'localhost-ca.pem'
docker cp synthetic-soul-proxy:/data/caddy/pki/authorities/local/root.crt $ca
curl.exe --cacert $ca https://localhost/v1/meta/ping
```

Expect a status of `ok`. If the proxy regenerates its CA, repeat the copy and relaunch. **Room offline** at sign-in means to check the API, HTTPS trust and port 443, then retry. **Room off** or **Room unavailable** during chat indicates that the room is disabled or could not load. Chat remains available when the conversation endpoint works. On uncertain delivery, inspect the refreshed transcript before sending again.

## Development

Use Windows x64, WebView2, Visual Studio C++ build tools with a Windows SDK, Rust stable MSVC, and Node.js 22.18 or later with npm. Quit any running copy from the tray before development. The single-instance plugin intentionally redirects an extra launch.

```powershell
npm ci
npm run desktop
```

The desktop command starts Vite on loopback port 1422 and Tauri. The browser alone cannot provide the Rust session. Run the checks and package both targets from this repository.

```powershell
npm test
cargo test --release --locked --manifest-path src-tauri/Cargo.toml
cargo clippy --release --locked --all-targets --manifest-path src-tauri/Cargo.toml -- -D warnings
npm run package
```

Packaging type-checks React, builds static assets, embeds them in the release executable and creates the NSIS installer. Three.js is a separate chunk loaded on entry to the 3D room. Settings includes the local third-party notices. After dependency changes, review `public/NOTICE.txt` and regenerate native notices with `node scripts/native-notices.mjs` once Cargo has fetched the Windows dependencies.

### App icon

Run `npm run icons` after changing the heart in `src/app/Pixels.tsx` or the wordmark colors in `src/app/arcade.css`. This regenerates `public/kasama.svg` and the multi-size Windows icon used by the app, tray and installer.

## Ownership and storage

- Rust in `src-tauri/src` owns HTTPS, authentication, the pending submission and the shared snapshot. The refresh cookies and CSRF value are protected using current-user Windows DPAPI. Access tokens stay in Rust memory. The two windows have separate command allowlists in `src-tauri/capabilities`.
- React in `src` subscribes before fetching the initial snapshot. UI state such as a search, an unsent draft or a camera close-up stays in its own window. Both views derive animation timing from the same room clock.
- Preferences and the protected session live in `%LOCALAPPDATA%\app.syntheticsoul.desktop` alongside WebView2 runtime files. The client has no local transcript or journal database. Signing out clears the credential and both views. A disconnected sign-out can only clear local access until a server session expires.
- The artwork in `public/art` and models in `public/room` are local copies of the selected project assets. The demo gallery, older companion prototype and Web UI are independent of this app at runtime.

## 3D room assets

The editable bedroom lives in `SourceArt/ReadingRoom/Amber/room.blend` on the WebUI's `codex/active-agent-room` branch. See the accompanying README for the Blender export using `--desktop` and the parity check. In `src/room/three`, Kasama shares layout, gait, props, facial movement and the portrait shader with the WebUI. The desktop renderer and Studio component handle the monitor camera, chat layout, settings and native room clock. All assets ship locally. Existing server positions are mapped to the current room anchors on display.

Jasmine’s eleven actions blend motion from the project’s original Mixamo rig with walking and idle samples from the [Quaternius Universal Animation Library, Standard](https://quaternius.com/packs/universalanimationlibrary.html) ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). Her face uses the Starlight artwork and the same 30 expression presets as the floating companion. Six editable facial shapes, eye movement and a small head response carry each mood between activities. Reduce motion keeps the pose and suppresses the moving accents. Jasmine rests with her eyes closed. There is no speech or lip sync. The editable character and motion inputs live in the same WebUI source set under `Amber/Jasmine`.

See [Validation](docs/Testing.md) for coverage, limitations and Windows checks.
