<div align="center">

<img src="docs/assets/minepire-desk-banner.svg" alt="Minepire Desk — New Eden operations console" width="100%" />

# MINEPIRE DESK

### New Eden intelligence, in a Minepire operations console.

An early-stage Windows companion for EVE Online, styled to match
[minepire.online](https://minepire.online/).

<a href="https://minepire.online/"><strong>VISIT MINEPIRE ONLINE ↗</strong></a>

<br />
<br />

![Platform: Windows x64](https://img.shields.io/badge/platform-Windows%20x64-14292d?style=flat-square&labelColor=080d13)
![Status: Early development](https://img.shields.io/badge/status-early%20development-cfac73?style=flat-square&labelColor=080d13)
![Data: Public EVE ESI](https://img.shields.io/badge/data-public%20EVE%20ESI-6fe3d0?style=flat-square&labelColor=080d13)
![Electron](https://img.shields.io/badge/desktop-Electron-46bda9?style=flat-square&labelColor=080d13)

</div>

---

> **Project status:** The source is in active development. There is no
> signed, public release yet. The current Windows build is unsigned and some
> planned tools and integrations are not implemented.

## The current build

| Tool | What it does | Data |
|---|---|---|
| **Regional Market Browser** | Look up an item’s active buy and sell orders across The Forge, Domain, Sinq Laison, Heimatar, and Metropolis. | Official public EVE ESI |
| **30-day Market Pulse** | Chart daily average, high, and low prices for a searched item and region. | Official public EVE ESI |
| **Ratting Activity** | Browse systems by recent NPC kills or look up a system’s public activity. | Official public EVE ESI |
| **Market Watchlist** | Save items and regions on this device and refresh their market results. | Local storage + public ESI |
| **Ratting Session Log** | Record bounty, time, and kills; review estimated ISK/hour. | Local to this device |
| **Buyback Calculator** | Estimate a payout from a quantity, price, and payout percentage. | User-entered values |
| **Minepire Alliance** | A starting point for Minepire corporation and alliance information. | Static app content |

### Planned, not available yet

EVE SSO and character data, industry and blueprint planning, longer-range
market analysis, automatic updates, a signed installer, and paid activation
are not implemented. The app does not access personal or corporation wallets.

## A familiar Minepire look

The interface uses the same deep-navy surfaces, mint highlights, restrained
gold accents, and condensed display typography as
[minepire.online](https://minepire.online/).

<div align="center">

### THE MARKET IS ALWAYS MOVING

<img src="docs/assets/market-pulse.gif" alt="Animated Minepire market pulse chart with an orbital scanner" width="560" />

*Original animated artwork; the app’s market chart uses live public ESI history.*

</div>

The banner and animated preview are original project artwork. Regenerate the
GIF with `python3 scripts/generate-market-pulse.py`.

## Download and run

There is not yet a public GitHub release. Developers can build the portable
Windows x64 package from source:

1. Install [Node.js 20 or newer](https://nodejs.org/).
2. Clone this repository and open its folder.
3. Run:

   ```bash
   npm install
   npm run dist:win
   ```

4. Extract `dist/MinepireDesk-0.1.0-win-x64.zip` and run `Minepire Desk.exe`.

The app is unsigned, so Windows SmartScreen may show a warning. A portable
build is a folder-based app, not an installer. User data is stored separately
in the Windows app data directory.

## For contributors

```bash
npm install
npm start
npm test
```

Public ESI requests are made in Electron’s main process. The renderer can only
call the narrowly exposed market, market-history, and system-activity methods
through the preload bridge. No EVE sign-in, wallet permission, remote script,
or embedded website is used.

## Privacy and trust

- Public market and system activity comes from EVE’s official ESI.
- No EVE account credentials, personal wallet, or corporation wallet access
  are requested.
- The market watchlist and session log stay on the local device.
- This is an independent third-party project, not affiliated with or endorsed
  by CCP hf. EVE Online and related materials are property of CCP hf.
- Product references include [EVE Tools Suite](https://github.com/lacausecrypto/eve-tools-suite)
  and [EVE Retroindustry](https://github.com/EVERetroIndustry/Eve-retroindustry);
  this project has its own code and Minepire branding.

## Source and license

This repository is **public**. There is no `LICENSE` file yet, so the source
is visible but is not currently licensed for public reuse. EVE Online and
related materials remain the property of CCP hf.

---

<div align="center">

**MINEPIRE · MPIRC**
*Every load counts. Build your own empire.*

</div>
