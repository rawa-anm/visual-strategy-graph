/**
 * Reference adapter for Hyperliquid.
 *
 * ── Что это ────────────────────────────────────────────────────────────────
 * VSG-граф ничего не знает об источниках данных. Всё, что ему нужно, приходит
 * через пять методов ниже. Этот файл — рабочий пример: как подключить
 * конкретную биржу, не меняя ни строчки в движке.
 *
 * ── Как подключить свою биржу ──────────────────────────────────────────────
 * Скопируйте интерфейс `MarketAdapter`, реализуйте пять методов под свой API
 * (Bybit, Binance, IBKR, внутренний OMS) и передайте объект в `evaluate()`.
 * Формат Candle/Ticker/OrderBook — единственный контракт; внутренние типы
 * вашей биржи конвертируются здесь, на границе.
 *
 * ── Принципы ───────────────────────────────────────────────────────────────
 *  1. Адаптер выполняет I/O, движок — нет. Оценка графа чистая и проверяемая.
 *  2. `getOrderBook` и `getNews` могут вернуть `null`. Это норма: узлы,
 *     зависящие от них, деградируют в NEUTRAL, а не падают.
 *  3. `placeOrder` — единственный метод с побочным эффектом. Его вызывает
 *     ВАШЕ приложение после того, как решение принято; граф ордера не шлёт.
 */

import type { Candle, Timeframe } from '../core/types'

/* ── Типы, которые ждёт движок ─────────────────────────────────────────────── */

export interface Ticker {
  coin: string
  markPx: number
  /** Цена оракула: источник истины для узла basis (mark − oracle). */
  oraclePx: number
  prevDayPx: number
  change24hPct: number
  /** Часовой фандинг, доля (0.0001 = 0.01%/ч). */
  funding: number
  openInterest?: number
  dayVolume?: number
}

export interface OrderBook {
  /** Дисбаланс стакана, −1..+1. Плюс = перевес бидов. */
  imbalance: number
  spreadBps: number
}

export interface NewsSentiment {
  /** −100..+100. */
  score: number
}

export interface OrderOpts {
  reduceOnly?: boolean
  slippageBps?: number
  clientId?: string
}

export interface OrderResult {
  ok: boolean
  orderId?: string
  error?: string
  filledPx?: number
  filledSize?: number
}

export type Side = 'LONG' | 'SHORT'

export interface MarketAdapter {
  getCandles(coin: string, timeframe: Timeframe, limit: number): Promise<Candle[]>
  getTicker(coin: string): Promise<Ticker>
  getOrderBook(coin: string): Promise<OrderBook | null>
  getNews(coin: string): Promise<NewsSentiment | null>
  placeOrder(coin: string, side: Side, sizeUsd: number, opts?: OrderOpts): Promise<OrderResult>
}

/* ── Конфигурация ──────────────────────────────────────────────────────────── */

export interface HyperliquidAdapterConfig {
  /** URL REST API. По умолчанию mainnet. */
  apiUrl?: string
  /** Подпись и отправка ордера. Без неё placeOrder вернёт ошибку. */
  signer?: {
    place(side: Side, coin: string, sizeUsd: number, opts?: OrderOpts): Promise<OrderResult>
  }
  /** Источник сентимента. Не задан — getNews вернёт null. */
  newsProvider?: (coin: string) => Promise<NewsSentiment | null>
  /** Таймаут запроса, мс. */
  timeoutMs?: number
  /** Внешний fetch (для тестов / прокси). */
  fetchImpl?: typeof fetch
}

const TF_TO_HL: Record<Timeframe, string> = {
  '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h',
}

/* ── Реализация ────────────────────────────────────────────────────────────── */

/**
 * Минимальный адаптер Hyperliquid: REST + информационные эндпоинты.
 *
 * ⚠️ Кэш здесь намеренно отсутствует. В многопользовательском терминале
 * кэш должен быть общим на процесс (иначе 20 вкладок = 20× запросов и
 * превышение лимита 1200 weight/мин на IP). Пример такого кэша —
 * в `examples/with-cache.ts`.
 */
