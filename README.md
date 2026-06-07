# ⚽ Panini Stamp Swap

A tiny, **no-backend** web app for collectors of Panini-style sticker albums.
Track which stickers you have, mark your doubles, and **share your swap list as a
QR code**. When a friend scans your QR (with any phone camera) the app opens and
instantly shows a two-way swap match against *their* album.

> Works fully offline. No account, no server, no tracking — your collection is
> stored only in your own browser.

## How it works

The album is organised by **national team**, each with its own **player
stickers** (just like a real World Cup album). Every sticker has one of three
states:

| State | Meaning |
|-------|---------|
| 🔴 **Need** | You're missing it |
| 🟢 **Got it** | You have exactly one |
| 🟡 **Double** | You have a spare to swap |

Tap a player to cycle through the states. Each team shows its own completion
count, and a search box filters by player or country. Your progress saves
automatically.

### The teams & players

The checklist lives in [`data.js`](data.js) — a curated **starter** set of World
Cup nations and well-known internationals (it is *not* the official licensed
sticker list). Edit the teams and players however you like; as long as two
people use the same dataset (same `id` and order), their swaps line up. Matches
are shown by player name, e.g. *“🇦🇷 Lionel Messi”*.

### Sharing via QR

The **Share QR** tab encodes your whole list (your name, the album size, your
*needs* and your *doubles*) into a compact, URL-safe string and renders it as a
QR code. The QR simply points back to this same app with your data in the URL
fragment (`…/index.html#m=…`), so:

1. You show your QR (or send the link / a downloaded PNG).
2. A friend scans it — their phone opens the app.
3. The app reads your list from the link and compares it with **their** saved
   collection.

### The match

On the **Swap Match** tab the app computes both directions:

- **They can give you** — their doubles that are on your need list.
- **You can give them** — your doubles that are on their need list.

When both directions have entries, you get a *“straight swaps possible”* banner.

## Running it

It's just static files — open `index.html` in a browser, or serve the folder:

```bash
npx http-server -p 8099
# then visit http://127.0.0.1:8099
```

### Deploy to GitHub Pages

Push these files to your repo and enable **Settings → Pages → Deploy from
branch**. Because the QR encodes `location.origin + location.pathname`, the
generated links and QR codes automatically point at your Pages URL, so friends'
scans open the live app.

## The QR encoder

There are **no third-party dependencies** — `qrcode.js` is a self-contained QR
Code encoder (byte mode, versions 1–15, all four error-correction levels)
implementing ISO/IEC 18004: Reed–Solomon error correction over GF(256),
function-pattern placement, all 8 data masks with penalty scoring, and BCH
format/version information.

## Tests

```bash
npm test          # QR encoder verification (pure Node, no browser)
npm run test:e2e  # full browser flow (needs a server on :8099 + Playwright)
```

The encoder is verified by independent invariants rather than a third-party
decoder (which isn't available offline):

- error-correction block tables cross-checked against the codeword-count tables,
- Reed–Solomon output proven divisible by its generator polynomial,
- BCH format strings matched against the canonical 32-entry reference table,
- a full **encode → matrix → re-read** round-trip that recovers the exact
  codeword stream, validating placement, masking and reserved-area handling.

## Files

| File | Purpose |
|------|---------|
| `index.html` | App shell and layout |
| `styles.css` | Styling (mobile-first, dark) |
| `app.js` | Collection state, payload codec, matching, QR rendering |
| `data.js` | World Cup album checklist (teams + players) — editable |
| `qrcode.js` | Dependency-free QR Code encoder |
| `test/` | Encoder + end-to-end tests |
