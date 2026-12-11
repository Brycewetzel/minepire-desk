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

if (typeof module !== "undefined") {
  module.exports = { calculatePayout, summarizeMarketOrders };
} else {
  globalThis.MinepireCalculations = { calculatePayout, summarizeMarketOrders };
}
