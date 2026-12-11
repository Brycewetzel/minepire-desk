const test = require("node:test");
const assert = require("node:assert/strict");
const { getMarketOrders } = require("../src/esi");

function jsonResponse(data, headers = {}) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

test("resolves an item and aggregates its paginated regional market orders", async (t) => {
  const originalFetch = global.fetch;
  const requestedPages = [];
  global.fetch = async (url) => {
    if (url.includes("/universe/ids/")) {
      return jsonResponse({ inventory_types: [{ id: 880001, name: "Minepire Test Widget" }] });
    }
    const page = Number(new URL(url).searchParams.get("page"));
    requestedPages.push(page);
    if (page === 1) {
      return jsonResponse([
        { is_buy_order: false, price: 20, volume_remain: 4, location_id: 1, range: "region" },
      ], { "X-Pages": "2" });
    }
    return jsonResponse([
      { is_buy_order: true, price: 19, volume_remain: 5, location_id: 2, range: "station" },
      { is_buy_order: false, price: 18, volume_remain: 3, location_id: 3, range: "region" },
    ], { "X-Pages": "2" });
  };
  t.after(() => { global.fetch = originalFetch; });

  const result = await getMarketOrders("Minepire Test Widget", 10000002);

  assert.deepEqual(requestedPages, [1, 2]);
  assert.equal(result.typeId, 880001);
  assert.equal(result.lowestSell, 18);
  assert.equal(result.highestBuy, 19);
  assert.equal(result.partial, false);
  assert.equal(result.sellOrderCount, 2);
  assert.equal(result.buyOrderCount, 1);
});

test("rejects unsupported market regions before making network requests", async () => {
  await assert.rejects(
    getMarketOrders("Minepire Unknown Region Widget", 99999999),
    /supported EVE trade regions/,
  );
});
