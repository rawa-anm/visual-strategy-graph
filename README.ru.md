# Visual Strategy Graph (VSG)

[English](README.md) · **Русский** · [Español](README.es.md)

**Открытый формат описания торговых стратегий в виде графов — с набором проверок на совместимость.**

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

Стратегия — это **направленный граф типизированных узлов**. Вы собираете его, перетаскивая
блоки на канвас; движок обходит граф в порядке категорий и возвращает одно
детерминированное решение: `LONG`, `SHORT` или `HOLD`.

![Конструктор VSG — переключение пресетов, узлы и сигнал обновляются вживую](docs/assets/builder-demo.gif)

### ▶ [Попробовать вживую](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg)

Публичный демостенд, без регистрации. Логин: **`demo`** / **`demo`**.
Откройте вкладку **Конструктор** и перетащите узлы.

---

## Зачем формат, а не просто конструктор

Визуальные конструкторы стратегий — не новость. `Yak0vkaSup/pve` (2024) и
`brick-trader/brick-trader` (2022) позволяют собирать стратегию из блоков, а
коммерческие платформы делают автоматизацию по правилам в промышленных масштабах.

Чего ни один из них не публикует — **формат**:

| | Визуальный конструктор | Открытая схема | Контракт вычисления | Набор проверок | Таксономия узлов документом |
| :- | :-: | :-: | :-: | :-: | :-: |
| PVE (2024) | ✅ | ❌ | ❌ | ❌ | ❌ |
| brick-trader (2022) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Коммерческие SaaS | ✅ | ❌ | ❌ | ❌ | ❌ |
| **VSG** | референсная реализация | ✅ | ✅ | ✅ | ✅ |

Собранный вами граф принадлежит вам только если его можно **сохранить как данные,
сравнить, отревьюить и запустить где-то ещё**. Для этого нужен формат, а не скриншот.

VSG также описывает **входы деривативного рынка**, которых нет у обследованных
конструкторов: ставка фандинга, базис mark/oracle, открытый интерес, дисбаланс
стакана L2 и новостной сентимент — всё это полноценные узлы наравне с классическими
индикаторами.

