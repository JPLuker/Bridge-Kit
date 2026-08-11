# Bridge Kit

A task console for **Star Trek Adventures 2nd Edition**. Set a target number,
weigh what an extra die is worth, roll, and track Momentum and Threat.

Runs entirely in the browser. No server, no accounts, no uploads.

**[Live site →](https://jpluker.github.io/Bridge-Kit/)** · [Roadmap](ROADMAP.md)

Unofficial and unaffiliated. Star Trek Adventures is published by Modiphius
Entertainment; this project isn't connected to them and isn't endorsed by them.

---

## What this is

The core loop is a wager: you know your target number, and you decide how
much of a shrinking shared resource to spend buying dice. This tool makes that
wager legible. The odds band updates live as you change the pool, and the
ledger shows what the next die actually costs against what it actually buys.

It also refuses rolls that can't succeed. A base 2d20 pool tops out at four
successes even if both dice crit, so Difficulty 5 is unreachable — the console
says so rather than letting you roll a guaranteed failure.

Implemented: target numbers, focus doubling, natural-1 criticals, complication
ranges 1–5, escalating bonus die costs, the 5d20 cap, difficulty 0–5, excess
successes into Momentum, the group Momentum cap with scene-end drain, Threat
persistence, and NPC Momentum-to-Threat conversion.

## What this is not

**This repository contains no game content.** No rules text, no talents, no
species, no starships, no setting material, no art, no trademarks. It
implements procedure — the arithmetic of resolving a task — which is not
copyrightable subject matter. Everything expressive stays in the books, which
you should buy.

There is no bundled data file, and `.gitignore` is configured to keep it that
way. Naming the game it's compatible with is just describing what the tool
fits, which is normal and honest.

## Content, if you add any

`tools/extract_structure.py` can parse a PDF you own into a structural outline
for your own reference. If you use it:

- The output belongs on your machine, not in this repository.
- `.gitignore` already excludes `*.pdf`, `content/`, `extracted/`, and
  `*.content.json`. Don't override it.
- Don't publish, share, or redistribute anything it produces.

The tool reads structure from font geometry, driven by a layout profile in
`tools/profiles/`. Point it at a different profile for a different book.

```bash
pip install pymupdf
python3 tools/extract_structure.py yourbook.pdf tools/profiles/sta2e_quickstart.json --outline
```

## Development

```bash
npm test          # verify the JS engine against the Python reference
npm run serve     # http://localhost:8080
```

There is no build step. `index.html` loads ES modules directly, which is why
it deploys to Pages unchanged.

### The two engines

`src/engine.js` is the shipping implementation. It's a port of a Python
reference engine, and `test/vectors.json` holds 80 fixed-dice cases generated
from that reference. `npm test` replays all 80 through the JavaScript and
compares field by field, so the port can't silently drift. CI runs it before
every deploy.

If you change a rule, change it in both and regenerate the vectors.

## Deploying

Push to `main`. The workflow in `.github/workflows/pages.yml` runs the parity
test and publishes on success.

One-time setup: **Settings → Pages → Source → GitHub Actions**.

## Layout

```
index.html              markup
src/engine.js           2d20 mechanics — no UI, no content, no constants
src/rulesets/sta2e.json every STA 2e constant and label, in one place
src/app.js              UI wiring
src/style.css           styles
test/verify.mjs         parity check against the reference vectors
test/vectors.json       80 fixed-dice cases
tools/                  PDF structure extractor (optional, local only)
```

Constants live in `src/rulesets/sta2e.json` rather than scattered through the
code, and every value in it was read from the rules text rather than recalled.

## Roadmap

See [ROADMAP.md](ROADMAP.md). Next up: assistance dice, Determination, and
Momentum spends as buttons rather than mental arithmetic.

### On shared pools

Pool state currently lives in `localStorage`, so each person has their own copy
and the GM is the source of truth. That's deliberate. Static hosting has no
server to hold shared state, and in practice a GM calling out "Momentum's at
four" works fine.

If it stops working, `Pools` is isolated enough to swap for a peer-to-peer or
hosted implementation without touching the engine or the UI. Note that a static
site can't hold secrets — any key in the bundle is public — so anything hosted
needs to be designed for that.

## Other 2d20 games

They share this resolution procedure but differ in constants and vocabulary.
Supporting one honestly means owning the book and verifying every value against
it, so the intended route is a fork: swap `src/rulesets/sta2e.json`, verify,
rename. `src/engine.js` doesn't change.

## License

Code is MIT — see `LICENSE`. The license covers this source only and grants no
rights in any game, its text, or its trademarks.
