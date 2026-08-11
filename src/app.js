/**
 * Bridge Kit — UI layer.
 *
 * Holds no rules of its own: every number comes from engine.js and every
 * label from the ruleset. Pool state persists to localStorage so a refresh
 * mid-session doesn't lose the table's pools.
 */

import {
  BONUS_DIE_COSTS, MAX_DICE, MOMENTUM_CAP, Outcome, Pools, Task, odds,
} from "./engine.js";
import { getRuleset } from "./rulesets/index.js";

const RULES = getRuleset();
const L = RULES.labels;

const $ = (id) => document.getElementById(id);
const STORE_KEY = "bridgekit.pools.v1";
const SIM_TRIALS = 20000;

// ---------- state ----------

const state = {
  attribute: 9,
  department: 3,
  difficulty: 2,
  focus: false,
  bonusDice: 0,
  complicationRange: 1,
};

const pools = loadPools();
let lastResult = null;
const history = [];

function loadPools() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return new Pools(JSON.parse(raw));
  } catch {
    // Private browsing or storage disabled — run in memory instead.
  }
  return new Pools();
}

function savePools() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(pools));
  } catch {
    // Non-fatal: the session simply won't survive a refresh.
  }
}

// ---------- task construction ----------

function buildTask() {
  return new Task({
    attribute: clamp(state.attribute, 1, 12),
    department: clamp(state.department, 0, 5),
    difficulty: state.difficulty,
    focus: state.focus,
    bonusDice: state.bonusDice,
    complicationRange: state.complicationRange,
  });
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0));
const pct = (n) => `${(n * 100).toFixed(1)}%`;

/** Can this pool reach the difficulty at all, even if every die crits? */
function isImpossible(task) {
  return task.maxPossibleSuccesses < task.difficulty;
}

// ---------- control construction ----------

function buildSegmented(host, values, key, label) {
  host.replaceChildren(...values.map((v) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "seg-btn";
    b.dataset.value = v;
    b.textContent = label ? label(v) : v;
    b.setAttribute("role", "radio");
    b.addEventListener("click", () => {
      state[key] = v;
      // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
    });
    return b;
  }));
}

function buildDiceButtons() {
  const host = $("dice-buy");
  host.replaceChildren(...[0, 1, 2, 3].map((n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "seg-btn";
    b.dataset.value = n;
    b.setAttribute("role", "radio");

    const cost = BONUS_DIE_COSTS.slice(0, n).reduce((a, c) => a + c, 0);
    const abbr = L.playerPool.slice(0, 3).toLowerCase();
    b.innerHTML =
      `${2 + n}d20<span class="sub">${cost ? `${cost} ${abbr}` : "free"}</span>`;

    b.addEventListener("click", () => {
      state.bonusDice = n;
      // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
    });
    return b;
  }));
}

function markSelected(host, value) {
  for (const b of host.children) {
    const on = Number(b.dataset.value) === value;
    b.classList.toggle("on", on);
    b.setAttribute("aria-checked", String(on));
  }
}

// ---------- rendering ----------

function render() {
  const task = buildTask();

  $("target-number").textContent = task.targetNumber;
  $("attribute").value = task.attribute;
  $("department").value = task.department;
  $("focus").checked = state.focus;

  markSelected($("difficulty"), state.difficulty);
  markSelected($("comp-range"), state.complicationRange);
  markSelected($("dice-buy"), state.bonusDice);

  $("comp-hint").textContent = state.complicationRange === 1
    ? "Complications on 20"
    : `Complications on ${task.complicationThreshold}–20`;

  // Dice the table can't currently afford stay clickable but are flagged,
  // because the GM may allow Threat to cover the cost instead.
  for (const b of $("dice-buy").children) {
    const n = Number(b.dataset.value);
    const cost = BONUS_DIE_COSTS.slice(0, n).reduce((a, c) => a + c, 0);
    b.classList.toggle("unaffordable", cost > pools.momentum + pools.threat);
  }

  $("pool-hint").textContent = task.cost
    ? `Costs ${task.cost} ${L.playerPool}, or ${task.cost} added to ${L.gmPool}.`
    : `Base pool. Up to ${MAX_DICE}d20 with purchased dice.`;
  $("roll-count").textContent = task.poolSize;

  renderOdds(task);
  renderPools();
}

