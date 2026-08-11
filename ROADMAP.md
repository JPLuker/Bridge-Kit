# Roadmap

Bridge Kit is a table tool for **Star Trek Adventures 2nd Edition**. It aims to
be the thing that's open on a laptop during a session — not a rules reference,
not a character builder, not a virtual tabletop.

Scope discipline is the point. Each phase should be usable at a real session
before the next one starts.

---

## Ground rules

These don't change between phases.

**No publisher content ships in this repository.** Not talents, not species,
not starships, not setting material, not art. The code implements procedure,
which isn't copyrightable. Everything expressive stays in the books.

**Anything parsed from a PDF stays on the machine that parsed it.**
`.gitignore` enforces this. Don't override it.

**Every constant gets verified against the rules text before it ships.** Not
recalled, not inferred from a wiki — read. `src/rulesets/sta2e.json` is the
single place they live, and anything unverified is marked as such.

**The engine stays UI-free and the UI stays rules-free.** The parity test
between the JavaScript and the Python reference is what keeps the engine
honest; it runs in CI before every deploy.

---

## Phase 0 — Task console ✅

Shipped.

- Target number from Attribute + Department, focus doubling, natural-1
  criticals
- Complication ranges 1–5, escalating 1/2/3 bonus die costs, the 5d20 cap
- Difficulty 0–5, excess successes into Momentum
- Live odds with the marginal value of the next die
- Impossible-difficulty detection — the roll is blocked, not silently lost
- Momentum pool with cap and scene-end drain, persistent Threat
- 80-vector parity test against the Python reference

## Phase 1 — Finish the roll

The console currently models one character rolling alone, which isn't how the
game plays.

- **Assistance in the UI.** The engine already scores a helper's die on their
  own Attribute + Department; it just has no controls.
- **Determination.** Spend 1 to add a die that counts as a natural 1, plus the
  other spends. Needs a per-character track, so it depends on Phase 2.
- **Momentum spends as buttons**, not mental arithmetic — bonus dice, extra
  information, create a trait, and the rest, each deducting correctly.
- **Threat spends for the GM**, mirroring the above.

## Phase 2 — Characters

Local only. No accounts, no sync.

- Six attributes, six departments, focuses, values, stress and its Fitness cap
- Character switching, so the GM can roll for NPCs without retyping stats
- Import and export as JSON, so a player can hand the GM their file
- Rolls pull from the selected character instead of manual entry

## Phase 3 — Extended tasks

The subsystem most worth automating, because it's the one tables track badly on
paper: work track, magnitude, breakthroughs, and progress across attempts.

## Phase 4 — Reference

The part that touches the books, and the part to be most careful with.

- Finish `tools/extract_structure.py`. Known defects: numeric infographic
  labels parse as headings, artist credits parse as headings, pull-quotes parse
  as headings. Fix against the core rulebook, not the quickstart — the
  quickstart's structures aren't representative.
- Parse in-browser with pdf.js so the file never leaves the device.
- Store in IndexedDB, per user, never committed.
- Search and lookup during play.

Blocked until the core rulebook is available to test against. The quickstart
has no talents, species, or starship entries, which is precisely the content
this phase exists to handle.

## Phase 5 — Shared pools, maybe

Momentum and Threat are genuinely shared, but static hosting has no server.

Current answer: `localStorage` per device, GM is the source of truth. That is
how most tables already work and it may be the permanent answer.

If it isn't, `Pools` is isolated enough to swap for a peer-to-peer or hosted
implementation without touching the engine or UI. Note that a static site can't
hold secrets — any key in the bundle is public.

Not starting this until the single-device version has been used at several
sessions and found wanting.

---

## Explicitly out of scope

- **A virtual tabletop.** Maps, tokens, and grids are a different product.
- **A character builder** with full lifepath and talent selection. That needs
  the whole content database and is where fan tools usually attract attention.
- **Other 2d20 games.** They share the resolution procedure but differ in
  constants and vocabulary, and supporting one honestly means owning the book
  and verifying every value. The route is a fork: swap
  `src/rulesets/sta2e.json`, verify against your own copy, rename. The engine
  doesn't change.
- **Hosting anyone else's book.** Ever.
