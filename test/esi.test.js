const test = require("node:test");
const assert = require("node:assert/strict");
const { getMarketHistory, getMarketOrders } = require("../src/esi");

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

test("expires cached market results when ESI's Expires header is in the past", async (t) => {
  const originalFetch = global.fetch;
  let nameLookups = 0;
  global.fetch = async (url) => {
    if (url.includes("/universe/ids/")) {
      nameLookups += 1;
      return jsonResponse({
        inventory_types: [{ id: 880002, name: "Minepire Expiring Cache Widget" }],
      }, { Expires: "Thu, 01 Jan 1970 00:00:00 GMT" });
    }
    return jsonResponse([], {
      "X-Pages": "1",
      Expires: "Thu, 01 Jan 1970 00:00:00 GMT",
    });
  };
  t.after(() => { global.fetch = originalFetch; });

  await getMarketOrders("Minepire Expiring Cache Widget", 10000002);
  await getMarketOrders("Minepire Expiring Cache Widget", 10000002);

  assert.equal(nameLookups, 2);
});

test("coalesces concurrent market lookups for the same item and region", async (t) => {
  const originalFetch = global.fetch;
  let nameLookups = 0;
  let marketLookups = 0;
  global.fetch = async (url) => {
    if (url.includes("/universe/ids/")) {
      nameLookups += 1;
      return jsonResponse({
        inventory_types: [{ id: 880003, name: "Minepire Coalesced Widget" }],
      });
    }
    marketLookups += 1;
    return jsonResponse([]);
  };
  t.after(() => { global.fetch = originalFetch; });

  const results = await Promise.all([
    getMarketOrders("Minepire Coalesced Widget", 10000002),
    getMarketOrders("Minepire Coalesced Widget", 10000002),
  ]);

  assert.equal(nameLookups, 1);
  assert.equal(marketLookups, 1);
  assert.deepEqual(results[0], results[1]);
});

test("explains ESI rate limits and provides the retry delay", async (t) => {
  const originalFetch = global.fetch;
  global.fetch = async () => new Response("Rate limited", {
    status: 429,
    headers: { "Retry-After": "2" },
  });
  t.after(() => { global.fetch = originalFetch; });

  await assert.rejects(
    getMarketOrders("Minepire Rate Limited Widget", 10000002),
    /rate-limiting requests\. Try again in about 2 seconds/,
  );
});

test("loads recent regional market history for a valid EVE item", async (t) => {
  const originalFetch = global.fetch;
  let requestedUrl;
  global.fetch = async (url) => {
    requestedUrl = new URL(url);
    return jsonResponse([
      { date: "2026-12-10", average: 12, highest: 14, lowest: 10, volume: 25, order_count: 7 },
    ]);
  };
  t.after(() => { global.fetch = originalFetch; });

  const result = await getMarketHistory(880004, 10000002);

  assert.equal(requestedUrl.pathname, "/latest/markets/10000002/history/");
  assert.equal(requestedUrl.searchParams.get("type_id"), "880004");
  assert.equal(result.regionId, 10000002);
  assert.equal(result.points.length, 1);
  assert.equal(result.points[0].average, 12);
});

test("rejects invalid item IDs before requesting market history", async () => {
  await assert.rejects(
    getMarketHistory(0, 10000002),
    /valid EVE item/,
  );
});
