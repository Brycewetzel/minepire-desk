function calculatePayout(quantity, unitPrice, payoutPercent) {
  if (![quantity, unitPrice, payoutPercent].every(Number.isFinite)) return null;
  if (quantity < 0 || unitPrice < 0 || payoutPercent < 0 || payoutPercent > 100) return null;
  return quantity * unitPrice * (payoutPercent / 100);
}

function summarizeMarketOrders(orders) {
  const sellOrders = orders.filter((order) => !order.is_buy_order);
  const buyOrders = orders.filter((order) => order.is_buy_order);
  const lowestSell = sellOrders.reduce(
    (lowest, order) => Math.min(lowest, order.price),
    Number.POSITIVE_INFINITY,
  );
  const highestBuy = buyOrders.reduce(
    (highest, order) => Math.max(highest, order.price),
    Number.NEGATIVE_INFINITY,
  );

  return {
    lowestSell: Number.isFinite(lowestSell) ? lowestSell : null,
    highestBuy: Number.isFinite(highestBuy) ? highestBuy : null,
    sellOrderCount: sellOrders.length,
    buyOrderCount: buyOrders.length,
    bestOrders: [
      ...sellOrders.toSorted((left, right) => left.price - right.price).slice(0, 5),
      ...buyOrders.toSorted((left, right) => right.price - left.price).slice(0, 5),
    ],
  };
}

function summarizeMarketHistory(history, asOf = new Date()) {
  if (!Array.isArray(history) || Number.isNaN(asOf.getTime())) return [];

  const today = asOf.toISOString().slice(0, 10);
  const firstDay = new Date(`${today}T00:00:00.000Z`);
  firstDay.setUTCDate(firstDay.getUTCDate() - 29);
  const cutoff = firstDay.toISOString().slice(0, 10);

  return history
    .filter((entry) =>
      entry
      && typeof entry.date === "string"
      && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
      && entry.date >= cutoff
      && entry.date <= today
      && Number.isFinite(entry.average)
      && Number.isFinite(entry.highest)
      && Number.isFinite(entry.lowest)
      && entry.average >= 0
      && entry.highest >= 0
      && entry.lowest >= 0,
    )
    .toSorted((left, right) => left.date.localeCompare(right.date))
    .slice(-30)
    .map((entry) => ({
      date: entry.date,
      average: entry.average,
      highest: entry.highest,
      lowest: entry.lowest,
      volume: Number.isSafeInteger(entry.volume) ? entry.volume : 0,
      orderCount: Number.isSafeInteger(entry.order_count) ? entry.order_count : 0,
    }));
}

if (typeof module !== "undefined") {
  module.exports = { calculatePayout, summarizeMarketHistory, summarizeMarketOrders };
} else {
  globalThis.MinepireCalculations = {
    calculatePayout,
    summarizeMarketHistory,
    summarizeMarketOrders,
  };
}
