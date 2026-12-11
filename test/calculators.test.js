const test = require("node:test");
const assert = require("node:assert/strict");

function calculatePayout(quantity, price, payoutPercent) {
  if (![quantity, price, payoutPercent].every(Number.isFinite)) return 0;
  if (quantity < 0 || price < 0 || payoutPercent < 0 || payoutPercent > 100) return 0;
  return quantity * price * (payoutPercent / 100);
}

test("calculates an exact buyback payout", () => {
  assert.equal(calculatePayout(281, 165000, 100), 46365000);
});

test("applies payout percentage", () => {
  assert.equal(calculatePayout(100, 1000, 90), 90000);
});

test("rejects invalid payout percentages", () => {
  assert.equal(calculatePayout(100, 1000, 101), 0);
});
