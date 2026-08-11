/**
 * 2d20 task resolution engine.
 *
 * Implements the resolution procedure shared across the 2d20 system.
 * Game-specific constants and vocabulary live in src/rulesets/ — this
 * file has no knowledge of any particular game.
 *
 * Contains only mechanics (uncopyrightable procedure): no rulebook text,
 * lore, talents, or species data. Safe to publish.
 */

import { getRuleset } from "./rulesets/index.js";

/* Convenience re-exports for the default ruleset. Prefer reading these
   off a ruleset object when writing ruleset-agnostic code. */
const D = getRuleset().constants;
export const MAX_DICE = D.maxDice;
export const BASE_DICE = D.baseDice;
export const MAX_COMPLICATION_RANGE = D.maxComplicationRange;
export const MOMENTUM_CAP = D.playerPoolCap;
export const BONUS_DIE_COSTS = D.bonusDieCosts;

export const Outcome = Object.freeze({
  SUCCESS: "success",
  SUCCESS_AT_COST: "success at cost",
  FAILURE: "failure",
});

const d20 = (rng) => Math.floor(rng() * 20) + 1;

/**
 * Deterministic PRNG (mulberry32) so a session can be replayed or shared
 * by seed. Math.random gives no such guarantee.
 */
export function seeded(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Task {
  constructor({
    attribute,
    department,
    difficulty = 1,
    focus = false,
    bonusDice = 0,
    grantedDice = 0,
    complicationRange = null,
    assist = null,
    ruleset = undefined,
  }) {
    const rs = typeof ruleset === "string" || ruleset === undefined
      ? getRuleset(ruleset) : ruleset;
    const c = rs.constants;

    Object.assign(this, {
      attribute, department, difficulty, focus,
      bonusDice, grantedDice, assist,
      complicationRange: complicationRange ?? c.baseComplicationRange,
      ruleset: rs,
    });

    const [dLo, dHi] = rs.ranges.difficulty;
    if (difficulty < dLo || difficulty > dHi) {
      throw new RangeError(`difficulty must be ${dLo}–${dHi}`);
    }
    if (this.complicationRange < 1 ||
        this.complicationRange > c.maxComplicationRange) {
      throw new RangeError(
        `complication range must be 1–${c.maxComplicationRange}`);
    }
    if (bonusDice < 0 || bonusDice > c.bonusDieCosts.length) {
      throw new RangeError(
        `can purchase at most ${c.bonusDieCosts.length} bonus dice`);
    }
    if (this.poolSize > c.maxDice) {
      throw new RangeError(
        `pool of ${this.poolSize} exceeds the ${c.maxDice}d20 cap`);
    }
  }

  get constants() { return this.ruleset.constants; }
  get labels() { return this.ruleset.labels; }

  get targetNumber() {
    return this.attribute + this.department;
  }

  get poolSize() {
    return this.constants.baseDice + this.bonusDice + this.grantedDice;
  }

  /** Momentum or Threat spent on the purchased dice. */
  get cost() {
    return this.constants.bonusDieCosts
      .slice(0, this.bonusDice).reduce((a, b) => a + b, 0);
  }

  get complicationThreshold() {
    return 21 - this.complicationRange;
  }

  /**
   * Highest difficulty this pool could possibly beat, assuming every die
   * crits. Surfacing this lets the UI warn before an impossible attempt.
   */
  get maxPossibleSuccesses() {
    const per = Math.max(this.constants.criticalSuccesses,
                         this.focus ? this.constants.focusSuccesses : 1);
    return (this.poolSize + (this.assist ? 1 : 0)) * per;
  }

  score(face) {
    const c = this.constants;
    const critical = face === c.criticalOn;
    const focused = this.focus && !critical && face <= this.department;
    let successes = 0;
    if (critical) successes = c.criticalSuccesses;
    else if (focused) successes = c.focusSuccesses;
    else if (face <= this.targetNumber) successes = 1;
    return {
      face,
      successes,
      critical,
      focused,
      complication: face >= this.complicationThreshold,
    };
  }

  /** Roll and resolve. Pass `faces` to replay a fixed set of dice. */
  resolve({ rng = Math.random, faces = null } = {}) {
    if (faces === null) {
      faces = Array.from({ length: this.poolSize }, () => d20(rng));
    } else if (faces.length !== this.poolSize) {
      throw new RangeError(
        `expected ${this.poolSize} faces, got ${faces.length}`);
    }

    const dice = faces.map((f) => this.score(f));

    // An assisting character rolls one die against their own stats.
    if (this.assist) dice.push(this.assist.score(d20(rng)));

    const successes = dice.reduce((n, d) => n + d.successes, 0);
    const complications = dice.filter((d) => d.complication).length;

    let momentum = 0;
    let outcome;
    if (successes >= this.difficulty) {
      momentum = Math.min(successes - this.difficulty,
                          this.constants.playerPoolCap ?? Infinity);
      outcome = complications ? Outcome.SUCCESS_AT_COST : Outcome.SUCCESS;
    } else {
      outcome = Outcome.FAILURE;
    }

    return {
      dice,
      difficulty: this.difficulty,
      successes,
      complications,
      momentum,
      outcome,
      targetNumber: this.targetNumber,
      cost: this.cost,
      poolSize: this.poolSize,
      succeeded: outcome !== Outcome.FAILURE,
    };
  }
}

/**
 * The shared player pool and the gamemaster's pool. Named Momentum and
 * Threat in Star Trek Adventures; other 2d20 games use other labels, which
 * come from the ruleset rather than being baked in here.
 */
export class Pools {
  constructor({ momentum = 0, threat = 0, ruleset = undefined } = {}) {
    this.momentum = momentum;
    this.threat = threat;
    this.ruleset = typeof ruleset === "string" || ruleset === undefined
      ? getRuleset(ruleset) : ruleset;
    this.log = [];
  }

  get cap() { return this.ruleset.constants.playerPoolCap ?? Infinity; }

  /** Save leftover Momentum. Overflow past the cap is lost. */
  bank(amount) {
    const before = this.momentum;
    this.momentum = Math.min(this.momentum + amount, this.cap);
    const gained = this.momentum - before;
    if (amount > gained) {
      this.log.push(`${amount - gained} Momentum lost to the cap`);
    }
    return gained;
  }

  spendMomentum(amount) {
    if (amount > this.momentum) {
      throw new RangeError(
        `cannot spend ${amount}; pool holds ${this.momentum}`);
    }
    this.momentum -= amount;
  }

  spendThreat(amount) {
    if (amount > this.threat) {
      throw new RangeError(
        `cannot spend ${amount}; Threat holds ${this.threat}`);
    }
    this.threat -= amount;
  }

  addThreat(amount, reason = "") {
    this.threat += amount;
    this.log.push(`+${amount} Threat${reason ? ` (${reason})` : ""}`);
  }

  /** An NPC converting spare Momentum into the Threat pool, 1:1. */
  momentumToThreat(amount) {
    this.spendMomentum(amount);
    this.addThreat(amount, "NPC Momentum");
  }

  /**
   * Scene change. Whether each pool survives is a ruleset decision: in
   * STA the group pool drains and Threat persists.
   */
  endScene() {
    const c = this.ruleset.constants;
    if (!c.playerPoolPersistsBetweenScenes) {
      if (this.momentum) {
        this.log.push(
          `${this.momentum} ${this.ruleset.labels.playerPool} lost at scene end`);
      }
      this.momentum = 0;
    }
    if (!c.gmPoolPersistsBetweenScenes) this.threat = 0;
  }

  toJSON() {
    return { momentum: this.momentum, threat: this.threat };
  }
}

/** Monte-Carlo the outcome distribution for a task configuration. */
export function odds(task, trials = 50000, seed = 0) {
  const rng = seeded(seed);
  let wins = 0, costs = 0, comps = 0, momentum = 0;
  for (let i = 0; i < trials; i++) {
    const r = task.resolve({ rng });
    if (r.succeeded) { wins++; momentum += r.momentum; }
    if (r.outcome === Outcome.SUCCESS_AT_COST) costs++;
    comps += r.complications;
  }
  return {
    success: wins / trials,
    successAtCost: costs / trials,
    failure: 1 - wins / trials,
    meanMomentum: momentum / trials,
    meanComplications: comps / trials,
  };
}
