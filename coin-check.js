// COIN CHECK
// Looks up coins that already exist, with free live data from DexScreener.
// Claude uses this for the PvP and Dead Copies checks.

const ADDRESS = 'https://api.dexscreener.com/latest/dex/search?q=';
const MOST_COINS = 12;

export async function checkCoins(search, stopSignal) {
  const answer = await fetch(ADDRESS + encodeURIComponent(search), {
    signal: AbortSignal.any([stopSignal, AbortSignal.timeout(10_000)]),
  });
  if (!answer.ok) throw new Error(`DexScreener answered ${answer.status}`);
  const { pairs } = await answer.json();

  // One coin can trade in many places: keep only the place with the most liquidity
  const coins = new Map();
  (pairs ?? []).forEach((pair) => {
    const id = `${pair.chainId}:${pair.baseToken.address}`;
    const best = coins.get(id);
    if (!best || (pair.liquidity?.usd ?? 0) > (best.liquidity?.usd ?? 0)) coins.set(id, pair);
  });

  return [...coins.values()].slice(0, MOST_COINS).map((pair) => ({
    name: pair.baseToken.name,
    ticker: pair.baseToken.symbol,
    chain: pair.chainId,
    paired_with: pair.quoteToken?.symbol,
    created: pair.pairCreatedAt ? new Date(pair.pairCreatedAt).toISOString().slice(0, 16) : 'unknown',
    liquidity_usd: Math.round(pair.liquidity?.usd ?? 0),
    volume_24h_usd: Math.round(pair.volume?.h24 ?? 0),
    market_cap_usd: Math.round(pair.marketCap ?? pair.fdv ?? 0),
    link: pair.url,
  }));
}