export function createHyperliquidAdapter(cfg: HyperliquidAdapterConfig = {}): MarketAdapter {
  const apiUrl = cfg.apiUrl ?? 'https://api.hyperliquid.xyz'
  const timeoutMs = cfg.timeoutMs ?? 8000
  const doFetch = cfg.fetchImpl ?? fetch

  async function post<T>(path: string, body: unknown): Promise<T> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await doFetch(`${apiUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })
      if (!res.ok) throw new Error(`HL ${path} → ${res.status}`)
      return (await res.json()) as T
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    async getCandles(coin, timeframe, limit) {
      const end = Date.now()
      // Достаточно баров, чтобы самый длинный индикатор (Donchian 20, HMA 21,
      // Ichimoku 52) имел прогрев. Просим с запасом ×3.
      const bars = Math.max(limit, 160)
      const stepMs = {
        '1m': 60_000, '5m': 300_000, '15m': 900_000, '1h': 3_600_000, '4h': 14_400_000,
      }[timeframe]
      const start = end - bars * stepMs

      type Raw = { t: number; T: number; o: string; h: string; l: string; c: string; v: string }
      const raw = await post<Raw[]>('/info', {
        type: 'candleSnapshot',
        req: { coin, interval: TF_TO_HL[timeframe], startTime: start, endTime: end },
      })

      return raw.map((k) => ({
        t: k.t,
        T: k.T,
        o: Number(k.o),
        h: Number(k.h),
        l: Number(k.l),
        c: Number(k.c),
        v: Number(k.v),
      }))
    },

    async getTicker(coin) {
      type Meta = { universe: Array<{ name: string }> }
      type Ctx = [string, { funding: string; openInterest: string; prevDayPx: string; oraclePx: string; markPx: string; dayNtlVlm: string }]

      const [meta, ctxs] = await Promise.all([
        post<Meta>('/info', { type: 'meta' }),
        post<Ctx[]>('/info', { type: 'metaAndAssetCtxs' }),
      ])
      // metaAndAssetCtxs возвращает [meta, ctxs]; второй элемент — массив.
      const contexts = (ctxs as unknown as [Meta, Array<Record<string, string>>])[1]
      const idx = meta.universe.findIndex((u) => u.name === coin)
      if (idx < 0) throw new Error(`unknown coin ${coin}`)
      const c = contexts[idx] ?? {}

      const markPx = Number(c.markPx ?? 0)
      const prevDayPx = Number(c.prevDayPx ?? 0)
      const change24hPct = prevDayPx > 0 ? ((markPx - prevDayPx) / prevDayPx) * 100 : 0

      return {
        coin,
        markPx,
        oraclePx: Number(c.oraclePx ?? markPx),
        prevDayPx,
        change24hPct,
        funding: Number(c.funding ?? 0),
        openInterest: Number(c.openInterest ?? 0),
        dayVolume: Number(c.dayNtlVlm ?? 0),
      }
    },

    async getOrderBook(coin) {
      type Raw = { levels: [Array<{ px: string; sz: string }>, Array<{ px: string; sz: string }>] }
      let raw: Raw
      try {
        raw = await post<Raw>('/info', { type: 'l2Book', coin })
      } catch {
        // Стакан не критичен: узел feed_orderbook деградирует в NEUTRAL.
        return null
      }
      const [bids, asks] = raw.levels ?? [[], []]
      if (!bids.length || !asks.length) return null

      const bidUsd = bids.reduce((s, l) => s + Number(l.px) * Number(l.sz), 0)
      const askUsd = asks.reduce((s, l) => s + Number(l.px) * Number(l.sz), 0)
      const total = bidUsd + askUsd
      const imbalance = total > 0 ? (bidUsd - askUsd) / total : 0

      const bestBid = Number(bids[0].px)
      const bestAsk = Number(asks[0].px)
      const mid = (bestBid + bestAsk) / 2
      const spreadBps = mid > 0 ? ((bestAsk - bestBid) / mid) * 10_000 : 0

      return { imbalance, spreadBps }
    },

    async getNews(coin) {
      if (!cfg.newsProvider) return null
      try {
        return await cfg.newsProvider(coin)
      } catch {
        // Новости — необязательный вход. Молча деградируем.
        return null
      }
    },

    async placeOrder(coin, side, sizeUsd, opts) {
      if (!cfg.signer) {
        return { ok: false, error: 'signer not configured: the graph never places orders itself' }
      }
      return cfg.signer.place(side, coin, sizeUsd, opts)
    },
  }
}

/* ── Пример использования ──────────────────────────────────────────────────── */

/*
import { evaluate } from 'visual-strategy-graph/core'

const adapter = createHyperliquidAdapter({
  signer: { async place(side, coin, sizeUsd) { ... } },
})

const [candles, ticker, orderBook, news] = await Promise.all([
  adapter.getCandles('BTC', graph.timeframe, 200),
  adapter.getTicker('BTC'),
  adapter.getOrderBook('BTC'),
  adapter.getNews('BTC'),
])

const decision = evaluate(graph, { candles, ticker, orderBook, news })

if (decision.finalAction !== 'HOLD' && decision.confidence >= 60) {
  // Решение принято — ордер шлёт ВАШЕ приложение, а не граф.
  await adapter.placeOrder('BTC', decision.finalAction, sizeUsd)
}
*/