> **Заявка:** VSG — первая *открытая спецификация* формата графа торговой стратегии
> с машиночитаемой схемой и набором проверок на совместимость. VSG **не** заявляет
> себя как первый визуальный конструктор стратегий. См.
> [§10 спецификации](SPECIFICATION.md#10-relationship-to-prior-work).

---

## Что внутри

| Путь | Что это |
| :- | :- |
| [`SPECIFICATION.md`](SPECIFICATION.md) | Нормативный документ: модель, контракт вычисления, правила починки графа |
| [`docs/nodes.md`](docs/nodes.md) | Все **44 типа узлов** с портами и значениями параметров по умолчанию |
| [`schema/strategy-graph.v1.json`](schema/strategy-graph.v1.json) | JSON Schema (draft 2020-12) |
| [`schema/evaluation-contract.v1.json`](schema/evaluation-contract.v1.json) | Правила вычисления в машиночитаемом виде |
| [`conformance/`](conformance/) | 7 тестовых векторов + раннер без зависимостей |
| [`examples/adapter-hyperliquid.ts`](examples/adapter-hyperliquid.ts) | Референсный адаптер — как подключить биржу |
| [`README.es.md`](README.es.md) | То же README на испанском |

---

## Быстрый старт

Минимальная стратегия — возврат к среднему по RSI с блоком риска:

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

Оцените её на рыночном снимке:

> **Аккаунт в реестре не нужен.** Пакет раздаётся прямо из тегированного релиза
> через jsDelivr, а любой файл доступен и с GitHub:
>
> ```bash
> # JSON Schema — проверяйте граф где угодно
> curl -O https://cdn.jsdelivr.net/gh/rawa-anm/visual-strategy-graph@v1.0.0/schema/strategy-graph.v1.json
>
> # или склонируйте репозиторий
> git clone --branch v1.0.0 https://github.com/rawa-anm/visual-strategy-graph.git
> ```


Репозиторий содержит **формат**, а не реализацию. Граф вычисляет ваш собственный
движок — единственное требование: соблюдать
[контракт вычисления](schema/evaluation-contract.v1.json). Проверка:

```bash
node conformance/run.mjs --impl ./your-impl.mjs
```

Ваш модуль экспортирует `validate(graph)` и `evaluate(graph, snapshot)`; раннер
прогоняет 7 векторов и сообщает, какая проверка разошлась. Когда проходят все —
движок совместим.

Эталонная реализация ровно этого контракта работает в браузере:
[hl-demo.rawanga.es](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg)
(логин `demo` / `demo`).

Три вещи, которые стоит отметить:

1. **В графе нет кода биржи.** Данные приходят через адаптер.
2. **Координаты не имеют значения.** `x`/`y` — подсказки для канваса; перемещение узла
   никогда не меняет результат — для этого есть отдельный тест совместимости.
3. **Сломанные графы чинятся, а не отвергаются.** Брошенный блок риска вставляется в
   цепь, и движок *сообщает* об этом, чтобы пользователь знал.

---

## Подключение к своему торговому интерфейсу

Граф ничего не знает о Hyperliquid, Binance или вашем брокере. Вы реализуете пять
методов — остальное делает движок:

```ts
interface MarketAdapter {
  getCandles(coin: string, timeframe: Timeframe, limit: number): Promise<Candle[]>
  getTicker(coin: string): Promise<Ticker>
  getOrderBook(coin: string): Promise<OrderBook | null>
  getNews(coin: string): Promise<NewsSentiment | null>
  placeOrder(coin: string, side: Side, size: number, opts: OrderOpts): Promise<OrderResult>
}
```

`getOrderBook` и `getNews` могут вернуть `null` — зависимые узлы деградируют в `NEUTRAL`
вместо исключения. Неполные данные — это норма; на это есть тестовый вектор.

Полная референсная реализация — в
[`examples/adapter-hyperliquid.ts`](examples/adapter-hyperliquid.ts). Заменить её на
Bybit, Binance или внутренний OMS — значит реализовать те же пять методов.

**Вычисление чистое.** Оно не выполняет ввода-вывода. `placeOrder` — единственный вызов
с побочным эффектом, и его делает *ваше* приложение, а не граф, — так что ваша
авторизация, лимиты и аварийные стопы остаются под контролем.

---

## Запуск набора проверок

```bash
node conformance/run.mjs                        # проверить сами векторы
node conformance/run.mjs --impl ./my-impl.mjs   # проверить свою реализацию
```

Реализация считается совместимой, если экспортирует `validate(graph)` и
`evaluate(graph, snapshot)` и проходит все векторы. Покрытие:

| Вектор | Что проверяет |
| :- | :- |
| `schema-invalid` | Некорректные графы отвергаются |
| `eval-rsi` | Перепроданный RSI даёт положительный скор и `LONG` |
| `eval-consensus` | Консенсус трёх входов агрегируется и проходит свой порог |
| `repair-orphan-risk` | Брошенный узел риска вставляется в цепь и это сообщается |
| `repair-cycles` | Рёбра, выходящие из `exec_order`, выбрасываются |
| `coordinates-invariance` | Перемещение узлов ничего не меняет |
| `degraded-data` | `null` стакан и новости дают `HOLD`, без исключений |

---

## Решения по устройству, которые стоит знать

**Порядок категорий — это порядок вычисления.** `data → indicator → logic → risk →
execution`. Топологической сортировки пользовательских данных нет, потому что
категории узлов уже кодируют конвейер. Проще и невозможно ошибиться из интерфейса.

**У уверенности нет нижнего порога.** В ранней версии она зажималась минимумом 18%,
из-за чего шум достигал порога входа 60%. Теперь нулевой сигнал означает нулевую
уверенность — [§8.3 спецификации](SPECIFICATION.md#83-rationale-the-confidence-floor).

**Починка семантическая, а не геометрическая.** Узлы переподключаются по категории, а
не по тому, где они лежат на канвасе. Пользователь, перетащивший блок риска в угол,
всё равно получает работающий фильтр — и ему сообщают, что движок его подключил.

**Исполнение — задача хоста.** VSG возвращает решение. Он никогда не отправляет ордер.

---

## Статус

| | |
| :- | :- |
| Версия спецификации | **v1.0.0** (2026-12-10) |
| Типов узлов | 44 |
| Тестовых векторов | 7 |
| Референсная реализация | [deai](https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg) |

v1 заморожена в части схемы. Типы узлов могут добавляться в минорных версиях;
существующие типы не меняют семантику внутри мажорной версии.

---

## Участие в разработке

Issues и pull requests приветствуются, особенно:

- **новые адаптеры** (Bybit, Binance, IBKR, ваш собственный OMS)
- **тестовые векторы**, выявляющие неоднозначность в спецификации
- **предложения узлов** с ясным определением сигнала и диапазонами параметров

Для нового типа узла приложите: имя kind, категорию, входы/выходы, параметры со
значениями по умолчанию и диапазонами, и точную формулу `numericValue`. Расплывчатые
предложения отклоняются — весь смысл спецификации в том, чтобы две реализации совпали.

---

## Архивная запись

Спецификация отложена в двух независимых публичных архивах, которые вы не
контролируете задним числом. Оба снимка сделаны **10.12.2026** — эта дата и есть
запись первенства для данного документа.

| Архив | Идентификатор | Что фиксирует |
| :- | :- | :- |
| Software Heritage | [`swh:1:rev:8a7be369deef988bc380bba4a3acdd74e70893ea`](https://archive.softwareheritage.org/browse/revision/8a7be369deef988bc380bba4a3acdd74e70893ea/) | Дерево исходников, коммит и историю целиком |
| Internet Archive | [снимок `20261210163158`](https://web.archive.org/web/20261210163158/https://github.com/rawa-anm/visual-strategy-graph) | README в том виде, в каком опубликован в тот день |
| Internet Archive (живое демо) | [снимок `20261210163240`](https://web.archive.org/web/20261210163240/https://hl-demo.rawanga.es/) | Работающий эталонный конструктор |

Для устойчивой ссылки, привязанной к содержимому, цитируйте идентификатор ревизии
Software Heritage. Для человекочитаемой — релиз `v1.0.0` на GitHub.

---

## Лицензия

Apache-2.0. См. [LICENSE](LICENSE) и [NOTICE](NOTICE).

Лицензия не передаёт права на имена **Visual Strategy Graph** и **VSG**.
Вы можете свободно форкать код; пожалуйста, не представляйте форк как официальную
спецификацию.

---

<p align="center">
  <a href="https://hl-demo.rawanga.es/?utm_source=github&utm_medium=readme&utm_campaign=vsg">
    <b>▶ Открыть живой конструктор</b>
  </a>
  <br>
  <sub>demo / demo — без регистрации</sub>
</p>
