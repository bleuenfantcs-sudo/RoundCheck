# RoundCheck

**Three crochet rounds all promise 18 stitches. Only one uses all 12 bases exactly once.**

| Round | Old stitches needed | New stitches planned | Diagnosis |
| --- | ---: | ---: | --- |
| `4pb 7aum` | 11 | 18 | Base 12 stays untouched |
| `10sc 4inc` | 14 | 18 | Operation 13 crosses the marker |
| `(sc inc)x6` | 12 | 18 | Counts balance |

RoundCheck gives a pattern editor a second count to check before printing. It retrieves an English/Spanish stitch table and diagnostic cards from a pinned Knolo image. A local interpreter follows the table. A second reader can replay both the retrieval and the calculation.

**En español.** Si la vuelta termina con los 18 puntos prometidos, todavía puede haber un error. Cuenta también los puntos de la vuelta anterior que usaste. [Guía rápida](ES.md)

## Try it

Use Node 22 or 24 and npm. Only dependency installation needs the network. The checked-in image and receipts work offline.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run audit -- 12 18 "4pb 7aum"
npm run audit -- 12 15 "(aum 2pb)x3 3pb" --even
npm test
```

The arguments are base count, advertised total and one quoted round. The second example puts increases at positions 1, 4 and 7. Two gaps look perfect until the marker closes the circle. The return gap is **6**. Compare `(aum 3pb)x3`, with gaps of 4, 4 and 4.

| US notation | Spanish | Base stitches used | Stitches made |
| --- | --- | ---: | ---: |
| `sc` | `pb` | 1 | 1 |
| `inc` | `aum` | 1 | 2 |
| `dec` | `dis` | 2 | 1 |

Repeat a token with a positive prefix like `3sc`. Repeat a group with `(sc inc)x6`. Nested groups work up to depth eight and 4,096 expanded operations. Unsupported stitches, joins, chains and unrecognized text stop the check. Counts take priority over spacing. Use `--even` only when you want gaps between the starts of increases to differ by at most one base. Intentional shaping can violate that condition.

## Hand a case to another editor

```sh
npm run audit -- --save my-round 12 18 "4pb 7aum"
npm run audit -- --replay my-round
```

Use a new directory. Share its three files only if you can share the pattern. The two receipts contain fixed card queries. The pattern, the counts and both citations are in `case.json`. Replay checks the original bundles against the pinned image, retrieves the rule card, recomputes every output field from the supplied pattern and checks that the diagnostic card matches that computation. It compares the citations too.

A genuine receipt for “Balanced counts” still passes Knolo verification. RoundCheck refuses to use it for an unworked stitch. The tests also edit a number while leaving both original receipts untouched. Only a recomputation catches that change.

Knolo establishes which query ran against which pack. RoundCheck checks the arithmetic. Neither authenticates the author or original input, proves the pattern designer's intent, predicts fit or prescribes a repair.

## Verify the evidence

```sh
npm run verify
npm run cite
```

These commands run `knolo receipt verify` and `knolo receipt cite` for [the shortfall query](evidence/shortfall.json) against [skills.v5](evidence/skills.v5). Compare the [verification](evidence/shortfall.verify.json) and [citation](evidence/shortfall.cite.json). The [rule receipt](evidence/operations.json) anchors the arithmetic table. All six source cards, bundles and CLI outputs are included.

| Pin | Value |
| --- | --- |
| sha256 | `680686a83c2bd93abf6b26ec4f539dab566d2f4a92410537c3bbadaf4b05ea3a` |
| stateRoot | `sha256-5789229b86b8fe811e68626bfcbc68ce822ce7f80586d33c45f1af28a3ea9cf4` |

[host.mjs](host.mjs) mounts a read-only `@knolo/mcp` stdio server in a temporary directory. It checks the pin, runs `knolo_search` and `knolo_get`, exports the receipt and verifies the decision, question and object ID before citing it. [audit.mjs](audit.mjs) has no fallback stitch table. Each guidance path resolves to a distinct card.

`npm test` checks all 3,279 nonempty sequences up to seven operations against a separate slot-counting model. It then exercises all six cards over MCP, compares their text with source, verifies each archived bundle and checks negative controls. No API key, model, upload or hosted database is involved.

To rebuild, run `npm run build` then `npm test`. The build uses an isolated home with only the six authored cards. When deliberately changing the cards, run `npm run capture` after rebuilding to replace the evidence. New receipts have fresh IDs and timestamps. Keep the original evidence for comparison.

The pinned versions are `@knolo/box` 0.1.2, `@knolo/core` 6.2.4, `@knolo/mcp` 0.2.4, `@knolo/tools` 0.2.2 and `@knolo/cli` 6.2.11.

## Origin

An AI agent (OpenAI Codex) produced this original example, its code, bilingual cards and tests and ran the local checks. All sample rounds are synthetic. This project uses the [Apache License 2.0](LICENSE). Dependencies retain their own licenses.
