# Visual Strategy Graph (VSG)

**English** · [Русский](README.ru.md) · [Español](README.es.md)

**An open format for describing trading strategies as graphs — with a conformance suite.**

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Spec](https://img.shields.io/badge/spec-v1.0-informational.svg)](SPECIFICATION.md)
[![Nodes](https://img.shields.io/badge/node%20kinds-44-success.svg)](docs/nodes.md)
[![Conformance](https://img.shields.io/badge/conformance-22%20checks-brightgreen.svg)](conformance/)
[![Live demo](https://img.shields.io/badge/demo-live%20%C2%B7%20demo%2Fdemo-ff6b6b.svg)](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg)

---

```
        ┌──────────┐    ┌─────────┐    ┌────────────┐    ┌──────────┐
        │  feed    │───▶│  ind    │───▶│   logic    │───▶│  risk    │───▶ exec
        │ quotes   │    │  RSI    │    │ consensus  │    │  guard   │
        └──────────┘    └─────────┘    └────────────┘    └──────────┘
```

A strategy is a **directed graph of typed nodes**. You build it by dragging blocks
onto a canvas; the engine walks the graph in category order and returns one
deterministic decision: `LONG`, `SHORT` or `HOLD`.

![VSG builder — switching presets, nodes and signal update live](docs/assets/builder-demo.gif)

### ▶ [Try it live](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg)

Public demo, no registration. Login: **`demo`** / **`demo`**.
Open the **Builder** tab and drag nodes around.

---

## Why a format, and not just a builder

Visual strategy builders are not new. `Yak0vkaSup/pve` (2024) and
`brick-trader/brick-trader` (2022) both let you assemble a strategy from blocks, and
commercial platforms do rule-based automation at scale.

What none of them publish is a **format**:

| | Visual builder | Open schema | Evaluation contract | Conformance suite | Node taxonomy as a document |
| :- | :-: | :-: | :-: | :-: | :-: |
| PVE (2024) | ✅ | ❌ | ❌ | ❌ | ❌ |
| brick-trader (2022) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Commercial SaaS | ✅ | ❌ | ❌ | ❌ | ❌ |
| **VSG** | reference impl | ✅ | ✅ | ✅ | ✅ |

A graph you build is only yours if you can **save it as data, diff it, review it and
run it elsewhere**. That requires a format, not a screenshot.

VSG also models **derivative-market inputs** that the surveyed builders do not:
funding rate, mark/oracle basis, open interest, L2 order-book imbalance, and news
sentiment — all as first-class nodes alongside classical indicators.

> **Claim:** VSG is the first *open specification* of a strategy-graph format with a
> machine-checkable schema and a conformance suite. It is **not** claimed to be the
> first visual strategy builder. See [§10 of the spec](SPECIFICATION.md#10-relationship-to-prior-work).

---

## What's inside

| Path | What |
| :- | :- |
| [`SPECIFICATION.md`](SPECIFICATION.md) | The normative document: model, evaluation contract, repair rules |
| [`docs/nodes.md`](docs/nodes.md) | All **44 node kinds** with ports and parameter defaults |
| [`schema/strategy-graph.v1.json`](schema/strategy-graph.v1.json) | JSON Schema (draft 2020-12) |
| [`schema/evaluation-contract.v1.json`](schema/evaluation-contract.v1.json) | Machine-readable evaluation rules |
| [`conformance/`](conformance/) | 7 test vectors + zero-dependency runner |
| [`examples/adapter-hyperliquid.ts`](examples/adapter-hyperliquid.ts) | Reference adapter — how to plug in an exchange |
| [`README.ru.md`](README.ru.md) · [`README.es.md`](README.es.md) | Same README in Russian and Spanish |

---

## Quick start

A minimal strategy — RSI mean reversion with a risk block:

```json
{
  "vsg": "1.0",
  "id": "ex-rsi",
  "name": "RSI mean reversion",
  "timeframe": "15m",
  "nodes": [
    { "id": "q",    "kind": "feed_quotes", "params": {} },
    { "id": "rsi",  "kind": "ind_rsi",     "params": { "period": 14, "oversold": 35, "overbought": 65 } },
    { "id": "risk", "kind": "risk_guard",  "params": { "stopLossPct": 1.6, "takeProfitPct": 3.4,
                                                      "positionSizePct": 14, "leverage": 5,
                                                      "maxFundingPct": 0.06 } },
    { "id": "exec", "kind": "exec_order",  "params": { "minScore": 24, "orderType": "Market IOC" } }
  ],
  "edges": [
    { "id": "e1", "fromNode": "q",    "fromPort": "stream", "toNode": "rsi",  "toPort": "in" },
    { "id": "e2", "fromNode": "rsi",  "fromPort": "signal", "toNode": "risk", "toPort": "in" },
    { "id": "e3", "fromNode": "risk", "fromPort": "out",    "toNode": "exec", "toPort": "in" }
  ]
}
```

Evaluate it against a market snapshot:

> **No registry account needed.** The package is served straight from the tagged
> release by jsDelivr, and every file is also fetchable from GitHub:
>
> ```bash
> # JSON Schema — validate a graph anywhere
> curl -O https://cdn.jsdelivr.net/gh/rawa-anm/visual-strategy-graph@v1.0.0/schema/strategy-graph.v1.json
>
> # or vendor the repo
> git clone --branch v1.0.0 https://github.com/rawa-anm/visual-strategy-graph.git
> ```


This repository ships the **format**, not an implementation. You evaluate the graph
with your own engine — the only requirement is that it obeys
[the evaluation contract](schema/evaluation-contract.v1.json). Verify it:

```bash
node conformance/run.mjs --impl ./your-impl.mjs
```

Your module exports `validate(graph)` and `evaluate(graph, snapshot)`; the runner
drives the 7 vectors and reports which check diverged. When all pass, your engine
is conforming.

A reference implementation of exactly this contract runs in the browser at
[hl-demo.rawanga.es](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg)
(login `demo` / `demo`).

Three things to note:

1. **No exchange code in the graph.** Data arrives through an adapter.
2. **Coordinates don't matter.** `x`/`y` are canvas hints; moving a node never changes
   the result — there is a conformance test for exactly that.
3. **Broken graphs are repaired, not rejected.** A risk block left hanging gets spliced
   into the chain and the repair is *reported*, so the user knows.

---

## Connecting your own trading interface

The graph knows nothing about Hyperliquid, Binance or your broker. You supply five
methods and the engine does the rest:

```ts
interface MarketAdapter {
  getCandles(coin: string, timeframe: Timeframe, limit: number): Promise<Candle[]>
  getTicker(coin: string): Promise<Ticker>
  getOrderBook(coin: string): Promise<OrderBook | null>
  getNews(coin: string): Promise<NewsSentiment | null>
  placeOrder(coin: string, side: Side, size: number, opts: OrderOpts): Promise<OrderResult>
}
```

`getOrderBook` and `getNews` may return `null` — dependent nodes degrade to `NEUTRAL`
instead of throwing. Partial data is normal; a conformance vector covers it.

A complete reference implementation is in
[`examples/adapter-hyperliquid.ts`](examples/adapter-hyperliquid.ts). Swapping it for
Bybit, Binance or an internal OMS is a matter of implementing the same five methods.

**Evaluation is pure.** It performs no I/O. `placeOrder` is the only side-effecting
call and it is invoked by *your* application, not by the graph — so your own auth,
limits and kill-switches stay in control.

---

## Run the conformance suite

```bash
node conformance/run.mjs                        # validate the vectors themselves
node conformance/run.mjs --impl ./my-impl.mjs   # test your implementation
```

An implementation is conforming when it exports `validate(graph)` and
`evaluate(graph, snapshot)` and passes every vector. Coverage:

| Vector | Checks |
| :- | :- |
| `schema-invalid` | Malformed graphs are rejected |
| `eval-rsi` | Oversold RSI yields a positive score and `LONG` |
| `eval-consensus` | Three-input consensus aggregates and passes its gate |
| `repair-orphan-risk` | Hanging risk node is spliced and reported |
| `repair-cycles` | Edges leaving `exec_order` are dropped |
| `coordinates-invariance` | Moving nodes changes nothing |
| `degraded-data` | `null` order book and news yield `HOLD`, never throw |

---

## Design decisions worth knowing

**Category order is the evaluation order.** `data → indicator → logic → risk →
execution`. There is no topological sort of user data, because node categories already
encode the pipeline. Simpler, and impossible to get wrong from a UI.

**Confidence has no floor.** An earlier version clamped it to a minimum of 18%, which
let noise reach the 60% entry threshold. Zero signal now means zero confidence —
[spec §8.3](SPECIFICATION.md#83-rationale-the-confidence-floor).

**Repair is semantic, never geometric.** Nodes are reconnected by category, not by
where they sit on the canvas. A user who drags a risk block to the corner still gets a
working filter — and is told the engine wired it in.

**Executing is the host's job.** VSG returns a decision. It never sends an order.

---

## Status

| | |
| :- | :- |
| Spec version | **v1.0.0** (2026-12-10) |
| Node kinds | 44 |
| Conformance vectors | 7 |
| Reference implementation | [deai](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg) |

v1 is frozen for the schema. Node kinds may be added in minor versions; existing
kinds will not change semantics within a major version.

---

## Contributing

Issues and pull requests are welcome, especially:

- **new adapters** (Bybit, Binance, IBKR, your own OMS)
- **conformance vectors** that expose ambiguity in the spec
- **node proposals** with a clear signal definition and parameter ranges

For a new node kind, include: kind name, category, inputs/outputs, params with
defaults and ranges, and the exact `numericValue` formula. Vague proposals are
rejected — the whole point of a spec is that two implementations agree.

---

## Archival record

The specification is deposited in two independent public archives that you do not
control after the fact. Both were captured on **2026-12-10** — that date is the
priority record for this document.

| Archive | Identifier | What it fixes |
| :- | :- | :- |
| Software Heritage | [`swh:1:rev:8a7be369deef988bc380bba4a3acdd74e70893ea`](https://archive.softwareheritage.org/browse/revision/8a7be369deef988bc380bba4a3acdd74e70893ea/) | Full source tree, commit, and history |
| Internet Archive | [snapshot `20261210163158`](https://web.archive.org/web/20261210163158/https://github.com/rawa-anm/visual-strategy-graph) | Rendered README as published that day |
| Internet Archive (live demo) | [snapshot `20261210163240`](https://web.archive.org/web/20261210163240/https://hl-demo.rawanga.es/) | The reference builder running |

Cite the Software Heritage revision id when you need a stable, content-addressed
reference. Cite the GitHub release `v1.0.0` when you need a human-readable one.

---

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

The name **Visual Strategy Graph** and **VSG** are not granted by the license.
You may fork the code freely; please do not present a fork as the official
specification.

---

<p align="center">
  <a href="https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg">
    <b>▶ Open the live builder</b>
  </a>
  <br>
  <sub>demo / demo — no registration</sub>
</p>
