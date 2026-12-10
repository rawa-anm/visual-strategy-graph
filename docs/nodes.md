# Node taxonomy — VSG v1

**44 node kinds.** This table is normative. A conforming implementation MUST implement every kind below with the semantics of [SPECIFICATION.md](../SPECIFICATION.md).

Every evaluated node emits a record with four fields:

- `numericValue` — number in **−100..+100** (negative = bearish, positive = bullish)
- `signal` — `LONG` | `SHORT` | `NEUTRAL`
- `triggered` — boolean, the node's own gate
- `displayValue` — human-readable string for the UI

Edges connect `fromNode:fromPort → toNode:toPort`. Port names below are normative.

## Data feeds (6)

Sources of market state. No inputs; each emits one output port.

| kind | title | purpose | inputs | outputs | params (defaults) |
| :- | :- | :- | :- | :- | :- |
| `feed_quotes` | Hyperliquid Quotes | Mark Price, 24h momentum, OI | — | stream | `source` = Hyperliquid Perps |
| `feed_orderbook` | L2 Order Book | Bid/Ask imbalance & spread | — | signal | `minImbalancePct` = 12<br>`maxSpreadBps` = 15 |
| `feed_news` | AI News Stream | Real-time sentiment feed | — | signal | `minSentiment` = 18 |
| `feed_funding` | Funding Rate | Annualised funding pressure | — | signal | `maxAnnualPct` = 60 |
| `feed_basis` | Basis (Mark−Oracle) | Premium over oracle price | — | signal | `maxAbsPct` = 0.15 |
| `feed_oi` | Open Interest | OI vs daily turnover | — | signal | `minTurnover` = 0.3 |

## Indicators (31)

Pure functions of the candle series. One `in` port, one `signal` port. `numericValue` is always within −100..+100.

