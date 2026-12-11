const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getMarketAppraisal,
  getMarketHistory,
  getMarketOrders,
  getNavigationRoute,
  getUniverseNames,
  getUniverseTypeDetails,
} = require("../src/esi");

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

test("resolves and caches valid inventory type names from ESI", async (t) => {
  const originalFetch = global.fetch;
  let requests = 0;
  global.fetch = async (url, options) => {
    requests += 1;
    assert.equal(new URL(url).pathname, "/latest/universe/names/");
    assert.deepEqual(JSON.parse(options.body), [990001, 990002]);
    return jsonResponse([
      { category: "inventory_type", id: 990001, name: "Minepire Name Test A" },
      { category: "solar_system", id: 990002, name: "Not an inventory type" },
      { category: "inventory_type", id: 990002, name: "Minepire Name Test B" },
    ]);
  };
  t.after(() => { global.fetch = originalFetch; });

  const [first, second] = await Promise.all([
    getUniverseNames([990002, 990001, 990001]),
    getUniverseNames([990001, 990002]),
  ]);

  assert.equal(requests, 1);
  assert.deepEqual([...first], [
    [990001, "Minepire Name Test A"],
    [990002, "Minepire Name Test B"],
  ]);
  assert.deepEqual([...second], [...first]);
});

test("gets positive item volumes and rejects malformed ESI type details", async (t) => {
  const originalFetch = global.fetch;
  const requestedIds = [];
  global.fetch = async (url) => {
    const typeId = Number(new URL(url).pathname.split("/").at(-2));
    requestedIds.push(typeId);
    return jsonResponse({
      type_id: typeId,
      name: `Minepire Volume Test ${typeId}`,
      volume: typeId === 990004 ? 0 : 1.25,
    });
  };
  t.after(() => { global.fetch = originalFetch; });

  const details = await getUniverseTypeDetails([990003, 990003]);
  assert.deepEqual(details, [{
    typeId: 990003,
    name: "Minepire Volume Test 990003",
    volume: 1.25,
  }]);
  assert.deepEqual(requestedIds, [990003]);
  await assert.rejects(
    getUniverseTypeDetails([990004]),
    /invalid item-type data/,
  );
});

test("rejects invalid universe lookup IDs before making ESI requests", async () => {
  await assert.rejects(getUniverseNames([0]), /valid EVE item IDs/);
  await assert.rejects(getUniverseTypeDetails([-1]), /valid EVE item IDs/);
});

test("rejects malformed ESI universe-name responses", async (t) => {
  const originalFetch = global.fetch;
  global.fetch = async () => jsonResponse({ names: [] });
  t.after(() => { global.fetch = originalFetch; });

  await assert.rejects(
    getUniverseNames([990006]),
    /invalid universe-name data/,
  );
});

test("appraises a multi-item paste from the selected side of a region", async (t) => {
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options = {}) => {
    const parsedUrl = new URL(url);
    calls.push({ url: parsedUrl, options });
    if (parsedUrl.pathname.endsWith("/universe/ids/")) {
      return jsonResponse({
        inventory_types: [
          { id: 880005, name: "Minepire Appraisal Tritanium" },
          { id: 880006, name: "Minepire Appraisal Pyerite" },
        ],
      });
    }

    const typeId = Number(parsedUrl.searchParams.get("type_id"));
    return jsonResponse([
      { is_buy_order: false, price: typeId === 880005 ? 4 : 12, volume_remain: 100 },
      { is_buy_order: true, price: typeId === 880005 ? 3 : 10, volume_remain: 100 },
    ], { "X-Pages": "1" });
  };
  t.after(() => { global.fetch = originalFetch; });

  const result = await getMarketAppraisal([
    { name: "Minepire Appraisal Tritanium", quantity: 100 },
    { name: "Minepire Appraisal Pyerite", quantity: 20 },
  ], 10000030, "sell");

  assert.equal(calls.filter(({ url }) => url.pathname.endsWith("/universe/ids/")).length, 1);
  assert.equal(result.regionId, 10000030);
  assert.equal(result.total, 500);
  assert.equal(result.unpricedCount, 0);
  assert.equal(result.results[0].unitPrice, 3);
  assert.equal(result.results[1].total, 200);
});

test("rejects invalid market appraisal inputs before requesting ESI", async () => {
  await assert.rejects(
    getMarketAppraisal([{ name: "Tritanium", quantity: -2 }], 10000002, "sell"),
    /positive whole-number quantity/,
  );
  await assert.rejects(
    getMarketAppraisal([{ name: "Tritanium", quantity: 2 }], 10000002, "mid"),
    /Choose whether you are buying/,
  );
});

