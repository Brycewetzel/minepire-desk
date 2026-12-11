const test = require("node:test");
const assert = require("node:assert/strict");
const { getPlanetaryCatalog } = require("../src/sde");

function jsonResponse(data) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

test("rejects incomplete schematic records before making ESI requests", async (t) => {
  const originalFetch = global.fetch;
  const release = "20261211T110725Z";
  let esiRequests = 0;
  global.fetch = async (url) => {
    const parsedUrl = new URL(url);
    if (parsedUrl.pathname.endsWith("/latest/")) {
      return jsonResponse({
        release,
        tables: {
          planetSchematics: {
            jsonl: { url: `https://sde.evetech.net/tranquility/${release}/planetSchematics.jsonl` },
          },
          types: {
            record: {
              urlTemplate: `https://sde.evetech.net/tranquility/${release}/types/{key}.json`,
            },
          },
        },
      });
    }
    if (parsedUrl.pathname.endsWith("/planetSchematics.jsonl")) {
      return new Response(`${JSON.stringify({
        schematicID: 1,
        cycleTime: 3600,
        name: { en: "Incomplete recipe" },
        types: [
          { typeID: 2, isInput: true, quantity: 40 },
          { typeID: 3, isInput: false, quantity: 5 },
        ],
      })}\n`, { status: 200 });
    }
    esiRequests += 1;
    throw new Error(`Unexpected request: ${url}`);
  };
  t.after(() => { global.fetch = originalFetch; });

  await assert.rejects(
    getPlanetaryCatalog(),
    /incomplete PI recipe data/,
  );
  assert.equal(esiRequests, 0);
});

test("loads recipe, commodity, and facility data from one official SDE release", async (t) => {
  const originalFetch = global.fetch;
  const release = "20261211T110725Z";
  const requestedUrls = [];
  global.fetch = async (url, options = {}) => {
    const parsedUrl = new URL(url);
    requestedUrls.push(parsedUrl);
    if (parsedUrl.pathname.endsWith("/latest/")) {
      return jsonResponse({
        release,
        buildNumber: 3820848,
        releaseDate: "2026-12-11T11:07:25Z",
        tables: {
          planetSchematics: {
            jsonl: { url: `https://sde.evetech.net/tranquility/${release}/planetSchematics.jsonl` },
          },
          types: {
            record: {
              urlTemplate: `https://sde.evetech.net/tranquility/${release}/types/{key}.json`,
            },
          },
        },
      });
    }
    if (parsedUrl.pathname.endsWith("/planetSchematics.jsonl")) {
      return new Response(`${JSON.stringify({
        schematicID: 1,
        cycleTime: 3600,
        name: { en: "Test PI product" },
        pins: [99],
        types: [
          { typeID: 2, isInput: true, quantity: 40 },
          { typeID: 3, isInput: false, quantity: 5 },
        ],
      })}\n`, { status: 200 });
    }
    if (parsedUrl.pathname.endsWith("/universe/names/")) {
      assert.deepEqual(JSON.parse(options.body), [2, 3, 99]);
      return jsonResponse([
        { category: "inventory_type", id: 2, name: "Test P0 input" },
        { category: "inventory_type", id: 3, name: "Test P1 output" },
        { category: "inventory_type", id: 99, name: "Test processor" },
      ]);
    }
    if (parsedUrl.pathname.endsWith("/types/99.json")) {
      return jsonResponse({ typeID: 99, basePrice: 125000 });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  t.after(() => { global.fetch = originalFetch; });

  const catalog = await getPlanetaryCatalog();

  assert.equal(catalog.release, release);
  assert.equal(catalog.buildNumber, 3820848);
  assert.equal(catalog.recipes[0].name, "Test PI product");
  assert.deepEqual(catalog.recipes[0].inputs, [{
    typeId: 2,
    name: "Test P0 input",
    quantity: 40,
  }]);
  assert.deepEqual(catalog.rawMaterials, [{ typeId: 2, name: "Test P0 input" }]);
  assert.equal(catalog.facilityTypes[0].basePrice, 125000);
  assert.ok(requestedUrls.every((url) =>
    url.hostname === "sde.evetech.net" || url.hostname === "esi.evetech.net",
  ));
});
