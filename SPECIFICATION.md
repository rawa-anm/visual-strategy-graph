# Visual Strategy Graph (VSG) — Specification v1.0

**Status:** Draft for public review
**Version:** 1.0.0
**Date:** 2026-12-10
**Editors:** Andrei Maltsev (Rawanga)
**License:** Apache-2.0 (this document), CC BY 4.0 (accompanying paper)

---

## Abstract

VSG is a format for describing a trading strategy as a **directed graph of typed nodes**.
A strategy is built visually — by dragging nodes onto a canvas and connecting their ports —
and evaluated deterministically by a reference engine.

The format is deliberately narrow: it describes *what to compute and in which order*, not
how to draw it and not which exchange to trade on. Exchange access, data retrieval and
order routing are supplied by an **adapter**, which is outside the scope of this
specification.

This document is normative. `schema/strategy-graph.v1.json` is the machine-checkable
companion. `conformance/` contains vectors that an implementation must pass to claim
compliance.

---

## 1. Motivation

Existing visual strategy builders publish *code*, not *format*. A graph built in one
product cannot be opened in another, diffed, versioned, or audited. Every product
re-invents the same concepts — indicator node, logic gate, risk block, execution node —
with incompatible naming and semantics.

VSG fixes the concepts and their evaluation order so that:

- a strategy can be serialised, stored, diffed and reviewed as data;
- the same graph yields the same signal in any conforming implementation;
- a UI, a backtester, a live executor and an auditor can share one representation.

VSG is **not** a strategy language and not a DSL. There are no expressions, variables,
loops or user functions. A VSG graph is a pure dataflow network.

---

## 2. Core model

### 2.1 Graph

```
Graph := {
  vsg:         "1.0"
  id:          string
  name:        string
  description?: string
  timeframe:   "1m" | "5m" | "15m" | "1h" | "4h"
  coin?:       string          // hint only; NOT part of the logic
  nodes:       Node[]          // 1..64
  edges:       Edge[]          // 0..256
  meta?:       object
}
```

`timeframe` is part of the strategy logic: indicators compute on candles of that period.
`coin` is **not**. A strategy is pool-agnostic by design — it applies to whatever
instrument the host passes in at evaluation time. This mirrors how the reference
implementation rotates through a user-selected pool of instruments.

### 2.2 Node

```
Node := {
  id:      string      // ^[A-Za-z0-9_-]{1,48}$, unique within graph
  kind:    NodeKind    // one of the 44 kinds in §4
  params:  object      // kind-specific, see §4 and schema defaults
  x?:      number      // canvas hint — MUST NOT affect evaluation
  y?:      number      // canvas hint — MUST NOT affect evaluation
  title?:  string      // user label, presentation only
}
```

**Normative:** `x` and `y` are decoration. Two graphs that differ only in coordinates
MUST evaluate to the same result. An implementation that uses coordinates to decide
evaluation order is non-conforming.

### 2.3 Edge

```
Edge := {
  id:        string
  fromNode:  string
  fromPort:  string
  toNode:    string
  toPort:    string
}
```

Port names are normative per kind (§4). An edge whose `fromNode` or `toNode` does not
exist is invalid and MUST be dropped before evaluation (§6).

---

## 3. Node taxonomy

Nodes belong to exactly one of five categories, and **category determines evaluation
order**:

| # | Category | Role | Typical count |
| -: | :- | :- | -: |
| 1 | `data` | Sources of market state | 1–3 |
| 2 | `indicator` | Pure functions of candles | 1–12 |
| 3 | `logic` | Combine upstream signals | 0–4 |
| 4 | `risk` | SL/TP, size, leverage, trailing | 0–2 |
| 5 | `execution` | Terminal; emits the final action | 1 |

The distribution across the 44 kinds is: **6 data, 31 indicator, 4 logic, 2 risk,
1 execution**. The complete table with ports and parameters is
[`docs/nodes.md`](docs/nodes.md) — it is normative and MUST be implemented in full.

---

## 4. Evaluation contract

### 4.1 Order

