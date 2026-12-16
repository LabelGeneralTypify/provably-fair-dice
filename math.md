# Dice math: roll, payout and house edge

Everything in the game follows from one integer, the roll, and one formula, the multiplier. This file derives both and shows where the two roll ranges part ways.

## From digest to roll

The server commits to a secret server seed by publishing its SHA-256 hash. For bet number `nonce` it computes

```
digest = HMAC-SHA256(key = serverSeed, message = clientSeed + ":" + nonce + ":0")
n      = first four digest bytes read as a big-endian integer, 0 <= n <= 2^32 - 1
roll   = floor(n * N / 2^32)
```

`N` is the number of outcomes and `roll` is counted in hundredths, so `roll = 4950` is shown as 49.50.

| Range | N | Rolls | Shown as | Chance of each roll |
|---|---|---|---|---|
| 0.00 to 99.99 | 10,000 | 0 to 9,999 | 0.00 to 99.99 | 1/10,000 |
| 0.00 to 100.00 | 10,001 | 0 to 10,000 | 0.00 to 100.00 | 1/10,001 |

Both ranges use the same `n`, so the same seeds give the same roll on 99.99 and either the same value or one hundredth more on 100.00 (the fixed example below shows 97.78 against 97.79). The integer product `n * N` stays below 2^53, which keeps the arithmetic exact even in a JavaScript number.

`n` is not perfectly uniform over `N` outcomes, because 2^32 is not a multiple of 10,000 or 10,001. 7,296 of the 10,000 rolls come up 429,497 times out of 2^32 inputs and the other 2,704 come up 429,496 times. On 10,001 outcomes the split is 7,843 rolls with 429,454 and 2,158 with 429,453. Either way one roll leads another by about 2.3 in a million, which is invisible next to a 1% edge.

## Win chance

A bet is a target `t` in hundredths and a direction. The roll wins when:

| Bet | Winning rolls | Wins `W` | Win chance |
|---|---|---|---|
| Roll under `t` | 0 to t - 1 | `t` | `t / N` |
| Roll over `t` | t + 1 to N - 1 | `N - 1 - t` | `(N - 1 - t) / N` |

Roll exactly equal to the target loses in both directions. Under 50.00 on 10,000 outcomes wins on 5,000 rolls, a clean 50%. Under 50.00 on 10,001 outcomes also wins on 5,000 rolls, but that is 5,000 of 10,001, or 49.995%. Roll over 50.00 on 10,001 outcomes wins on 5,000 rolls too (50.01 to 100.00), so on that range the two directions are symmetric and neither favors the player.

The game accepts targets that leave between 1 and 9,800 winning rolls, a chance from 0.01% to about 98%. Above that the multiplier falls toward 1 and rounding starts to matter.

## Payout

A fair bet returns the stake divided by the win chance. A bet with a house edge `e` pays `(1 - e)` of that:

```
multiplier = (1 - e) * N / W
```

The game works in integers. With the edge `e` given in basis points (100 = 1%) and the multiplier counted in units of 0.0001, rounded down:

```
multiplier_units = floor((10000 - e) * N / W)
```

Rounding down is the only place the game can add to the edge beyond the setting. The returned amount on a won bet is `floor(stake * multiplier_units / 10000)` credits.

## House edge

The expected return of a bet is the win chance times the multiplier:

```
return = (W / N) * (multiplier_units / 10000)
edge   = 1 - return
```

Without rounding this is exactly `1 - e` for every target, so the edge does not depend on the target. No target is luckier than another. With rounding down to four decimals the real edge sits a hair above the setting. These numbers come from `npm run table`:

| Range | Roll under | Wins | Chance | Multiplier | Return | Edge |
|---|---|---|---|---|---|---|
| 0.00 to 99.99 | 98.00 | 9,800 | 98.0000% | 1.0102 | 98.9996% | 1.0004% |
| 0.00 to 99.99 | 50.00 | 5,000 | 50.0000% | 1.9800 | 99.0000% | 1.0000% |
| 0.00 to 99.99 | 49.50 | 4,950 | 49.5000% | 2.0000 | 99.0000% | 1.0000% |
| 0.00 to 99.99 | 10.00 | 1,000 | 10.0000% | 9.9000 | 99.0000% | 1.0000% |
| 0.00 to 99.99 | 0.01 | 1 | 0.0100% | 9,900.0000 | 99.0000% | 1.0000% |
| 0.00 to 100.00 | 98.00 | 9,800 | 97.9902% | 1.0103 | 98.9995% | 1.0005% |
| 0.00 to 100.00 | 50.00 | 5,000 | 49.9950% | 1.9801 | 98.9951% | 1.0049% |
| 0.00 to 100.00 | 49.50 | 4,950 | 49.4951% | 2.0002 | 99.0000% | 1.0000% |
| 0.00 to 100.00 | 10.00 | 1,000 | 9.9990% | 9.9009 | 98.9991% | 1.0009% |
| 0.00 to 100.00 | 0.01 | 1 | 0.0100% | 9,900.9900 | 99.0000% | 1.0000% |

This game derives the multiplier from the true win chance, so its edge stays at the setting on both ranges. A site that keeps the rounded 10,000-outcome multiplier while drawing from 10,001 outcomes does not. The 50.00 bet at a flat 1.98x then returns 5,000 / 10,001 * 1.98 = 0.989901, an edge of 1.0099% instead of 1%. The difference is 0.0099 points, about one cent per hundred dollars staked, and it only shows up in a long record of bets. It is the reason to read which range a game uses before comparing two payout tables.

## What the edge means over many bets

The expected loss after `k` bets of size `s` is `k * s * edge`. A 1% edge costs on average 10 credits across 1,000 bets of 1 credit. Single results vary far more than that. A bet with chance `p` and multiplier `m` has a standard deviation of roughly `s * m * sqrt(p * (1 - p))`, so a 1% chance bet at 99x swings by about 9.85 stakes on each roll. The edge describes the average over a very large number of bets and says nothing about the next one.

## Fixed example

| Input | Value |
|---|---|
| Server seed | `demo-server-seed` |
| Commitment, SHA-256 | `66eee71c64df159e2676b96e4fb069ba27a2915c095218d041c38950fd2882ce` |
| Client seed | `demo-client` |
| Nonce | 0 |
| HMAC-SHA256 | `fa51838b7ce3e85a8588736cd8e0363c18e68709f67adc017162302f59f5ec50` |
| First four bytes | `fa51838b` = 4,199,646,091 |
| Roll on 10,000 outcomes | floor(4,199,646,091 * 10,000 / 2^32) = 9,778, shown as 97.78 |
| Roll on 10,001 outcomes | floor(4,199,646,091 * 10,001 / 2^32) = 9,779, shown as 97.79 |

Run `npm run table` to print this example with nonces 0 to 4.

## Where a real site may differ

This repository uses one common layout. A particular site may use a different message (`nonce:clientSeed`, a nonce starting at 1), decode the server seed from hex, take the number from a different part of the digest, reject and redraw values instead of scaling them, or draw from 10,001 outcomes. Each of those gives different rolls from the same seeds. The verifier here only confirms a site's results when the site publishes this exact layout.

## References

- RFC 4231, test vectors for HMAC-SHA-256: https://www.rfc-editor.org/rfc/rfc4231
- MDN, `SubtleCrypto.sign()`, the HMAC call used by the browser code: https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign
