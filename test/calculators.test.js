const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculatePayout,
  summarizeMarketHistory,
  summarizeMarketOrders,
} = require("../src/calculations");

test("calculates an exact buyback payout", () => {
  assert.equal(calculatePayout(281, 165000, 100), 46365000);
});

test("applies payout percentage", () => {
  assert.equal(calculatePayout(100, 1000, 90), 90000);
});

test("rejects invalid payout percentages", () => {
  assert.equal(calculatePayout(100, 1000, 101), null);
});

test("summarizes best buy and sell orders without mixing sides", () => {
  const summary = summarizeMarketOrders([
    { is_buy_order: false, price: 20 },
    { is_buy_order: true, price: 17 },
    { is_buy_order: false, price: 15 },
    { is_buy_order: true, price: 19 },
  ]);
  assert.equal(summary.lowestSell, 15);
  assert.equal(summary.highestBuy, 19);
  assert.equal(summary.sellOrderCount, 2);
  assert.equal(summary.buyOrderCount, 2);
  assert.deepEqual(summary.bestOrders.map((order) => order.price), [15, 20, 19, 17]);
});

test("reports missing sides when a market has no active orders", () => {
  const summary = summarizeMarketOrders([]);
  assert.equal(summary.lowestSell, null);
  assert.equal(summary.highestBuy, null);
  assert.equal(summary.sellOrderCount, 0);
  assert.equal(summary.buyOrderCount, 0);
});

test("keeps the latest 30 valid history points in chronological order", () => {
  const history = [
    { date: "2026-12-12", average: 20, highest: 25, lowest: 15 },
    { date: "2026-11-11", average: 20, highest: 25, lowest: 15 },
    { date: "2026-12-10", average: 12, highest: 14, lowest: 10, volume: 25, order_count: 7 },
    { date: "2026-12-09", average: Number.NaN, highest: 14, lowest: 10 },
  ];

  assert.deepEqual(
    summarizeMarketHistory(history, new Date("2026-12-11T12:00:00Z")),
    [{
      date: "2026-12-10",
      average: 12,
      highest: 14,
      lowest: 10,
      volume: 25,
      orderCount: 7,
    }],
  );
});
