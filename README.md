# Provably Fair Dice

Provably fair dice is a game where you can recompute every roll yourself. The server publishes a SHA-256 commitment to a secret seed, you add your own seed, and each roll is the HMAC-SHA256 of both with a bet counter, reduced to a number from 0.00 to 99.99.

This repository is a small browser dice game played with practice credits, a verifier page that rebuilds a roll from the server seed, client seed and nonce, and [math.md](math.md), which derives the payout and the house edge. There is no real money and no build step.

![Provably fair dice: two dice above a roll-under track from 0 to 100 and a grid of 32 digest bytes](assets/banner.webp)

18+. Dice is a game of chance, and every bet carries a negative expected value. The demo here uses play credits only. If you gamble elsewhere, set limits you can afford and stop when it stops being fun.

Last updated 16 December 2026.

## Roll formula

For bet number `nonce` under a seed pair:

```
digest = HMAC-SHA256(key = serverSeed, message = clientSeed + ":" + nonce + ":0")
n      = first four digest bytes as a big-endian integer
roll   = floor(n * N / 2^32)         shown with two decimals
```

`N` is 10,000 for rolls from 0.00 to 99.99 and 10,001 for rolls from 0.00 to 100.00. Games differ here, and the game and the verifier let you switch. With the same seeds the two give the same roll, or one hundredth more.

| Range | Outcomes | Roll under 50.00 wins on | Chance |
|---|---|---|---|
| 0.00 to 99.99 | 10,000 | 5,000 rolls | 50% |
| 0.00 to 100.00 | 10,001 | 5,000 rolls | 49.995% |

The commitment is `SHA-256(serverSeed)`. Because it is published before you pick the client seed, the server cannot change its seed after seeing yours, and because you pick the client seed, the server cannot know in advance what the rolls will be.

## Payout and house edge

The multiplier is `(1 - edge) * N / wins`, rounded down to four decimals. A 1% edge pays 1.98x on a 50% chance and 9.9x on 10%, and the expected return is 99 credits per 100 staked whatever the target.

| Range | Roll under | Chance | Multiplier | Real edge |
|---|---|---|---|---|
| 0.00 to 99.99 | 50.00 | 50.0000% | 1.9800 | 1.0000% |
| 0.00 to 99.99 | 10.00 | 10.0000% | 9.9000 | 1.0000% |
| 0.00 to 100.00 | 50.00 | 49.9950% | 1.9801 | 1.0049% |
| 0.00 to 100.00 | 10.00 | 9.9990% | 9.9009 | 1.0009% |

A site that draws from 10,001 outcomes but keeps a flat 1.98x at 50.00 returns 98.9901%, an edge of 1.0099%. The full derivation, the rounding rule and the 98% cap on win chance are in [math.md](math.md). For other targets and edges use the [dice odds calculator](https://labelgeneraltypify.github.io/provably-fair-guide/dice-odds-calculator/?utm_source=github&utm_medium=readme&utm_campaign=LabelGeneralTypify).

## Play the demo

Open `index.html` through any static server (ES modules do not load from a `file://` address):

```bash
git clone https://github.com/LabelGeneralTypify/provably-fair-dice.git
cd provably-fair-dice
python3 -m http.server 8080
```

Then go to `http://localhost:8080/`. The page generates a random server seed in your browser and shows its SHA-256 commitment. Set the client seed, pick roll under or over, a target, a range and an edge, and roll. The nonce goes up by one with each bet, and the balance starts at 1,000 credits. "Reveal server seed and start a new pair" prints the old seed and builds a link into the verifier with the last roll filled in.

With GitHub Pages enabled on the `main` branch, the same files are served at `https://labelgeneraltypify.github.io/provably-fair-dice/`.

## Verify a roll

`verify.html` takes a server seed, a client seed and a nonce, then prints the message, the HMAC, the first four bytes as a number and the roll. Three optional checks sit beside it: the SHA-256 commitment, the roll the site reported, and a bet (direction, target, edge) to see whether it won and what it paid.

A worked case you can type in:

| Field | Value |
|---|---|
| Server seed | `demo-server-seed` |
| Client seed | `demo-client` |
| Nonce | `0` |
| Commitment | `66eee71c64df159e2676b96e4fb069ba27a2915c095218d041c38950fd2882ce` |
| Roll, 10,000 outcomes | 97.78 |
| Roll, 10,001 outcomes | 97.79 |

If a site hashes a different message, decodes the seed from hex or starts the nonce at 1, its rolls will not match here even when the site is honest. Use the verifier on a site only after checking that the site's own documentation describes this layout. How a roll is derived and how to think about the game is written up in the [dice gambling guide](https://labelgeneraltypify.github.io/provably-fair-guide/dice-gambling/?utm_source=github&utm_medium=readme&utm_campaign=LabelGeneralTypify).

## Tests

```bash
npm test
```

Node 20 or newer, no dependencies. The suite has 11 tests, all passing:

- HMAC-SHA256 against the RFC 4231 test cases 1, 2, 3, 4, 6 and 7 (case 5 is a truncated output and is skipped)
- SHA-256 of the empty string and of `abc`
- the message layout, against Node's own `crypto` module
- roll mapping at the ends of the 32-bit range, on both ranges
- 200 nonces on both ranges against an independent BigInt computation
- 20,000 rolls spread over 10 equal buckets
- win counts for roll under and roll over
- the multiplier and the return for 10,000 and 10,001 outcomes
- target parsing and bet validation

`npm run table` prints the payout tables above and the worked example.

## Files

| Path | What it is |
|---|---|
| `index.html`, `js/game.js` | the demo game |
| `verify.html`, `js/verify.js` | the verifier |
| `js/dice.mjs` | seed to roll, win count, multiplier, return; shared by pages and tests |
| `math.md` | payout and house edge derivation |
| `test/` | unit tests and the RFC 4231 vectors |
| `tools/table.mjs` | prints the tables |

## FAQ

### What is provably fair dice?
Dice where each roll comes from HMAC-SHA256 of a server seed whose hash was published first, a client seed you choose, and a nonce. After the server seed is revealed, anyone can recompute every roll.

### How do I verify a dice roll?
Take the revealed server seed, your client seed and the nonce of the bet, rebuild the message `clientSeed:nonce:0`, compute HMAC-SHA256 and map the first four bytes to a roll. `verify.html` does this in your browser. First check that SHA-256 of the server seed equals the commitment you were shown.

### What is the house edge in dice?
It is the share of each stake the game keeps on average, and it equals one minus the expected return. A 1% edge returns 99 per 100 staked in the long run, at every target. It says nothing about the next bet.

### Is 0.00 to 99.99 the same as 0.00 to 100.00?
No. The first has 10,000 outcomes and the second has 10,001, so a 50.00 target wins 50% on the first and 49.995% on the second. Read the game's rules to see which one it uses.

### Does a provably fair game mean I will win?
No. Verifiability shows the rolls were not changed after the fact. The house edge still applies to every bet.

## Sources

- RFC 4231, test cases for HMAC-SHA-256: [rfc-editor.org/rfc/rfc4231](https://www.rfc-editor.org/rfc/rfc4231)
- MDN, [SubtleCrypto.sign()](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign), the call that computes the HMAC in the browser

## License

MIT, see `LICENSE`.
