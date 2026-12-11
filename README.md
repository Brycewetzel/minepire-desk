# Minepire Desk

Minepire Desk is a Windows companion app for EVE Online pilots. It brings
market research and pilot utilities into one desktop workspace, taking broad
product inspiration from community EVE tool suites and industry managers.

The current build includes a public ESI market browser for five major trade
regions, a recent system-activity ranking and lookup, a locally saved market
watchlist, and a manual ratting-session log. It does not yet include SSO,
character or corporation data, industry planning, automatic updates, or paid
activation.

The app's visual theme follows [minepire.online](https://minepire.online/):
deep navy surfaces, mint highlights, restrained gold accents, and condensed
display typography.

## Safety

- Public market and system-activity data is requested from EVE's official ESI.
- No EVE account credentials, wallet access, or corporation access are
  requested.
- ESI access is isolated in the Electron main process; the renderer can call
  only the specific public-data operations exposed by the preload bridge.
- Remote scripts and website frames are disabled inside the app.
- Watchlist and session data are stored locally on the user's device.
- The application is an independent third-party project and is not affiliated
  with or endorsed by CCP hf.

## Development

Requirements:

- Node.js 20 or newer
- npm

```bash
npm install
npm start
```

Run tests:

```bash
npm test
```

Build a portable Windows x64 package:

```bash
npm run dist:win
```

Extract the generated ZIP and run `Minepire Desk.exe`. This is a portable
folder-based app, not an installer; user data remains in the Windows app data
directory rather than inside the extracted folder. The executable is unsigned,
so Windows SmartScreen may show a warning. A signed installer and automatic
updates are not configured yet.
