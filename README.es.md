# Visual Strategy Graph (VSG)

[English](README.md) · [Русский](README.ru.md) · **Español**

**Un formato abierto para describir estrategias de trading como grafos — con una suite de conformidad.**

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

Una estrategia es un **grafo dirigido de nodos tipados**. Se construye arrastrando bloques
sobre un lienzo; el motor recorre el grafo en orden de categorías y devuelve una única
decisión determinista: `LONG`, `SHORT` o `HOLD`.

![Constructor VSG — cambio de presets, los nodos y la señal se actualizan en vivo](docs/assets/builder-demo.gif)

### ▶ [Probar en vivo](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg)

Demo público, sin registro. Usuario: **`demo`** / **`demo`**.
Abra la pestaña **Constructor** y arrastre nodos.

---

## Por qué un formato y no solo un constructor

Los constructores visuales de estrategias no son nuevos. `Yak0vkaSup/pve` (2024) y
`brick-trader/brick-trader` (2022) permiten armar una estrategia con bloques, y las
plataformas comerciales automatizan por reglas a gran escala.

Lo que ninguno publica es un **formato**:

| | Constructor visual | Esquema abierto | Contrato de evaluación | Suite de conformidad | Taxonomía de nodos como documento |
| :- | :-: | :-: | :-: | :-: | :-: |
| PVE (2024) | ✅ | ❌ | ❌ | ❌ | ❌ |
| brick-trader (2022) | ✅ | ❌ | ❌ | ❌ | ❌ |
| SaaS comercial | ✅ | ❌ | ❌ | ❌ | ❌ |
| **VSG** | implementación de referencia | ✅ | ✅ | ✅ | ✅ |

Un grafo que usted construye solo es suyo si puede **guardarse como datos, compararse,
revisarse y ejecutarse en otro lugar**. Eso exige un formato, no una captura de pantalla.

VSG también modela **entradas del mercado de derivados** que los constructores
revisados no cubren: tasa de financiación, base mark/oracle, interés abierto,
desequilibrio del libro de órdenes L2 y sentimiento de noticias — todos como nodos de
primera clase junto a los indicadores clásicos.