Evaluation is a single pass over nodes sorted by category rank
(`data=1, indicator=2, logic=3, risk=4, execution=5`). Within a category, order is
irrelevant because nodes do not read siblings' state directly — they read their
**incoming edges only**.

For a node `n`, its inputs are:

```
inputs(n) = [ state[e.fromNode] for e in edges where e.toNode == n.id ]
```

A node whose upstream node has not been evaluated yet receives no input. Implementations
SHOULD therefore sort by category, which guarantees upstream-first evaluation for any
acyclic graph built through the UI.

### 4.2 Node output record

Every evaluated node produces:

| Field | Type | Meaning |
| :- | :- | :- |
| `numericValue` | number | −100..+100. Negative = bearish, positive = bullish |
| `signal` | `LONG` \| `SHORT` \| `NEUTRAL` | Stance derived from `numericValue` |
| `triggered` | boolean | The node's own gate condition |
| `displayValue` | string | Human-readable label for the UI |

`signal` derivation:

```
signal = numericValue >= +T ? LONG
       : numericValue <= -T ? SHORT
       : NEUTRAL
```

where `T` is the node's stance threshold (`18` by default; per-kind overrides in §4.4).

### 4.3 Final action and score

```
finalScore  = clamp(round(state[exec_node].numericValue), -100, 100)
finalAction = state[exec_node].signal        // LONG | SHORT | NEUTRAL→HOLD
```

`execution` nodes are terminal: an edge **from** an execution node is invalid and MUST
be dropped (§6).

### 4.4 Confidence

```
confidence = clamp(
               round( abs(finalScore) * 0.9
                      + (passedRules / max(totalRules, 1)) * 32 ),
               0, 96 )
```

There is **no floor**. A zero score yields zero confidence. This is normative: a
floor was found in practice to let noise cross the entry threshold (see §8.3).

`totalRules` counts the human-readable rules the graph emitted; `passedRules` counts
those whose condition held.

### 4.5 Entry gate

An implementation decides whether to act on a signal using the `minScore` parameter of
the execution node. The reference default is **24**. Conformance vectors assume this
value unless the vector specifies otherwise.

---

## 5. Risk semantics

Risk nodes sit between logic and execution. They do not flip the direction; they
annotate the decision:

| Parameter | Meaning |
| :- | :- |
| `stopLossPct` | Stop distance as % of entry |
| `takeProfitPct` | Target distance as % of entry |
| `positionSizePct` | Share of equity committed |
| `leverage` | Requested leverage (adapter may clamp) |
| `maxFundingPct` | Reject entry if hourly funding exceeds this |

Trailing (`risk_trailing`) supports two modes:

- `percent` — ratchet by `trailPct` after moving `activationPct` in favour;
- `donchian` — ratchet to the `donchianPeriod`-bar extreme.

Trailing state is **not** part of the graph. It is runtime state owned by the executor,
because it depends on the position, not on the strategy definition.

---

## 6. Graph repair

A user dragging nodes will produce broken chains: a risk node left hanging, an edge to
a deleted node, a logic node with no connections. The format therefore requires
repair before evaluation, and requires **repair to be reported**:

```
repair :: Graph -> { graph: Graph, added: Edge[], rescued: string[], dropped: string[] }
```

Normative rules, applied in order:

1. Drop edges referencing non-existent nodes.
2. Drop **all** edges outgoing from any `execution` node (prevents cycles).
3. If an execution node has no incoming edge, attach it to the nearest semantic
   predecessor present in the graph (risk → logic → indicator → data).
4. A risk node with neither incoming nor outgoing edges is **spliced** into the chain
   immediately before execution.
5. A risk node with incoming but no outgoing edge is attached to execution.
6. An orphan logic node is spliced into the chain before execution.

Repair is **semantic, not geometric** — it uses categories and existing edges only.

The evaluation result MUST expose `repairedEdges` (count) and `rescuedNodes` (ids).
Silent repair is non-conforming: a user who believes the risk filter is active must be
told when the engine had to wire it in.

---

## 7. Data adapter

