const FRESH_MS = 60_000;
export const STALE_LIMIT_MS = 5 * 60_000;
let cache: { usd: number; at: number } | null = null;

type Fetcher = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

const SOURCES: { name: string; url: string; pick: (d: unknown) => unknown }[] = [
    { name: 'whatsonchain', url: 'https://api.whatsonchain.com/v1/bsv/main/exchangerate', pick: (d) => (d as { rate?: unknown })?.rate },
    { name: 'coingecko', url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin-cash-sv&vs_currencies=usd', pick: (d) => (d as { 'bitcoin-cash-sv'?: { usd?: unknown } })?.['bitcoin-cash-sv']?.usd },
];

const defaultFetch: Fetcher = (url) => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(5000) });

export async function resolveBsvUsdPrice(fetcher: Fetcher = defaultFetch, now: number = Date.now()): Promise<number | null> {
    if (cache && now - cache.at < FRESH_MS) return cache.usd;
    for (const s of SOURCES) {
        try {
            const res = await fetcher(s.url);
            if (!res.ok) continue;
            const usd = Number(s.pick(await res.json()));
            if (!Number.isFinite(usd) || usd <= 0) continue;
            cache = { usd, at: now };
            return usd;
        } catch {  }
    }
    if (cache && now - cache.at < STALE_LIMIT_MS) return cache.usd;
    return null;
}

export function __resetBsvPriceCache(seed: { usd: number; at: number } | null = null): void { cache = seed; }

export async function getBsvUsdPrice(): Promise<number | null> {
    return resolveBsvUsdPrice();
}

export interface PriceQuote { usd: number; bsv: number | null; rate: number | null }

export async function priceQuote(usd: number): Promise<PriceQuote> {
    const rate = await getBsvUsdPrice();
    if (!rate) return { usd, bsv: null, rate: null };
    return { usd, bsv: usd / rate, rate };
}

export function formatQuote(q: PriceQuote): string {
    const usd = `$${q.usd.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    if (q.bsv == null || q.rate == null) return `${usd} (BSV rate unavailable)`;
    const bsv = q.bsv.toLocaleString(undefined, { maximumFractionDigits: 4 });
    const rate = `$${q.rate.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    return `${usd} (≈ ${bsv} BSV at ${rate}/BSV)`;
}