| kind | title | purpose | inputs | outputs | params (defaults) |
| :- | :- | :- | :- | :- | :- |
| `ind_ema_cross` | EMA Crossover | Fast vs Slow moving average | in | signal | `fastPeriod` = 9<br>`slowPeriod` = 21<br>`minSpreadPct` = 0.06 |
| `ind_rsi` | RSI Oscillator | Oversold / Overbought zones | in | signal | `period` = 14<br>`oversold` = 35<br>`overbought` = 65 |
| `ind_macd` | MACD Momentum | Trend acceleration histogram | in | signal | `fast` = 12<br>`slow` = 26<br>`signal` = 9 |
| `ind_bollinger` | Bollinger Bands | Mean reversion (%B) | in | signal | `lowerZone` = 0.22<br>`upperZone` = 0.78 |
| `ind_donchian` | Donchian Channels | High/Low channel breakout | in | signal | `period` = 20<br>`breakoutBufferPct` = 0.05 |
| `ind_volume` | Volume Control | Breakout volume spike filter | in | signal | `period` = 20<br>`minMultiplier` = 1.35 |
| `ind_atr` | ATR Filter | Abnormal volatility cap | in | signal | `maxAtrPct` = 2.8 |
| `ind_stoch` | Stochastic | %K / %D crossover | in | signal | `period` = 14<br>`smooth` = 3<br>`oversold` = 20<br>`overbought` = 80 |
| `ind_stoch_rsi` | Stochastic RSI | RSI inside its own range | in | signal | `period` = 14<br>`oversold` = 20<br>`overbought` = 80 |
| `ind_adx` | ADX Trend Strength | Trend power + DI direction | in | signal | `period` = 14<br>`minAdx` = 22 |
| `ind_cci` | CCI | Commodity Channel Index | in | signal | `period` = 20<br>`oversold` = -100<br>`overbought` = 100 |
| `ind_williams` | Williams %R | Overbought / oversold | in | signal | `period` = 14<br>`oversold` = -80<br>`overbought` = -20 |
| `ind_roc` | Rate of Change | Momentum in % | in | signal | `period` = 12<br>`threshold` = 1.2 |
| `ind_keltner` | Keltner Channels | EMA ± ATR channel | in | signal | `period` = 20<br>`multiplier` = 2 |
| `ind_supertrend` | Supertrend | ATR trend following | in | signal | `period` = 10<br>`multiplier` = 3 |
| `ind_ichimoku` | Ichimoku Cloud | Tenkan / Kijun / Cloud | in | signal | — |
| `ind_psar` | Parabolic SAR | Trailing reversal dots | in | signal | `step` = 0.02<br>`max` = 0.2 |
| `ind_aroon` | Aroon | Trend age up vs down | in | signal | `period` = 25 |
| `ind_vortex` | Vortex | VI+ / VI− trend crossover | in | signal | `period` = 14 |
| `ind_linreg` | Linear Regression | Slope per bar | in | signal | `period` = 20<br>`threshold` = 0.05 |
| `ind_zscore` | Z-Score | Price deviation in sigma | in | signal | `period` = 20<br>`threshold` = 2 |
| `ind_choppiness` | Choppiness | Trend vs range filter | in | signal | `period` = 14<br>`trendMax` = 38 |
| `ind_obv` | OBV | On-balance volume slope | in | signal | `period` = 20<br>`threshold` = 5 |
| `ind_mfi` | Money Flow Index | Volume-weighted RSI | in | signal | `period` = 14<br>`oversold` = 20<br>`overbought` = 80 |
| `ind_cmf` | Chaikin Money Flow | Buy/sell pressure | in | signal | `period` = 20<br>`threshold` = 0.08 |
| `ind_force` | Elder Force Index | Price × volume force | in | signal | `period` = 13<br>`threshold` = 0.15 |
| `ind_ao` | Awesome Oscillator | Median price momentum | in | signal | `threshold` = 0.02 |
| `ind_vol_delta` | Volume Delta | Up vs down volume share | in | signal | `period` = 10<br>`threshold` = 0.6 |
| `ind_pivots` | Pivot Points | R1/R2/P/S1/S2 levels | in | signal | `nearPct` = 0.25 |
| `ind_vwap_dev` | VWAP Deviation | Distance from VWAP | in | signal | `threshold` = 0.35 |
| `ind_hma` | Hull Moving Average | Fast smoothed trend | in | signal | `period` = 21<br>`threshold` = 0.08 |

## Logic (4)

Combine upstream signals. `numericValue` is the combined score; `triggered` is the gate.

| kind | title | purpose | inputs | outputs | params (defaults) |
| :- | :- | :- | :- | :- | :- |
| `logic_and` | Logic AND Gate | All inputs must align | a, b | out | — |
| `logic_or` | Logic OR Gate | Strongest signal priority | a, b | out | — |
| `logic_consensus` | Consensus Council | Weighted multi-agent vote | a, b, c | out | `minConfidence` = 55 |
| `logic_threshold` | Threshold Filter | Weak signal noise gate | in | out | `threshold` = 25 |

## Risk (2)

Do not reverse the signal direction. They set SL/TP/size/leverage and trailing behaviour.

| kind | title | purpose | inputs | outputs | params (defaults) |
| :- | :- | :- | :- | :- | :- |
| `risk_guard` | Risk Guard Block | SL / TP, leverage, funding cap | in | out | `stopLossPct` = 1.6<br>`takeProfitPct` = 3.4<br>`positionSizePct` = 14<br>`leverage` = 5<br>`maxFundingPct` = 0.06 |
| `risk_trailing` | Trailing Stop | Ratchets behind price: % or Donchian | in | out | `mode` = percent<br>`trailPct` = 1.2<br>`activationPct` = 0.8<br>`donchianPeriod` = 20<br>`minStepPct` = 0.05<br>`enabled` = True |

## Execution (1)

Terminal node. Its `signal` becomes `finalAction` of the entire graph.

| kind | title | purpose | inputs | outputs | params (defaults) |
| :- | :- | :- | :- | :- | :- |
| `exec_order` | Hyperliquid Order | Route signal to execution | in | — | `minScore` = 24<br>`orderType` = Market IOC |
