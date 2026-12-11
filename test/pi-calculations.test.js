const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateExtractorProgram,
  calculateMarketCap,
  calculatePaybackDays,
  calculatePiProduction,
} = require("../src/pi-calculations");

const catalog = {
  items: [
    { typeId: 1, name: "Reactive Gas" },
    { typeId: 2, name: "Ionic Solution" },
    { typeId: 3, name: "Synthetic Compound" },
    { typeId: 4, name: "Composite Alloy" },
  ],
  recipes: [
    {
      schematicId: 10,
      name: "Synthetic Compound",
      cycleTimeSeconds: 3600,
      facilityTypeIds: [500],
      inputs: [{ typeId: 1, quantity: 2 }],
      outputs: [{ typeId: 3, quantity: 1 }],
    },
    {
      schematicId: 20,
      name: "Composite Alloy",
      cycleTimeSeconds: 7200,
      facilityTypeIds: [500],
      inputs: [
        { typeId: 3, quantity: 2 },
        { typeId: 2, quantity: 3 },
      ],
      outputs: [{ typeId: 4, quantity: 1 }],
    },
  ],
  facilityTypes: [{ typeId: 500, name: "Barren Advanced Industry Facility", basePrice: 50000 }],
};

const plan = {
  pilots: ["Pilot One", "Pilot Two"],
  maxColoniesPerPilot: 3,
  processorsPerFactoryColony: 3,
  targetTypeId: 4,
  factoryPlanetType: "Barren",
  targetUnitsPerDay: 2,
  haulingCapacityM3: 50,
  additionalSetupCapital: 25000,
  dailyOperatingCosts: 100,
  colonies: [
    {
      pilot: "Pilot One",
      system: "Jita",
      planet: "Jita IV",
      typeId: 1,
      firstCycleYield: 1000,
      cycleTimeMinutes: 1440,
      programHours: 24,
      storageCapacityM3: 100000000,
      setupCapital: 100000,
    },
    {
      pilot: "Pilot Two",
      system: "Jita",
      planet: "Jita V",
      typeId: 2,
      firstCycleYield: 1000,
      cycleTimeMinutes: 1440,
      programHours: 24,
      storageCapacityM3: 100000000,
      setupCapital: 100000,
    },
  ],
};

test("models extractor output with the official EVE extraction decay and noise factors", () => {
  const result = calculateExtractorProgram(6965, 30, 24);
  assert.equal(result.cycles, 48);
  assert.equal(result.totalUnits, 513235);
  assert.equal(result.unitsPerDay, 513235);
});

test("rejects extractor programs shorter than a cycle and unsafe settings", () => {
  assert.throws(() => calculateExtractorProgram(100, 60, 0.5), /at least one full cycle/);
  assert.throws(() => calculateExtractorProgram(-1, 60, 24), /is invalid/);
});

test("builds recipe chains, budgets processors, allocates factory colonies, and prices setup", () => {
  const result = calculatePiProduction(plan, catalog, {
    1: 0.01,
    2: 0.01,
    3: 0.5,
    4: 2,
  });

  assert.equal(result.targetName, "Composite Alloy");
  assert.equal(result.targetRequestedUnitsPerDay, 2);
  assert.equal(result.targetProducedUnitsPerDay, 2);
  assert.equal(result.rawSupplyShortfall, false);
  assert.equal(result.stages.length, 2);
  assert.equal(result.stages.find((stage) => stage.schematicId === 10).cycles, 4);
  assert.equal(result.stages.find((stage) => stage.schematicId === 20).cycles, 2);
  assert.equal(result.totalProcessors, 2);
  assert.equal(result.factoryColonyCount, 1);
  assert.equal(result.totalColonies, 3);
  assert.equal(result.additionalPilotsNeeded, 0);
  assert.equal(result.setupCapital, 325000);
  assert.equal(result.setupCapitalComplete, true);
  assert.equal(result.transferLoadsPerDay, 1);
  assert.ok(result.stages.every((stage) => stage.facility.name.startsWith("Barren ")));
});

test("caps recipe output to available P0 supply and reports required resources", () => {
  const constrainedPlan = {
    ...plan,
    targetUnitsPerDay: 100,
    colonies: plan.colonies.map((colony) => ({
      ...colony,
      firstCycleYield: 1,
    })),
  };
  const result = calculatePiProduction(constrainedPlan, catalog, { 1: 0.01, 2: 0.01, 3: 0.5, 4: 2 });

  assert.equal(result.rawSupplyShortfall, true);
  assert.ok(result.targetProducedUnitsPerDay < 100);
  assert.ok(result.rawMaterials.some((material) =>
    material.requiredUnits > material.availableUnits
    && material.actualRequiredUnits <= material.availableUnits,
  ));
});

test("requires additional pilots when extractor and factory colonies exceed pilot capacity", () => {
  const crowdedPlan = {
    ...plan,
    processorsPerFactoryColony: 1,
    maxColoniesPerPilot: 1,
  };
  const result = calculatePiProduction(crowdedPlan, catalog, { 1: 0.01, 2: 0.01, 3: 0.5, 4: 2 });

  assert.equal(result.additionalPilotsNeeded, 2);
  assert.equal(result.pilotAllocations.length, 3);
  assert.equal(result.pilotAllocations.at(-1).factoryColonies, 2);
});

test("rejects a factory planet class that has no compatible SDE facilities", () => {
  assert.throws(
    () => calculatePiProduction({ ...plan, factoryPlanetType: "Temperate" }, catalog),
    /cannot run every recipe/,
  );
});

test("rejects duplicate extraction colonies on the same pilot's planet", () => {
  const duplicatePlanetPlan = {
    ...plan,
    colonies: [
      plan.colonies[0],
      { ...plan.colonies[1], pilot: "Pilot One", planet: "jita iv" },
    ],
  };
  assert.throws(
    () => calculatePiProduction(duplicatePlanetPlan, catalog),
    /more than one extraction colony/,
  );
});

test("rejects setup-cost overflow instead of returning an infinite estimate", () => {
  const extremePlan = {
    ...plan,
    colonies: plan.colonies.map((colony) => ({
      ...colony,
      setupCapital: 1e308,
    })),
  };
  assert.throws(
    () => calculatePiProduction(extremePlan, catalog),
    /setup capital total exceeds/,
  );
});

test("summarizes very large additional-pilot requirements without expanding one row per pilot", () => {
  const largePlan = {
    ...plan,
    targetUnitsPerDay: 1_000_000_000,
    colonies: plan.colonies.map((colony) => ({
      ...colony,
      firstCycleYield: 1_000_000_000_000,
    })),
  };
  const result = calculatePiProduction(largePlan, catalog);

  assert.ok(result.additionalPilotsNeeded > 1_000_000);
  assert.equal(result.pilotAllocations.length, 3);
});

test("calculates a market cap and only reports payback for positive net daily value", () => {
  assert.equal(calculateMarketCap(1000, 250, 10), 25);
  assert.equal(calculateMarketCap(10, 0, 10), 0);
  assert.equal(calculatePaybackDays(1000, 300, 100), 5);
  assert.equal(calculatePaybackDays(1000, 100, 100), null);
  assert.equal(calculatePaybackDays(Number.MAX_VALUE, Number.MIN_VALUE), null);
});
