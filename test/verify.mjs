import { readFileSync } from "node:fs";
import { Task } from "../src/engine.js";

const vectors = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url)));
const snake = { bonus_dice: "bonusDice", granted_dice: "grantedDice",
                complication_range: "complicationRange" };

let pass = 0, fail = 0;
for (const [i, v] of vectors.entries()) {
  const cfg = {};
  for (const [k, val] of Object.entries(v.config)) cfg[snake[k] ?? k] = val;
  const got = new Task(cfg).resolve({ faces: v.faces });
  const diffs = Object.entries(v.expect)
    .filter(([k, want]) => got[k] !== want)
    .map(([k, want]) => `${k}: py=${want} js=${got[k]}`);
  if (diffs.length) { fail++; console.log(`✗ vector ${i}  ${diffs.join(", ")}`); }
  else pass++;
}
console.log(`\n${pass} matched, ${fail} mismatched (${vectors.length} vectors)`);
process.exit(fail ? 1 : 0);
