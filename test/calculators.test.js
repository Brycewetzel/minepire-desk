const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateMarketOrderEstimate,
  calculateLightYearDistance,
  calculatePayout,
  parsePilotNames,
  parseInventoryText,
  summarizeMarketHistory,
  summarizeMarketOrders,
} = require("../src/calculations");

test("calculates an exact buyback payout", () => {
  assert.equal(calculatePayout(281, 165000, 100), 46365000);
});

test("applies payout percentage", () => {
  assert.equal(calculatePayout(100, 1000, 90), 90000);
});

test("calculates jump distance in light-years from ESI coordinates", () => {
  const lightYear = 9.4607304725808e15;
  assert.equal(calculateLightYearDistance([0, 0, 0], [lightYear, 0, 0]), 1);
  assert.equal(calculateLightYearDistance([0, 0], [1, 0, 0]), null);
});

test("parses local pilot names, removes bullets, and deduplicates case-insensitively", () => {
  assert.deepEqual(
    parsePilotNames("• Pilot One\nPilot Two\npilot one\n- Pilot Three"),
    ["Pilot One", "Pilot Two", "Pilot Three"],
  );
  assert.throws(() => parsePilotNames("x"), /line 1 is invalid/);
});

test("parses EVE inventory lines and combines duplicate item names", () => {
  assert.deepEqual(
    parseInventoryText("Tritanium\t1,200\nPyerite x 50\n25 x Mexallon\ntritanium 300"),
    [
      { name: "Tritanium", quantity: 1500 },
      { name: "Pyerite", quantity: 50 },
      { name: "Mexallon", quantity: 25 },
    ],
  );
});

test("rejects malformed or unsafe inventory lines with line numbers", () => {
  assert.throws(
    () => parseInventoryText("Tritanium 10\nBroken line"),
    /Could not read line 2/,
  );
  assert.throws(
    () => parseInventoryText("Tritanium 0"),
    /Could not read line 1/,
  );
});

test("limits the paste size and number of distinct appraisal items", () => {
  assert.throws(() => parseInventoryText("x".repeat(20001)), /too large/);
  assert.throws(
    () => parseInventoryText("Tritanium 1\nPyerite 2", 1),
    /up to 1 different items/,
  );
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

test("estimates executed volume across best priced orders", () => {
  const orders = [
    { is_buy_order: false, price: 20, volume_remain: 100 },
    { is_buy_order: false, price: 10, volume_remain: 40 },
    { is_buy_order: true, price: 15, volume_remain: 30 },
    { is_buy_order: true, price: 18, volume_remain: 50 },
  ];

  assert.deepEqual(calculateMarketOrderEstimate(orders, 60, "buy"), {
    matchedQuantity: 60,
    unfilledQuantity: 0,
    matchedTotal: 800,
    averagePrice: 800 / 60,
    total: 800,
  });
  assert.deepEqual(calculateMarketOrderEstimate(orders, 60, "sell"), {
    matchedQuantity: 60,
    unfilledQuantity: 0,
    matchedTotal: 1050,
    averagePrice: 17.5,
    total: 1050,
  });
});

test("does not imply a full quote when order volume cannot cover the inventory", () => {
  assert.deepEqual(calculateMarketOrderEstimate([
    { is_buy_order: true, price: 15, volume_remain: 3 },
  ], 5, "sell"), {
    matchedQuantity: 3,
    unfilledQuantity: 2,
    matchedTotal: 45,
    averagePrice: 15,
    total: null,
  });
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
