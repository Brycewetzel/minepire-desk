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

> **Project status:** Active development. The public [v0.4.1 release](https://github.com/Brycewetzel/minepire-desk/releases/tag/v0.4.1)
> is an unsigned Windows preview with public ESI route planning, local scan
> comparison, a local dashboard, and a recipe-backed PI planner.

## The current build

| Tool | What it does | Data |
|---|---|---|
| **Regional Market Browser** | Look up an item’s active buy and sell orders across The Forge, Domain, Sinq Laison, Heimatar, and Metropolis. | Official public EVE ESI |
| **30-day Market Pulse** | Chart daily average, high, and low prices for a searched item and region. | Official public EVE ESI |
| **Inventory Appraiser** | Paste an EVE inventory list to estimate buy cost or sell proceeds, then save an item shopping list and copy it for EVE Multibuy. | Official public EVE ESI + local list |
| **Ratting Activity** | Browse systems by recent NPC kills or look up a system’s public activity. | Official public EVE ESI |
| **Star Map & Intel** | Plot a shortest gate route, compare direct light-year range, review public route-system activity, and compare a pasted local scan with locally labeled pilots. | Official public EVE ESI + user-pasted/local data |
| **Operations Dashboard** | Link to existing tools and summarize locally saved sessions, watchlist entries, and PI plans. | Local data only; no connected-pilot claims |
| **Planetary Industry Planner** | Plan extractor supply and SDE-backed factory recipes; estimate output, facilities, storage, hauling, market-capped value, and payback. Save plans and copy an in-game checklist. | CCP SDE + public ESI + user-entered assumptions |
| **Market Watchlist** | Save items and regions on this device and refresh their market results. | Local storage + public ESI |
| **Ratting Session Log** | Record bounty, time, and kills; review estimated ISK/hour. | Local to this device |
| **Buyback Calculator** | Estimate a payout from a quantity, price, and payout percentage. | User-entered values |
| **Minepire Alliance** | A starting point for Minepire corporation and alliance information. | Static app content |

### Planetary Industry Planner assumptions

PI schematics and facility types are read from
[CCP's EVE Static Data Export](https://sde.evetech.net/tranquility/latest/);
public ESI resolves item names and volumes. The planner stores editable plans
on the device, estimates extractor output from the first-cycle yield entered
by the user, checks recipe inputs against that supply, and estimates factory
capacity, storage visits, hauling, market-capped value, and payback.

These are estimates, not in-game layouts or guaranteed sales. System and
planet labels, extractor survey yields, factory hub, setup extras, and daily
costs are user inputs. Facility selection respects the chosen factory planet
class. The model does not simulate planet CPU/power, links, taxes, skills,
routes, structure bonuses, or actual order fills. SDE catalog data is cached
temporarily in memory; saved plans remain on the device.

### Planned, not available yet

EVE SSO and private character/corporation data, corporation dashboards,
fitting and blueprint calculators, longer-range market analysis, a game
overlay, automatic updates, and signed installers are not implemented. The app
does not access personal or corporation wallets.

The wider EVE tool genre also includes multi-pilot dashboards, corporation
management, star maps and routes, fitting, PI, reactions, and production
planning. Those are future possibilities, not claims about the current public
app. Minepire Desk uses the reference projects for broad product direction
and builds its own Minepire-branded implementation.

## A familiar Minepire look

The interface uses the same deep-navy surfaces, mint highlights, restrained
gold accents, and condensed display typography as
[minepire.online](https://minepire.online/).

<div align="center">

### THE MARKET IS ALWAYS MOVING

<img src="docs/assets/market-pulse.gif" alt="Animated Minepire market pulse chart with an orbital scanner" width="560" />

*Original animated artwork; the app’s market chart uses live public ESI history.*

</div>

<div align="center">

### CARGO SCAN · APPRAISE · BUILD YOUR LIST

<img src="docs/assets/inventory-scanner.gif" alt="Animated cargo scanner sweeping across inventory crates" width="560" />

*Paste a cargo manifest, compare buy and sell estimates, and save a Multibuy list.*

</div>

The banner and animated previews are original project artwork. Regenerate the
GIFs with `python3 scripts/generate-market-pulse.py`.

## Download and run

The latest public release is v0.4.1, an unsigned preview. Build the portable
Windows x64 package from source:

1. Install [Node.js 20 or newer](https://nodejs.org/).
2. Clone this repository and open its folder.
3. Run:

   ```bash
   npm install
   npm run dist:win
   ```

4. Extract `dist/MinepireDesk-0.4.1-win-x64.zip` and run `Minepire Desk.exe`.

In **Inventory Appraiser**, paste one item and quantity per line, choose a
trade region, then select whether you are buying from sell orders or selling
to buy orders. The estimate walks observed order volumes, shows any unmatched
quantity, and flags items when the ESI page cap means the order book is only
partially sampled. Add resolved items to the local shopping list, then copy
that list to paste into EVE Multibuy.

In **Star Map & Intel**, enter exact EVE solar-system names to plot the public
shortest gate route. The map uses ESI system coordinates and shows periodically
updated aggregate ship/pod kills. Set thresholds to highlight route systems,
and compare the origin-to-destination straight-line distance with a selected
light-year range; this does not model ship, fuel, bridge, or cyno constraints.
Checks are manual, not live alerts.

Paste pilot names from the in-game Local list one per line and compare them
with your trusted and watch-listed names. The scan paste is processed locally
and is not sent to ESI or saved. Only the labels you choose to save are kept
in local app storage. Unknown names are neutral, not automatically hostile.

In **Planetary Industry Planner**, select a target product, factory hub and
planet class, then add one extraction colony per P0 resource. Enter the first
cycle yield shown in the in-game extractor survey, program duration, and
storage capacity. The planner calculates recipe batches from the current CCP
SDE and checks whether those colonies can supply the requested output. It
estimates processor counts, compatible facilities, pilot colony capacity,
storage loads, transport volume, market-capped daily value, setup capital, and
payback. Hub and planet names are user labels, not validated locations. Market
history and sampled orders are estimates, not guaranteed fills. Save plans
locally and copy the checklist to use while setting up in-game.

The app is unsigned, so Windows SmartScreen may show a warning. A portable
build is a folder-based app, not an installer. User data is stored separately
in the Windows app data directory.

## For contributors

```bash
npm install
npm start
npm test
```

Public ESI and official SDE requests are made in Electron’s main process. The
renderer can only call narrowly exposed market, history, appraisal, route,
system-activity, SDE-catalog, and item-volume methods through the preload
bridge. Clipboard access is limited to copying local lists and the PI checklist.
No EVE sign-in, wallet permission, remote script, or embedded website is used.

## Privacy and trust

- Public market and system activity comes from EVE’s official ESI.
- No EVE account credentials, personal wallet, or corporation wallet access
  are requested.
- The market watchlist, session log, alert thresholds, and pilot labels stay
  on the local device. Pasted local-scan names are not saved or transmitted.
- This is an independent third-party project, not affiliated with or endorsed
  by CCP hf. EVE Online and related materials are property of CCP hf.
- Product references include [EVE Tools Suite](https://github.com/lacausecrypto/eve-tools-suite)
  and [EVE Retroindustry](https://github.com/EVERetroIndustry/Eve-retroindustry);
  this project has its own code and Minepire branding.

## Source and license

This repository is **public**. There is no `LICENSE` file yet, so the source
is visible but is not currently licensed for public reuse. EVE Online and
related materials remain the property of CCP hf.

## Product roadmap and progress

This roadmap is the progress check for the project: **[x] shipped in the
latest public release**; **[ ] not shipped yet**. Checkboxes track released
features, not work-in-progress or features that are only planned. Update them
when the corresponding work is implemented, tested, and included in a release.
The current scope is Windows desktop; mobile and other desktop platforms are
future work, not supported targets today.

### 0.2.0 · Public-data desktop foundation

- [x] Windows x64 portable preview with the Minepire Desk desktop shell.
- [x] Regional public-ESI market browser and 30-day market history chart.
- [x] Public system activity lookup and ratting activity board.
- [x] Local ratting session log, market watchlist, and buyback calculator.
- [x] Inventory paste parser, sampled-order appraisal, and local Multibuy list.
- [x] Publish the source and unsigned Windows ZIP with a SHA-256 checksum.

### 0.3.0 · Public map and local intel

- [x] Plot a public shortest gate route using ESI system positions and show
  system activity from the public ESI kill feed.
- [x] Compare direct light-year distance with a user-selected range and label
  the result as a straight-line estimate, not a complete capital-ship planner.
- [x] Configure ship/pod-kill thresholds and manually highlight route systems
  that meet them; show source and update time, without claiming real-time or
  private-channel intel.
- [x] Paste local pilot names and compare against locally saved trusted and
  watch-listed labels. Keep the pasted scan in memory only and classify
  unknown pilots neutrally.
- [x] Publish the source and unsigned Windows ZIP with a SHA-256 checksum.

### 0.4.0 · Dashboard and PI planning

- [x] Add a home dashboard that links to existing tools and summarizes only
  data the app actually has; do not imply that pilots or corporations are
  connected.
- [x] Build a planetary-industry (PI) planner with editable pilot capacity,
  systems, planets, products, extractor cycles, facilities, and a chosen hub.
- [x] Show PI assumptions and outputs: estimated production, storage visits,
  hauling needs, setup cost, daily value, and payback. Keep market caps and
  incomplete market coverage visible so thin orders are not presented as
  guaranteed revenue.
- [x] Add saved local plans, editable inputs, and a clear in-game checklist or
  export. Validate calculations with focused tests before presenting totals.
- [x] Publish the source and unsigned Windows ZIP with a SHA-256 checksum.

### 0.4.1 · Reliability patch

- [x] Reject malformed ESI/SDE lookup responses and unsafe setup-cost totals.
- [x] Prevent duplicate extraction colonies on the same pilot's planet.
- [x] Keep market failures from appearing as zero-value quotes and map checklist
  inputs to the correct extraction colony.
- [x] Add focused ESI and PI regression tests and publish the patched build.

### Next · Local fitting and industry calculators

- [ ] Follow with local fitting and industry/blueprint calculators: explicit
  inputs, build-versus-buy estimates, material/reaction costs, and fitting
  statistics. Mark estimates and data freshness rather than implying an
  in-game fit or live character data.

### Account foundation · EVE SSO and pilot dashboard

- [ ] Implement official EVE SSO authorization before adding private character
  data. Request only the scopes required by the feature the player selects.
- [ ] Provide per-pilot access review, token expiry and reauthorization
  handling, logout/revoke controls, and clear connection status.
- [ ] Store tokens using platform-provided secure storage where available;
  never log or expose credentials or tokens to renderer content.
- [ ] Document every requested scope, ESI endpoint, local data category, and
  retention behavior. Keep the app useful when the player declines access.
- [ ] After that foundation, add authorized pilot views for wallets, orders,
  contracts, assets, skills, and net-worth history. Label data by pilot,
  permission, update time, and whether a value is estimated.

### Map, corporation tools, and overlay

**Delivered in v0.3.0**

- [x] Public shortest-route visualization with ESI system coordinates,
  security, and periodic system-kill activity.
- [x] Manual ship/pod-kill thresholds, direct light-year range comparison,
  and locally labeled pasted Local scans.

**Still planned**

- [ ] Expand the route view into a broader navigable star map with regions,
  nearby-system browsing, map navigation, and additional route/jump tools.
  Keep public, user-supplied, and calculated data clearly distinguished.
- [ ] Add corporation dashboards only for characters with the required EVE
  permissions. Keep corporation data separate from personal pilot data and
  explain missing permissions and access failures without silently hiding
  them. This depends on the EVE SSO and secure token-storage foundation above.
- [ ] Evaluate a configurable desktop overlay after map and alert features are
  stable. Keep it as a separate desktop window; do not inspect, read, or modify
  the EVE client process or game files.

### Distribution and platform expansion

- [ ] Improve release installation, update, and recovery flows; investigate
  code signing so Windows users can verify the publisher and see fewer
  SmartScreen warnings.
- [ ] Test and package macOS and Linux desktop builds before calling them
  supported.
- [ ] Design a separate mobile experience for Android and iOS, including
  secure storage and small-screen interaction; do not treat the current
  Electron desktop package as a mobile build.

---

<div align="center">

**MINEPIRE · MPIRC**
*Every load counts. Build your own empire.*

</div>
