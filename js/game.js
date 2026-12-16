import * as d from "./dice.mjs";

const $ = (id) => document.getElementById(id);
let serverSeed, nonce = 0, balance = 1000, past = [];

const randomSeed = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function newPair() {
  serverSeed = randomSeed();
  nonce = 0;
  past = [];
  $("commit").textContent = await d.sha256Hex(serverSeed);
  $("nonce").textContent = nonce;
  $("rows").innerHTML = "";
}

function currentBet() {
  const t = d.parseHundredths($("target").value);
  const mode = $("mode").value, range = $("range").value, edge = Number($("edge").value);
  const stake = Math.floor(Number($("stake").value));
  if (t === null || t > 10000) return { error: "Enter a target between 0.00 and 100.00." };
  if (!d.validBet(mode, t, range)) return { error: "That target leaves a win chance below 0.01% or above 98%. Move it." };
  if (!(stake >= 1) || stake > balance) return { error: "Stake must be between 1 and your balance." };
  const wins = d.winningOutcomes(mode, t, range);
  const units = d.multiplierUnits(wins, edge, range);
  return { t, mode, range, edge, stake, wins, units };
}

function refresh() {
  const b = currentBet();
  $("error").textContent = b.error ?? "";
  $("go").disabled = !!b.error;
  if (b.error) { $("summary").textContent = ""; return; }
  const N = d.RANGES[b.range].outcomes;
  $("summary").textContent = `win chance ${(b.wins / N * 100).toFixed(4)}% · pays ${d.formatMultiplier(b.units)}x · wins on ${b.wins} of ${N} rolls`;
  const z = $("winzone");
  const from = b.mode === "under" ? 0 : b.t + 1, to = b.mode === "under" ? b.t : N;
  z.style.left = (from / N * 100) + "%"; z.style.width = ((to - from) / N * 100) + "%";
  $("marker").style.left = (b.t / N * 100) + "%";
}

async function go() {
  const b = currentBet();
  if (b.error) return;
  const client = $("client").value;
  const r = await d.roll(serverSeed, client, nonce, b.range);
  const win = d.isWin(b.mode, b.t, r.roll);
  const net = win ? Math.floor(b.stake * b.units / 10000) - b.stake : -b.stake;
  balance += net;
  $("balance").textContent = balance;
  $("rollOut").textContent = d.formatRoll(r.roll);
  $("rollOut").className = "roll " + (win ? "win" : "lose");
  $("verdict").textContent = win ? `Win: ${d.formatRoll(r.roll)} is ${b.mode} ${d.formatRoll(b.t)}.` : `Loss: ${d.formatRoll(r.roll)} is not ${b.mode} ${d.formatRoll(b.t)}.`;
  const tr = document.createElement("tr");
  tr.innerHTML = `<td class="n">${nonce}</td><td>${b.mode} ${d.formatRoll(b.t)}</td><td class="n">${d.formatRoll(r.roll)}</td><td class="n">${d.formatMultiplier(b.units)}</td><td class="n ${win ? "ok" : "bad"}">${net > 0 ? "+" : ""}${net}</td>`;
  $("rows").prepend(tr);
  past.push({ nonce, range: b.range, roll: d.formatRoll(r.roll) });
  nonce++;
  $("nonce").textContent = nonce;
  if (balance < 1) { $("error").textContent = "Out of credits. Reset to keep playing."; $("go").disabled = true; }
  else refresh();
}

async function rotate() {
  const old = serverSeed, client = $("client").value, last = past[past.length - 1];
  const q = new URLSearchParams({ server: old, client, nonce: String(last ? last.nonce : 0), range: last ? last.range : $("range").value, commitment: $("commit").textContent });
  if (last) q.set("roll", last.roll);
  $("revealed").innerHTML = "";
  const p = document.createElement("div");
  p.className = "out";
  p.textContent = `Revealed server seed: ${old}`;
  $("revealed").append(p);
  $("vlink").href = "verify.html?" + q;
  await newPair();
}

$("go").addEventListener("click", go);
$("rotate").addEventListener("click", rotate);
$("reset").addEventListener("click", () => { balance = 1000; $("balance").textContent = balance; refresh(); });
for (const id of ["mode", "target", "range", "edge", "stake"]) $(id).addEventListener("input", refresh);
await newPair();
refresh();
