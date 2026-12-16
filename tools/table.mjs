// Prints the payout and house edge tables used in README.md and math.md.
import * as d from "../js/dice.mjs";

const pct = (x) => (x * 100).toFixed(4) + "%";
const fixed = [5000, 9000, 1000, 100];
for (const range of ["99.99", "100.00"]) {
  console.log(`\nRange 0.00 to ${range} (${d.RANGES[range].outcomes} outcomes), edge setting 1%`);
  console.log("roll under | wins | chance     | multiplier | return     | real edge");
  for (const t of [9800, 5000, 4950, 1000, 100, 1]) {
    const w = d.winningOutcomes("under", t, range);
    const u = d.multiplierUnits(w, 100, range);
    const rtp = d.returnToPlayer(w, u, range);
    console.log(
      `${d.formatRoll(t).padStart(10)} | ${String(w).padStart(4)} | ${pct(w / d.RANGES[range].outcomes).padStart(10)} | ${d.formatMultiplier(u).padStart(10)} | ${pct(rtp).padStart(10)} | ${pct(1 - rtp)}`
    );
  }
}

console.log("\nSeed pair demo-server / demo-client, range 0.00 to 99.99 and 0.00 to 100.00");
const commitment = await d.sha256Hex("demo-server-seed");
console.log("commitment", commitment);
for (let nonce = 0; nonce < 5; nonce++) {
  const a = await d.roll("demo-server-seed", "demo-client", nonce, "99.99");
  const b = await d.roll("demo-server-seed", "demo-client", nonce, "100.00");
  console.log(`nonce ${nonce}  n=${a.n}  roll ${d.formatRoll(a.roll)} | ${d.formatRoll(b.roll)}  digest ${a.digestHex.slice(0, 16)}...`);
}