The graph is exchange-agnostic. Everything the engine needs arrives through an adapter:

```ts
interface MarketAdapter {
  getCandles(coin: string, timeframe: Timeframe, limit: number): Promise<Candle[]>
  getTicker(coin: string): Promise<Ticker>            // mark, oracle, funding, 24h change
  getOrderBook(coin: string): Promise<OrderBook | null>
  getNews(coin: string): Promise<NewsSentiment | null>
  placeOrder(coin: string, side: Side, size: number, opts: OrderOpts): Promise<OrderResult>
}
```

`Candle` is `{ t, T, o, h, l, c, v }`. `OrderBook` exposes `imbalance` (−1..1) and
`spreadBps`. `NewsSentiment` exposes a score in −100..100.

If an adapter returns `null` for order book or news, dependent nodes MUST degrade to
`NEUTRAL` with `triggered = false` rather than throwing. Partial data is normal in
production.

---

## 8. Conformance

An implementation claims VSG v1 conformance when it passes every vector in
[`conformance/`](conformance/):

| Test | Checks |
| :- | :- |
| `schema-valid.json` | Graph validates against the JSON Schema |
| `schema-invalid.json` | Malformed graphs are rejected |
| `eval-rsi.json` | Single-indicator graph yields the expected score |
| `eval-consensus.json` | Three-input consensus yields expected score and confidence |
| `eval-triggered.json` | `triggered` semantics per node |
| `repair-orphan-risk.json` | Hanging risk node is spliced, repair reported |
| `repair-cycles.json` | Execution-outgoing edges are dropped |
| `coordinates-invariance.json` | Moving nodes changes nothing |
| `degraded-data.json` | `null` order book / news yields `NEUTRAL`, no throw |

Vectors are plain JSON with an `expected` block. A reference runner is provided in
`conformance/run.mjs`.

### 8.1 Determinism requirement

Given the same graph and the same market snapshot, a conforming implementation MUST
produce byte-identical `finalScore`, `finalAction`, `confidence`. No randomness, no
wall-clock dependence, no dependence on iteration order of hash maps.

### 8.2 Version negotiation

`vsg` is a string. An implementation that does not recognise the major version MUST
refuse to evaluate rather than guess.

### 8.3 Rationale: the confidence floor

An earlier reference implementation applied `max(18, …)` to confidence. With a score
of 20 and most rules passing, confidence reached 60 — the entry threshold — and trades
opened on noise. Removing the floor is a normative part of v1, documented here so
implementations do not reintroduce it.

---

## 9. Security considerations

- Graphs are **data**, but node parameters can be attacker-controlled. Implementations
  MUST clamp parameters to the ranges declared in the schema before use.
- An adapter performs network I/O. Graph evaluation MUST NOT perform I/O; it receives
  a prepared snapshot. This keeps evaluation pure and auditable.
- `placeOrder` is the only side-effecting call and MUST be gated by the host
  application's own authorisation, not by the graph.

---

## 10. Relationship to prior work

Visual, node-based strategy builders exist. `Yak0vkaSup/pve` (2024, Apache-2.0)
provides a node editor for Bybit with 41 node classes covering spot OHLCV and classical
indicators. `brick-trader/brick-trader` (2022, GPL-3.0) offers a block-based builder
with backtesting. Commercial products (Coinrule, Capitalise.ai, Trality) offer
rule-based or code-based automation.

What none of them publish is a **format**: no schema, no evaluation contract, no
conformance suite, no taxonomy as a document. VSG addresses that gap and, in addition,
covers **derivative-market inputs** — funding rate, mark/oracle basis, open interest,
L2 order-book imbalance, news sentiment — which the surveyed builders do not model.

VSG claims to be the first *open specification* of a strategy-graph format with a
conformance suite. It does not claim to be the first visual strategy builder.

---

## Appendix A — Minimal example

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

## Appendix B — Change log

| Version | Date | Change |
| :- | :- | :- |
| 1.0.0 | 2026-12-10 | Initial specification: 44 node kinds, evaluation contract, repair rules, conformance suite |
