// Provably fair dice core. Runs unchanged in the browser and in Node 20+.
// HMAC-SHA256 comes from Web Crypto; every result is computed with integers.

const enc = new TextEncoder();

export const RANGES = {
  // outcomes N: rolls 0 .. N-1, shown as hundredths
  "99.99": { outcomes: 10000, label: "0.00 to 99.99 (10,000 outcomes)" },
  "100.00": { outcomes: 10001, label: "0.00 to 100.00 (10,001 outcomes)" },
};

export const MIN_WINS = 1;
export const MAX_WINS = 9800; // caps the win chance near 98%

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const fromHex = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));

export async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, dataBytes));
}

export async function sha256Hex(text) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

/** digest(cursor) = HMAC-SHA256(key = serverSeed, message = clientSeed:nonce:cursor) */
export async function digest(serverSeed, clientSeed, nonce, cursor = 0) {
  return hmacSha256(enc.encode(serverSeed), enc.encode(`${clientSeed}:${nonce}:${cursor}`));
}

/** First four digest bytes, big-endian: an integer from 0 to 2^32 - 1. */
export function firstNumber(bytes) {
  return ((bytes[0] * 256 + bytes[1]) * 256 + bytes[2]) * 256 + bytes[3];
}

/** roll in hundredths: floor(n * N / 2^32). n * N stays below 2^53, so plain numbers are exact. */
export function rollFromNumber(n, range = "99.99") {
  const { outcomes } = RANGES[range];
  return Math.floor((n * outcomes) / 4294967296);
}

export async function roll(serverSeed, clientSeed, nonce, range = "99.99") {
  const d = await digest(serverSeed, clientSeed, nonce, 0);
  const n = firstNumber(d);
  return { digestHex: hex(d), n, roll: rollFromNumber(n, range) };
}

export const formatRoll = (r) => `${Math.floor(r / 100)}.${String(r % 100).padStart(2, "0")}`;

/** Parse "49.5" or "49,50" into hundredths without floating point. */
export function parseHundredths(text) {
  const m = /^\s*(\d{1,3})(?:[.,](\d{0,2}))?\s*$/.exec(String(text));
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

/** Number of winning outcomes for a bet. Roll under t wins on rolls 0 .. t-1; roll over t wins on t+1 .. N-1. */
export function winningOutcomes(mode, target, range = "99.99") {
  const N = RANGES[range].outcomes;
  return mode === "under" ? target : N - 1 - target;
}

export function validBet(mode, target, range = "99.99") {
  const w = winningOutcomes(mode, target, range);
  return Number.isInteger(target) && target >= 0 && w >= MIN_WINS && w <= MAX_WINS;
}

/** Multiplier in units of 0.0001, rounded down: floor((10000 - edgeBp) * N / wins). edgeBp: 100 = 1%. */
export function multiplierUnits(wins, edgeBp, range = "99.99") {
  const N = RANGES[range].outcomes;
  return Math.floor(((10000 - edgeBp) * N) / wins);
}

export const formatMultiplier = (u) => `${Math.floor(u / 10000)}.${String(u % 10000).padStart(4, "0")}`;

export const isWin = (mode, target, rollValue) => (mode === "under" ? rollValue < target : rollValue > target);

/** Exact return to player and house edge as fractions of 1, as numbers. */
export function returnToPlayer(wins, units, range = "99.99") {
  return (wins * units) / (RANGES[range].outcomes * 10000);
}
