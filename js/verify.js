import * as d from "./dice.mjs";

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
for (const [k, id] of [["server", "server"], ["client", "client"], ["nonce", "nonce"], ["range", "range"], ["commitment", "commitment"], ["roll", "reported"]]) {
  if (q.has(k)) $(id).value = q.get(k);
}

function line(text, cls) {
  const p = document.createElement("div");
  if (cls) p.className = cls;
  p.textContent = text;
  $("lines").append(p);
}

async function check() {
  $("lines").textContent = "";
  const server = $("server").value, client = $("client").value, range = $("range").value;
  const nonce = Number($("nonce").value);
  if (!server || !Number.isInteger(nonce) || nonce < 0) { $("rollOut").textContent = "–"; line("Enter the server seed, the client seed and a whole nonce from 0.", "bad"); return; }
  const r = await d.roll(server, client, nonce, range);
  $("rollOut").textContent = d.formatRoll(r.roll);
  line(`message   ${client}:${nonce}:0`);
  line(`HMAC      ${r.digestHex}`);
  line(`first 4 bytes ${r.digestHex.slice(0, 8)} = ${r.n}`);
  line(`roll      floor(${r.n} x ${d.RANGES[range].outcomes} / 2^32) = ${r.roll}  ->  ${d.formatRoll(r.roll)}`);
  const commitment = $("commitment").value.trim().toLowerCase();
  if (commitment) {
    const ok = (await d.sha256Hex(server)) === commitment;
    line(ok ? "Commitment matches SHA-256(server seed)." : "Commitment does NOT match SHA-256(server seed).", ok ? "ok" : "bad");
  }
  const rep = $("reported").value.trim();
  if (rep) {
    const v = d.parseHundredths(rep);
    const ok = v === r.roll;
    line(ok ? `Reported roll ${rep} matches.` : `Reported roll ${rep} does NOT match the recomputed ${d.formatRoll(r.roll)}.`, ok ? "ok" : "bad");
  }
  const mode = $("mode").value;
  if (mode) {
    const t = d.parseHundredths($("target").value);
    const edge = d.parseHundredths($("edge").value);
    if (t === null || edge === null || !d.validBet(mode, t, range)) { line("Bet not checked: the target is empty, malformed, or leaves a win chance outside 0.01% to 98%.", "bad"); return; }
    const wins = d.winningOutcomes(mode, t, range);
    const units = d.multiplierUnits(wins, edge, range);
    const win = d.isWin(mode, t, r.roll);
    line(`bet ${mode} ${d.formatRoll(t)}: ${wins} of ${d.RANGES[range].outcomes} rolls win, pays ${d.formatMultiplier(units)}x, ${win ? "WIN" : "LOSS"}`, win ? "ok" : "bad");
  }
}

$("check").addEventListener("click", check);
if (q.has("server")) check();