> **Afirmación:** VSG es la primera *especificación abierta* de un formato de grafo de
> estrategias con esquema verificable por máquina y suite de conformidad. **No** se
> afirma que sea el primer constructor visual de estrategias. Véase
> [§10 de la especificación](SPECIFICATION.md#10-relationship-to-prior-work).

---

## Contenido

| Ruta | Qué es |
| :- | :- |
| [`SPECIFICATION.md`](SPECIFICATION.md) | Documento normativo: modelo, contrato de evaluación, reglas de reparación |
| [`docs/nodes.md`](docs/nodes.md) | Los **44 tipos de nodo** con puertos y valores por defecto |
| [`schema/strategy-graph.v1.json`](schema/strategy-graph.v1.json) | JSON Schema (draft 2020-12) |
| [`schema/evaluation-contract.v1.json`](schema/evaluation-contract.v1.json) | Reglas de evaluación legibles por máquina |
| [`conformance/`](conformance/) | 7 vectores de prueba + ejecutor sin dependencias |
| [`examples/adapter-hyperliquid.ts`](examples/adapter-hyperliquid.ts) | Adaptador de referencia — cómo conectar un exchange |
| [`README.ru.md`](README.ru.md) | El mismo README en ruso |

---

## Inicio rápido

Una estrategia mínima — reversión a la media por RSI con bloque de riesgo:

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

Evalúela contra una instantánea de mercado:

> **No se necesita cuenta en ningún registro.** El paquete se sirve directamente
> desde el release etiquetado mediante jsDelivr, y cualquier archivo también está
> disponible en GitHub:
>
> ```bash
> # JSON Schema — valide un grafo en cualquier sitio
> curl -O https://cdn.jsdelivr.net/gh/rawa-anm/visual-strategy-graph@v1.0.0/schema/strategy-graph.v1.json
>
> # o clone el repositorio
> git clone --branch v1.0.0 https://github.com/rawa-anm/visual-strategy-graph.git
> ```


Este repositorio contiene el **formato**, no una implementación. El grafo lo evalúa
su propio motor — el único requisito es respetar
[el contrato de evaluación](schema/evaluation-contract.v1.json). Compruébelo:

```bash
node conformance/run.mjs --impl ./your-impl.mjs
```

Su módulo exporta `validate(graph)` y `evaluate(graph, snapshot)`; el runner ejecuta
los 7 vectores e informa qué comprobación divergió. Cuando todas pasan, su motor es
conforme.

Una implementación de referencia de este mismo contrato corre en el navegador:
[hl-demo.rawanga.es](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg)
(usuario `demo` / `demo`).

Tres cosas a tener en cuenta:

1. **No hay código de exchange en el grafo.** Los datos llegan por un adaptador.
2. **Las coordenadas no importan.** `x`/`y` son pistas del lienzo; mover un nodo nunca
   cambia el resultado — hay un test de conformidad para exactamente eso.
3. **Los grafos rotos se reparan, no se rechazan.** Un bloque de riesgo suelto se
   empalma en la cadena y la reparación se *informa*, para que el usuario lo sepa.

---

## Conectar su propia interfaz de trading

El grafo no sabe nada de Hyperliquid, Binance ni su bróker. Usted implementa cinco
métodos y el motor hace el resto:

```ts
interface MarketAdapter {
  getCandles(coin: string, timeframe: Timeframe, limit: number): Promise<Candle[]>
  getTicker(coin: string): Promise<Ticker>
  getOrderBook(coin: string): Promise<OrderBook | null>
  getNews(coin: string): Promise<NewsSentiment | null>
  placeOrder(coin: string, side: Side, size: number, opts: OrderOpts): Promise<OrderResult>
}
```

`getOrderBook` y `getNews` pueden devolver `null` — los nodos dependientes degradan a
`NEUTRAL` en vez de lanzar una excepción. Los datos parciales son normales; hay un
vector de conformidad que lo cubre.

Una implementación de referencia completa está en
[`examples/adapter-hyperliquid.ts`](examples/adapter-hyperliquid.ts). Cambiarla por
Bybit, Binance o un OMS interno es implementar los mismos cinco métodos.

**La evaluación es pura.** No realiza E/S. `placeOrder` es la única llamada con efecto
secundario y la invoca *su* aplicación, no el grafo — así su autenticación, límites y
paradas de emergencia siguen bajo su control.

---

## Ejecutar la suite de conformidad

```bash
node conformance/run.mjs                        # validar los propios vectores
node conformance/run.mjs --impl ./my-impl.mjs   # probar su implementación
```

Una implementación es conforme cuando exporta `validate(graph)` y
`evaluate(graph, snapshot)` y pasa todos los vectores. Cobertura:

| Vector | Qué verifica |
| :- | :- |
| `schema-invalid` | Los grafos malformados se rechazan |
| `eval-rsi` | Un RSI en sobreventa da puntuación positiva y `LONG` |
| `eval-consensus` | El consenso de tres entradas agrega y supera su umbral |
| `repair-orphan-risk` | El nodo de riesgo suelto se empalma y se informa |
| `repair-cycles` | Las aristas que salen de `exec_order` se descartan |
| `coordinates-invariance` | Mover los nodos no cambia nada |
| `degraded-data` | `null` en libro y noticias dan `HOLD`, sin excepciones |

---

## Decisiones de diseño que conviene conocer

**El orden de categorías es el orden de evaluación.** `data → indicator → logic →
risk → execution`. No hay ordenamiento topológico de los datos del usuario, porque las
categorías de nodo ya codifican el pipeline. Más simple e imposible de equivocar desde
la interfaz.

**La confianza no tiene suelo.** Una versión anterior la limitaba a un mínimo del 18%,
lo que permitía que el ruido alcanzara el umbral de entrada del 60%. Ahora señal cero
significa confianza cero — [§8.3 de la especificación](SPECIFICATION.md#83-rationale-the-confidence-floor).

**La reparación es semántica, nunca geométrica.** Los nodos se reconectan por categoría,
no por dónde están en el lienzo. Un usuario que arrastra un bloque de riesgo a la
esquina igual obtiene un filtro funcional — y se le informa que el motor lo conectó.

**Ejecutar es tarea del host.** VSG devuelve una decisión. Nunca envía una orden.

---

## Estado

| | |
| :- | :- |
| Versión de la especificación | **v1.0.0** (2026-12-10) |
| Tipos de nodo | 44 |
| Vectores de conformidad | 7 |
| Implementación de referencia | [deai](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg) |

v1 está congelada en cuanto al esquema. Los tipos de nodo pueden añadirse en versiones
menores; los tipos existentes no cambian de semántica dentro de una versión mayor.

---

## Contribuir

Issues y pull requests son bienvenidos, especialmente:

- **nuevos adaptadores** (Bybit, Binance, IBKR, su propio OMS)
- **vectores de conformidad** que expongan ambigüedad en la especificación
- **propuestas de nodos** con definición clara de señal y rangos de parámetros

Para un nuevo tipo de nodo incluya: nombre del kind, categoría, entradas/salidas,
parámetros con valores por defecto y rangos, y la fórmula exacta de `numericValue`.
Las propuestas vagas se rechazan — todo el sentido de una especificación es que dos
implementaciones coincidan.

---

## Registro de archivo

La especificación está depositada en dos archivos públicos independientes que usted
no controla a posteriori. Ambas capturas se hicieron el **10.12.2026** — esa fecha es
el registro de prioridad de este documento.

| Archivo | Identificador | Qué fija |
| :- | :- | :- |
| Software Heritage | [`swh:1:rev:8a7be369deef988bc380bba4a3acdd74e70893ea`](https://archive.softwareheritage.org/browse/revision/8a7be369deef988bc380bba4a3acdd74e70893ea/) | Árbol de fuentes, commit e historial completos |
| Internet Archive | [captura `20261210163158`](https://web.archive.org/web/20261210163158/https://github.com/rawa-anm/visual-strategy-graph) | El README tal como se publicó ese día |
| Internet Archive (demo en vivo) | [captura `20261210163240`](https://web.archive.org/web/20261210163240/https://hl-demo.rawanga.es/) | El constructor de referencia en ejecución |

Para una referencia estable ligada al contenido, cite el identificador de revisión de
Software Heritage. Para una legible por humanos, cite el release `v1.0.0` de GitHub.

---

## Licencia

Apache-2.0. Véase [LICENSE](LICENSE) y [NOTICE](NOTICE).

La licencia no concede derechos sobre los nombres **Visual Strategy Graph** y **VSG**.
Puede bifurcar el código libremente; por favor no presente un fork como la
especificación oficial.

---

<p align="center">
  <a href="https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg">
    <b>▶ Abrir el constructor en vivo</b>
  </a>
  <br>
  <sub>demo / demo — sin registro</sub>
</p>