test("reports items missing from EVE's inventory catalog without inventing a price", async (t) => {
  const originalFetch = global.fetch;
  let marketRequests = 0;
  global.fetch = async (url) => {
    if (url.includes("/universe/ids/")) {
      return jsonResponse({ inventory_types: [] });
    }
    marketRequests += 1;
    return jsonResponse([]);
  };
  t.after(() => { global.fetch = originalFetch; });

  const appraisal = await getMarketAppraisal([
    { name: "Minepire Nonexistent Item Test", quantity: 12 },
  ], 10000002, "sell");

  assert.equal(appraisal.total, null);
  assert.equal(appraisal.unpricedCount, 1);
  assert.equal(appraisal.results[0].matchedQuantity, 0);
  assert.equal(appraisal.results[0].unfilledQuantity, 12);
  assert.equal(appraisal.results[0].error, "No exact EVE item match.");
  assert.equal(marketRequests, 0);
});

test("plots a public route with system coordinates and aggregate activity", async (t) => {
  const originalFetch = global.fetch;
  const requestedRoute = [];
  const names = new Map([
    ["Minepire Route Origin", 30000142],
    ["Minepire Route Midpoint", 30000143],
    ["Minepire Route Destination", 30000144],
  ]);
  const positions = new Map([
    [30000142, [0, 0, 0]],
    [30000143, [9.4607304725808e15, 0, 0]],
    [30000144, [1.89214609451616e16, 0, 0]],
  ]);
  global.fetch = async (url, options = {}) => {
    const parsedUrl = new URL(url);
    if (parsedUrl.pathname.endsWith("/universe/ids/")) {
      const requestedName = JSON.parse(options.body)[0];
      return jsonResponse({
        systems: [{ id: names.get(requestedName), name: requestedName }],
      });
    }
    if (parsedUrl.pathname.includes("/route/")) {
      requestedRoute.push(parsedUrl.pathname);
      return jsonResponse([30000142, 30000143, 30000144]);
    }
    if (parsedUrl.pathname.includes("/universe/systems/")) {
      const systemId = Number(parsedUrl.pathname.split("/").at(-2));
      const name = [...names.entries()].find(([, id]) => id === systemId)[0];
      const [x, y, z] = positions.get(systemId);
      return jsonResponse({
        name,
        position: { x, y, z },
        security_status: 0.5,
      });
    }
    if (parsedUrl.pathname.endsWith("/universe/system_kills/")) {
      return jsonResponse([
        { system_id: 30000143, ship_kills: 7, pod_kills: 2, npc_kills: 10 },
      ], { Date: "Fri, 11 Dec 2026 16:00:00 GMT" });
    }
    throw new Error(`Unexpected ESI URL ${url}`);
  };
  t.after(() => { global.fetch = originalFetch; });

  const route = await getNavigationRoute(
    "Minepire Route Origin",
    "Minepire Route Destination",
  );

  assert.deepEqual(requestedRoute, ["/latest/route/30000142/30000144/"]);
  assert.equal(route.systems.length, 3);
  assert.equal(route.systems[1].name, "Minepire Route Midpoint");
  assert.equal(route.systems[1].shipKills, 7);
  assert.equal(route.systems[1].podKills, 2);
  assert.equal(route.systems[0].distanceToNextLy, 1);
  assert.equal(route.directDistanceLy, 2);
  assert.equal(route.fetchedAt, "Fri, 11 Dec 2026 16:00:00 GMT");
});

test("rejects invalid route requests before making ESI requests", async () => {
  await assert.rejects(
    getNavigationRoute("x", "Jita"),
    /origin solar system name/,
  );
});

test("rejects an oversized route before requesting per-system map data", async (t) => {
  const originalFetch = global.fetch;
  let systemRequests = 0;
  global.fetch = async (url, options = {}) => {
    const parsedUrl = new URL(url);
    if (parsedUrl.pathname.endsWith("/universe/ids/")) {
      const name = JSON.parse(options.body)[0];
      return jsonResponse({
        systems: [{ id: name === "Minepire Long Route Origin" ? 30000145 : 30000146, name }],
      });
    }
    if (parsedUrl.pathname.includes("/route/")) {
      return jsonResponse(Array.from({ length: 61 }, (_, index) => 30000150 + index));
    }
    if (parsedUrl.pathname.includes("/universe/systems/")) systemRequests += 1;
    return jsonResponse([]);
  };
  t.after(() => { global.fetch = originalFetch; });

  await assert.rejects(
    getNavigationRoute("Minepire Long Route Origin", "Minepire Long Route Destination"),
    /longer than 60 systems/,
  );
  assert.equal(systemRequests, 0);
});