function renderOdds(task) {
  const blocked = isImpossible(task);
  const warn = $("impossible");

  if (blocked) {
    warn.hidden = false;
    warn.textContent =
      `Difficulty ${task.difficulty} is out of reach on ${task.poolSize}d20. ` +
      `Even if every die critically succeeded that is only ` +
      `${task.maxPossibleSuccesses} successes. Buy dice, take assistance, ` +
      `or lower the difficulty.`;
  } else {
    warn.hidden = true;
  }

  const o = odds(task, SIM_TRIALS, 1);
  const clean = o.success - o.successAtCost;

  $("odds-pct").textContent = pct(o.success);
  $("odds-pct").style.color =
    o.success > .66 ? "var(--success)"
      : o.success > .33 ? "var(--complicate)"
        : "var(--threat)";

  $("seg-clean").style.width = `${clean * 100}%`;
  $("seg-cost").style.width = `${o.successAtCost * 100}%`;
  $("seg-fail").style.width = `${o.failure * 100}%`;

  $("v-clean").textContent = pct(clean);
  $("v-cost").textContent = pct(o.successAtCost);
  $("v-fail").textContent = pct(o.failure);

  $("v-cost-mom").textContent = task.cost
    ? `${task.cost} ${L.playerPool}` : "free";
  $("v-gain").textContent = o.meanMomentum.toFixed(2);

  // The actual decision at the table: what does one more die buy?
  const row = $("marginal-row");
  if (state.bonusDice < BONUS_DIE_COSTS.length &&
      task.poolSize < MAX_DICE && !blocked) {
    const next = new Task({ ...taskArgs(), bonusDice: state.bonusDice + 1 });
    const gain = odds(next, SIM_TRIALS, 1).success - o.success;
    const price = BONUS_DIE_COSTS[state.bonusDice];
    row.hidden = false;
    $("marginal-label").textContent =
      `Next die (${price} ${L.playerPool}) buys`;
    $("v-marginal").textContent = `+${(gain * 100).toFixed(1)} points`;
  } else {
    row.hidden = true;
  }

  $("roll").disabled = blocked;
}

function taskArgs() {
  return {
    attribute: clamp(state.attribute, 1, 12),
    department: clamp(state.department, 0, 5),
    difficulty: state.difficulty,
    focus: state.focus,
    complicationRange: state.complicationRange,
  };
}

function renderPools() {
  const pips = $("momentum-pips");
  pips.replaceChildren(...Array.from({ length: MOMENTUM_CAP }, (_, i) => {
    const d = document.createElement("span");
    d.className = i < pools.momentum ? "pip on" : "pip";
    return d;
  }));
  pips.setAttribute("aria-label",
    `${pools.momentum} of ${MOMENTUM_CAP} ${L.playerPool}`);
  $("threat-count").textContent = pools.threat;

  for (const b of document.querySelectorAll("[data-adjust]")) {
    const key = b.dataset.adjust;
    const delta = Number(b.dataset.delta);
    b.disabled = delta < 0
      ? pools[key] <= 0
      : key === "momentum" && pools.momentum >= MOMENTUM_CAP;
  }
}

// ---------- rolling ----------

function renderDice(result) {
  const host = $("dice");
  host.replaceChildren(...result.dice.map((d, i) => {
    const el = document.createElement("div");
    const cls = ["die"];
    if (d.critical) cls.push("crit");
    else if (d.successes) cls.push("hit");
    else cls.push("miss");
    if (d.complication) cls.push("comp");
    if (i >= result.poolSize) cls.push("assist");
    el.className = cls.join(" ");

    const tag = d.critical ? "crit ++"
      : d.focused ? "focus ++"
        : d.complication ? "comp"
          : d.successes ? "+" : "—";
    el.innerHTML =
      `<span class="face">${d.face}</span><span class="tag">${tag}</span>`;
    return el;
  }));
}

