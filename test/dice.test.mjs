import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import * as d from "../js/dice.mjs";

const rfc = JSON.parse(readFileSync(new URL("./rfc4231.json", import.meta.url)));
const hexOf = (u8) => Buffer.from(u8).toString("hex");

test("HMAC-SHA256 matches the RFC 4231 test cases 1, 2, 3, 4, 6 and 7", async () => {
  for (const v of rfc) {
    const out = await d.hmacSha256(d.fromHex(v.keyHex), d.fromHex(v.dataHex));
    assert.equal(hexOf(out), v.hmacSha256, `case ${v.case}`);
  }
  assert.deepEqual(rfc.map((v) => v.case), [1, 2, 3, 4, 6, 7]);
});

test("SHA-256 of the empty string and of abc", async () => {
  assert.equal(await d.sha256Hex(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(await d.sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("digest uses the message clientSeed:nonce:cursor", async () => {
  const got = await d.digest("server", "client", 7, 0);
  const want = createHmac("sha256", "server").update("client:7:0").digest("hex");
  assert.equal(hexOf(got), want);
});

test("roll mapping at the edges of the 32-bit number", () => {
  assert.equal(d.rollFromNumber(0, "99.99"), 0);
  assert.equal(d.rollFromNumber(4294967295, "99.99"), 9999);
  assert.equal(d.rollFromNumber(4294967295, "100.00"), 10000);
  assert.equal(d.rollFromNumber(2147483648, "99.99"), 5000);
  assert.equal(d.rollFromNumber(2147483647, "99.99"), 4999);
  assert.equal(d.formatRoll(9999), "99.99");
  assert.equal(d.formatRoll(5), "0.05");
  assert.equal(d.formatRoll(10000), "100.00");
});

test("roll equals the independent Node computation for 200 nonces, both ranges", async () => {
  for (let nonce = 0; nonce < 200; nonce++) {
    const h = createHmac("sha256", "s3rv3r").update(`c1ient:${nonce}:0`).digest();
    const n = h.readUInt32BE(0);
    for (const range of ["99.99", "100.00"]) {
      const N = BigInt(d.RANGES[range].outcomes);
      const want = Number((BigInt(n) * N) >> 32n);
      const got = await d.roll("s3rv3r", "c1ient", nonce, range);
      assert.equal(got.roll, want);
      assert.equal(got.n, n);
    }
  }
});

test("rolls are close to uniform over 0..9999 (20,000 nonces, 10 buckets)", async () => {
  const buckets = new Array(10).fill(0);
  for (let nonce = 0; nonce < 20000; nonce++) buckets[Math.floor((await d.roll("seed", "client", nonce)).roll / 1000)]++;
  for (const b of buckets) assert.ok(b > 1800 && b < 2200, `bucket ${b}`);
});

test("win counts: roll under and roll over, both ranges", () => {
  assert.equal(d.winningOutcomes("under", 5000, "99.99"), 5000);
  assert.equal(d.winningOutcomes("under", 5000, "100.00"), 5000);
  assert.equal(d.winningOutcomes("over", 4999, "99.99"), 5000);
  assert.equal(d.winningOutcomes("over", 5000, "99.99"), 4999);
  assert.equal(d.winningOutcomes("over", 5000, "100.00"), 5000);
});

test("multiplier: 1% edge pays 2x at 50% on 10,000 outcomes", () => {
  assert.equal(d.formatMultiplier(d.multiplierUnits(5000, 100, "99.99")), "1.9800");
  assert.equal(d.formatMultiplier(d.multiplierUnits(4950, 100, "99.99")), "2.0000");
  assert.equal(d.formatMultiplier(d.multiplierUnits(1000, 100, "99.99")), "9.9000");
  assert.equal(d.formatMultiplier(d.multiplierUnits(1, 100, "99.99")), "9900.0000");
});

test("multiplier on 10,001 outcomes: the extra roll costs the player a little", () => {
  const u = d.multiplierUnits(5000, 100, "100.00");
  assert.equal(d.formatMultiplier(u), "1.9801");
  const rtp = d.returnToPlayer(5000, u, "100.00");
  assert.ok(Math.abs(rtp - 0.989951) < 1e-6, String(rtp));
  // the same bet on 10,000 outcomes returns exactly 0.99
  assert.equal(d.returnToPlayer(5000, d.multiplierUnits(5000, 100, "99.99"), "99.99"), 0.99);
});

test("return to player never exceeds 1 - edge, and is within 1/wins of it", () => {
  for (const range of ["99.99", "100.00"]) {
    for (const wins of [1, 7, 100, 2500, 4950, 5000, 9800]) {
      const u = d.multiplierUnits(wins, 100, range);
      const rtp = d.returnToPlayer(wins, u, range);
      assert.ok(rtp <= 0.99 + 1e-12);
      assert.ok(rtp > 0.99 - 1e-4 * wins / d.RANGES[range].outcomes - 1e-12);
    }
  }
});

test("bet validation and parsing", () => {
  assert.equal(d.parseHundredths("49.5"), 4950);
  assert.equal(d.parseHundredths("49,05"), 4905);
  assert.equal(d.parseHundredths("50"), 5000);
  assert.equal(d.parseHundredths("abc"), null);
  assert.ok(d.validBet("under", 5000));
  assert.ok(!d.validBet("under", 9801));
  assert.ok(!d.validBet("under", 0));
  assert.ok(d.validBet("over", 5000));
  assert.ok(!d.validBet("over", 9999));
  assert.ok(d.isWin("under", 5000, 4999) && !d.isWin("under", 5000, 5000));
  assert.ok(d.isWin("over", 5000, 5001) && !d.isWin("over", 5000, 5000));
});
