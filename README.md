# Minepire Desk

Minepire Desk is a Windows companion app for EVE Online pilots. It provides
market tracking, buyback calculations, ratting-session logs, alliance
information, and lifetime activation management.

## Safety

- The app does not collect or store EVE account credentials.
- Wallet, corporation API, and personal transaction credentials are never
  requested or bundled.
- Activation payments are verified only through a separately controlled
  Minepire service and Contracts wallet Division 6.
- Remote content is disabled in the desktop shell. No remote scripts or
  website frames run inside the app.
- All local data is stored only on the user's device.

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

Create a Windows installer:

```bash
npm run dist:win
```

The unsigned application can be installed for testing. For release, the
Windows executable should be signed with an organization-owned certificate.