function verdictHTML(r) {
  const noun = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (r.outcome === Outcome.FAILURE) {
    let s = `<strong class="bad">Failure</strong> — ${noun(r.successes, "success")} against Difficulty ${r.difficulty}.`;
    if (r.complications) s += ` ${noun(r.complications, "complication")}.`;
    return s;
  }
  let s = r.outcome === Outcome.SUCCESS_AT_COST
    ? `<strong class="cost">Success at cost</strong>`
    : `<strong class="ok">Success</strong>`;
  s += ` — ${noun(r.successes, "success")} against Difficulty ${r.difficulty}.`;
  if (r.momentum) s += ` ${r.momentum} ${L.playerPool} to spend or bank.`;
  if (r.complications) s += ` ${noun(r.complications, "complication")}.`;
  return s;
}

function roll() {
  const task = buildTask();
  const r = task.resolve();
  lastResult = r;

  $("result-empty").hidden = true;
  $("result-body").hidden = false;
  renderDice(r);
  $("verdict").innerHTML = verdictHTML(r);

  const bank = $("bank");
  bank.hidden = !r.momentum;
  $("bank-n").textContent = r.momentum;

  $("take-threat").hidden = !r.complications;

  history.unshift({
    faces: r.dice.map((d) => d.face),
    tn: r.targetNumber,
    difficulty: r.difficulty,
    outcome: r.outcome,
  });
  history.length = Math.min(history.length, 8);
  renderHistory();
}

function renderHistory() {
  $("history").replaceChildren(...history.map((h) => {
    const li = document.createElement("li");
    li.innerHTML =
      `<b>${h.faces.join(" ")}</b> vs TN ${h.tn}, D${h.difficulty} → ${h.outcome}`;
    return li;
  }));
}

// ---------- wiring ----------

buildSegmented($("difficulty"), [0, 1, 2, 3, 4, 5], "difficulty", (v) => `D${v}`);
buildSegmented($("comp-range"), [1, 2, 3, 4, 5], "complicationRange");
buildDiceButtons();

for (const id of ["attribute", "department"]) {
  $(id).addEventListener("input", (e) => {
    state[id] = e.target.value;
    // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
  });
}

$("focus").addEventListener("change", (e) => {
  state.focus = e.target.checked;
  // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
});

$("roll").addEventListener("click", roll);

$("bank").addEventListener("click", () => {
  if (!lastResult) return;
  pools.bank(lastResult.momentum);
  savePools();
  $("bank").hidden = true;
  // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
});

$("take-threat").addEventListener("click", () => {
  pools.addThreat(1, "complication");
  savePools();
  $("take-threat").hidden = true;
  // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
});

for (const b of document.querySelectorAll("[data-adjust]")) {
  b.addEventListener("click", () => {
    const key = b.dataset.adjust;
    const delta = Number(b.dataset.delta);
    if (key === "momentum") {
      delta > 0 ? pools.bank(1) : pools.spendMomentum(1);
    } else {
      delta > 0 ? pools.addThreat(1, "manual") : pools.spendThreat(1);
    }
    savePools();
    // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
  });
}

$("end-scene").addEventListener("click", () => {
  pools.endScene();
  savePools();
  // Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
});

// Static labels come from the ruleset so the vocabulary lives in one file.
$("lbl-player-pool").textContent = L.playerPool;
$("lbl-gm-pool").textContent = L.gmPool;
$("lbl-stat-a").textContent = L.statA;
$("lbl-stat-b").textContent = L.statB;
$("lbl-focus").textContent = `Applicable ${L.focus.toLowerCase()}`;
$("lbl-focus-hint").textContent = L.focusHint;
$("lbl-gain").textContent = `${L.playerPool} returned, on average`;
$("bank-label").textContent = L.playerPool;
$("take-threat").textContent = `Add 1 ${L.gmPool}`;

render();
