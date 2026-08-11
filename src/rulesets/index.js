/**
 * Ruleset registry.
 *
 * Bridge Kit targets Star Trek Adventures 2nd Edition, and sta2e.json holds
 * every constant and label in one place rather than scattering magic numbers
 * through the engine.
 *
 * The other 2d20 games share this resolution procedure but differ in their
 * constants and vocabulary. Supporting one properly means owning the book and
 * checking every value, so the intended route is a fork: swap the JSON, verify
 * against your own copy, rename. Nothing in engine.js needs to change.
 */

import sta2e from "./sta2e.json" with { type: "json" };

export const RULESETS = { sta2e };
export const DEFAULT_RULESET = "sta2e";

export function getRuleset(id = DEFAULT_RULESET) {
  const rs = RULESETS[id];
  if (!rs) throw new Error(`unknown ruleset: ${id}`);
  return rs;
}
