import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FoundryGPTCore } from "../scripts/core.js";
import { buildWorldPlan, createProceduralWorld, enrichWorld, worldLocationPages, worldTileCount } from "../scripts/generators/world.js";
import { addWorldSceneButtons, bindWorldControls, worldSceneRequest, linkWorldScene } from "../scripts/generators/world-ui.js";
import "./support/bundled-data.js";

function installFoundry(t) {
  let nextJournalId = 0;
  const assign = (target, changes) => {
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      let object = target;
      for (const key of keys.slice(0, -1)) object = object[key] ??= {};
      object[keys.at(-1)] = structuredClone(value);
    }
  };
  class Journal {
    constructor(data) {
      Object.assign(this, structuredClone(data));
      this.id = `world${++nextJournalId}`;
      this.isOwner = true;
      this.sheet = { render() {} };
      this.pages = [];
      this.pages.contents = this.pages;
    }
    async update(changes) { assign(this, changes); }
    async createEmbeddedDocuments(_type, data) {
      for (const entry of data) {
        const page = structuredClone(entry);
        page.id = `page${this.pages.length}`;
        page.uuid = `JournalEntry.${this.id}.JournalEntryPage.${page.id}`;
        page.update = async changes => assign(page, changes);
        this.pages.push(page);
      }
    }
    async updateEmbeddedDocuments(_type, changes) {
      for (const { _id, ...update } of changes) await this.pages.find(page => page.id === _id).update(update);
    }
  }
  const globals = {
    foundry: { utils: { escapeHTML: value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") } },
    game: { folders: { find: () => ({ id: "folder" }) } },
    CONST: { JOURNAL_ENTRY_PAGE_FORMATS: { HTML: 1 } },
    JournalEntry: { create: async data => new Journal(data) }
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
}

function setupGenerator() {
  const generator = FoundryGPTCore.defaultGenerators().world;
  const lists = FoundryGPTCore.listsWithThemes(FoundryGPTCore.defaultLists(), { Fantasy: true, "Sci-Fi": false });
  return { generator, lists };
}

const layout = (blockCount, surroundingLayers = 0, borderTiles = 0) => ({ blockCount, surroundingLayers, borderTiles });

test("world controls validate their bounds and procedural plans are connected and reproducible", () => {
  const { generator, lists } = setupGenerator();
  const slider = generator.options[0];
  assert.equal(FoundryGPTCore.sliderValue(slider, "1000"), 1000);
  for (const value of [0, 1001, 1.5, ""]) assert.throws(() => FoundryGPTCore.sliderValue(slider, value), /Invalid value/);
  const bad = structuredClone(generator);
  bad.options[0].max = 999;
  assert.throws(() => FoundryGPTCore.validateGenerator("world", bad), /layered sliders/);
  bad.options[0].max = 1000;
  bad.options[0].disableWithLists = true;
  assert.throws(() => FoundryGPTCore.validateGenerator("world", bad), /layered sliders/);
  lists.worldTerrain.disabledOptions = ["Forest"];
  for (const count of [1, 1000]) {
    const options = layout(count);
    const plan = buildWorldPlan(generator, options, lists, "A world", 123);
    assert.deepEqual(plan, buildWorldPlan(generator, options, lists, "A world", 123));
    assert.equal(plan.tiles.length, count);
    assert.ok(plan.tiles.every(tile => [tile.selections.worldTerrain].flat()
      .every(value => !["Forest", "Space", "Artificial habitat"].includes(value))));
    const seen = new Set([1]);
    const queue = [1];
    for (const id of queue) {
      for (const neighbor of plan.tiles[id - 1].neighbors) {
        assert.ok(plan.tiles[neighbor - 1].neighbors.includes(id));
        if (!seen.has(neighbor)) { seen.add(neighbor); queue.push(neighbor); }
      }
    }
    assert.equal(seen.size, count);
  }
});

test("world grids have unique positions, cardinal links, and complete reachability", () => {
  const { generator, lists } = setupGenerator();
  const cases = [
    layout(1, 0, 20), layout(2, 1, 1), layout(2, 0, 20),
    layout(2, 2, 2), layout(1000), layout(334, 0, 2), layout(1, 15, 20)
  ];
  for (const options of cases) {
    for (const seed of [1, 123, 456]) {
      const plan = buildWorldPlan(generator, options, lists, "", seed);
      assert.equal(new Set(plan.tiles.map(tile => `${tile.position.x},${tile.position.y}`)).size, worldTileCount(options));
      const visited = new Set([1]);
      const queue = [1];
      for (const id of queue) {
        const tile = plan.tiles[id - 1];
        for (const neighbor of tile.neighbors) {
          const adjacent = plan.tiles[neighbor - 1];
          assert.equal(Math.abs(tile.position.x - adjacent.position.x) + Math.abs(tile.position.y - adjacent.position.y), 1);
          assert.ok(adjacent.neighbors.includes(id));
          if (!visited.has(neighbor)) { visited.add(neighbor); queue.push(neighbor); }
        }
      }
      assert.equal(visited.size, worldTileCount(options));
      assert.ok(plan.blocks.every(block => visited.has(block.center)));
    }
  }
});

test("diagonal tiles share their block's root event without a diagonal connection", () => {
  const { generator, lists } = setupGenerator();
  const plan = buildWorldPlan(generator, layout(1, 1), lists, "", 42);
  const block = plan.blocks[0];
  const center = plan.tiles[block.center - 1];
  const diagonals = plan.tiles.filter(tile =>
    tile.blockId === block.id && Math.abs(tile.position.x - center.position.x) === 1
      && Math.abs(tile.position.y - center.position.y) === 1);
  assert.equal(diagonals.length, 4);
  for (const tile of diagonals) {
    assert.equal(tile.kind, "related");
    assert.equal(tile.selections.worldEvent, center.selections.worldEvent);
    assert.ok(!center.neighbors.includes(tile.id));
  }
});

test("three passes create cores, complete reference rings, and ordered border gradients", () => {
  const { generator, lists } = setupGenerator();
  generator.includeOtherLists = false;
  const options = layout(2, 3, 3);
  const plan = buildWorldPlan(generator, options, lists, "", 42);
  assert.equal(worldTileCount(options), 101);
  assert.deepEqual(plan.tiles.map(tile => tile.pass), [
    ...Array(2).fill(1), ...Array(96).fill(2), ...Array(3).fill(3)
  ]);
  for (const block of plan.blocks) {
    const center = plan.tiles[block.center - 1];
    assert.equal(center.kind, "center");
    for (const layer of [1, 2, 3]) {
      const ring = plan.tiles.filter(tile => tile.blockId === block.id && tile.layer === layer);
      assert.equal(ring.length, 8 * layer);
      for (const tile of ring) {
        assert.equal(Math.max(Math.abs(tile.position.x - center.position.x), Math.abs(tile.position.y - center.position.y)), layer);
        assert.equal(tile.variations.length, layer);
        assert.equal(new Set(tile.variations).size, layer);
        assert.equal(tile.selections.worldEvent, center.selections.worldEvent);
        for (const [key, value] of Object.entries(center.selections)) {
          assert.equal(tile.selections[key] !== value, tile.variations.includes(key));
        }
        assert.match(tile.prompt, new RegExp(`Changed ${layer} of ${layer} requested attributes`));
        assert.match(tile.prompt, new RegExp(`core tile ${block.center}`));
      }
    }
  }
  const borders = plan.tiles.filter(tile => tile.kind === "border");
  assert.deepEqual(borders.map(tile => tile.progress), [0.25, 0.5, 0.75]);
  for (const border of borders) {
    assert.deepEqual(border.selections.worldClimate, plan.blocks.map(block => block.selections.worldClimate));
    assert.equal(border.selections.worldEvent, undefined);
    assert.match(border.prompt, /Pass 3: Border tile/);
    assert.match(border.prompt, /core tile 1.*core tile 2/);
  }
});

test("world multi-select preserves checked selections through variations and border gradients", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  generator.includeOtherLists = false;
  const binding = generator.lists.find(entry => entry.key === "worldClimate");
  binding.multiSelect = true;
  lists.worldClimate = { enabled: true, options: ["Cold", "Mild", "Hot", "Excluded"], disabledOptions: ["Excluded"] };
  const ranges = { worldClimate: { min: 2, max: 2 } };
  const options = layout(2, 1, 1);
  const plan = buildWorldPlan(generator, options, lists, "", 42, ranges);
  assert.deepEqual(plan, buildWorldPlan(generator, options, lists, "", 42, ranges));
  for (const block of plan.blocks) {
    assert.equal(new Set(block.selections.worldClimate).size, 2);
    assert.ok(block.selections.worldClimate.every(value => value !== "Excluded"));
    for (const tile of plan.tiles.filter(entry => entry.blockId === block.id && entry.kind === "related")) {
      assert.equal(tile.selections.worldClimate.length, 2);
      assert.equal(new Set(tile.selections.worldClimate).size, 2);
      const difference = tile.selections.worldClimate.filter(value => !block.selections.worldClimate.includes(value));
      assert.equal(difference.length, tile.variations.includes("worldClimate") ? 1 : 0);
    }
  }
  const border = plan.tiles.find(tile => tile.kind === "border");
  assert.deepEqual(border.selections.worldClimate, plan.blocks.map(block => block.selections.worldClimate));
  assert.match(border.prompt, /Climate: Block 1: .* \(50%\); Block 2: .* \(50%\)/);
  const journal = await createProceduralWorld({ generator, options, lists, listRanges: ranges, override: "" });
  assert.deepEqual(journal.flags.FoundryGPT.world.listRanges, ranges);
  assert.ok(worldLocationPages(journal).some(page => Array.isArray(page.flags.FoundryGPT.worldLocation.selections.worldClimate)));
});

test("centers define blocks, related tiles vary one selection, and border tiles blend both centers", () => {
  const { generator, lists } = setupGenerator();
  lists.worldClimate.disabledOptions = ["Polar and icy"];
  lists.worldEvent.disabledOptions = ["A disputed succession divides local communities"];
  const options = layout(2, 1, 2);
  for (const seed of [1, 2, 123, 456]) {
    const plan = buildWorldPlan(generator, options, lists, "", seed);
    assert.deepEqual(plan, buildWorldPlan(generator, options, lists, "", seed));
    assert.equal(plan.tiles.length, 20);
    assert.equal(plan.tiles.filter(tile => tile.kind === "border").length, (plan.blocks.length - 1) * 2);
    for (const block of plan.blocks) {
      assert.equal(block.tiles.length, 9);
      assert.ok(block.selections.worldClimate);
      assert.ok(block.selections.worldEvent);
      assert.notEqual(block.selections.worldClimate, "Polar and icy");
      assert.notEqual(block.selections.worldEvent, "A disputed succession divides local communities");
      const visited = new Set([block.center]);
      const queue = [block.center];
      assert.equal(plan.tiles[block.center - 1].kind, "center");
      assert.deepEqual(plan.tiles[block.center - 1].selections, block.selections);
      for (const id of queue) {
        const tile = plan.tiles[id - 1];
        assert.equal(tile.blockId, block.id);
        assert.equal(tile.selections.worldEvent, block.selections.worldEvent);
        assert.match(tile.prompt, /Root event:/);
        if (id !== block.center) {
          assert.equal(tile.kind, "related");
          const changed = Object.keys(block.selections).filter(key => tile.selections[key] !== block.selections[key]);
          assert.equal(changed.length, 1);
          assert.deepEqual(tile.variations, changed);
        }
        for (const neighbor of tile.neighbors) {
          if (block.tiles.includes(neighbor) && !visited.has(neighbor)) {
            visited.add(neighbor);
            queue.push(neighbor);
          }
        }
      }
      assert.equal(visited.size, block.tiles.length);
    }
    for (const tile of plan.tiles.filter(entry => entry.kind === "border")) {
      const [from, to] = tile.between.map(id => plan.blocks[id - 1]);
      assert.ok(tile.prompt.includes(from.selections.worldClimate));
      assert.ok(tile.prompt.includes(to.selections.worldClimate));
      assert.match(tile.prompt, /lull between core events/);
      assert.equal(tile.selections.worldEvent, undefined);
      for (const key of Object.keys(from.selections).filter(key => key !== "worldEvent")) {
        assert.deepEqual(tile.selections[key], [from.selections[key], to.selections[key]]);
      }
      assert.ok(tile.progress > 0 && tile.progress < 1);
    }
  }
});

test("journal tile rules can omit lists, select independently, and protect core events", () => {
  const { generator, lists } = setupGenerator();
  generator.lists.find(binding => binding.key === "worldFeature").tileRules =
    { center: "select", related: "omit", border: "omit" };
  generator.lists.find(binding => binding.key === "worldNpc").tileRules =
    { center: "omit", related: "select", border: "select" };
  FoundryGPTCore.validateGenerator("world", generator);
  const options = layout(2, 1, 1);
  const plan = buildWorldPlan(generator, options, lists, "", 42);
  assert.ok(plan.blocks.every(block => block.selections.worldFeature && !block.selections.worldNpc));
  assert.ok(plan.tiles.filter(tile => tile.kind === "related").every(tile =>
    tile.selections.worldFeature === undefined && tile.selections.worldNpc));
  assert.ok(plan.tiles.filter(tile => tile.kind === "border").every(tile =>
    tile.selections.worldFeature === undefined && tile.selections.worldNpc));
  generator.lists.find(binding => binding.key === "worldEvent").tileRules.border = "blend";
  assert.throws(() => FoundryGPTCore.validateGenerator("world", generator), /invalid tile rules/);
  generator.lists.find(binding => binding.key === "worldEvent").tileRules.border = "omit";
  generator.lists.find(binding => binding.key === "worldEvent").tileRules.related = "vary";
  assert.throws(() => FoundryGPTCore.validateGenerator("world", generator), /invalid tile rules/);
});

test("border pages identify both block selections for dynamically added lists", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  generator.lists.push(
    { key: "worldFestival", prompt: "Cultural influence: {worldFestival}.",
      tileRules: { center: "select", related: "inherit", border: "blend" } },
    { key: "worldPrivate", prompt: "Private: {worldPrivate}.",
      tileRules: { center: "select", related: "inherit", border: "omit" } },
    { key: "worldDisabled", prompt: "Disabled: {worldDisabled}." }
  );
  lists.worldFestival = { label: "Festival", enabled: true, generators: ["world"], options: ["Moon & stars", "Sun <festival>"] };
  lists.worldRoute = { label: "Travel route", enabled: true, generators: ["world"], options: ["Old road"] };
  lists.worldPrivate = { label: "Private detail", enabled: true, generators: ["world"], options: ["Hidden"] };
  lists.worldDisabled = { label: "Disabled detail", enabled: false, generators: ["world"], options: ["Excluded"] };
  const journal = await createProceduralWorld({
    generator, options: layout(2, 1, 1), lists, override: ""
  });
  const pages = worldLocationPages(journal);
  const border = pages.find(page => page.flags.FoundryGPT.worldLocation.kind === "border");
  const location = border.flags.FoundryGPT.worldLocation;
  const centers = location.between.map(id => pages.find(page =>
    page.flags.FoundryGPT.worldLocation.kind === "center" && page.flags.FoundryGPT.worldLocation.blockId === id));
  const selections = centers.map(page => page.flags.FoundryGPT.worldLocation.selections);
  const escape = foundry.utils.escapeHTML;
  for (const [key, prefix] of [["worldFestival", "[Festival] Cultural influence"], ["worldRoute", "Travel route"]]) {
    const [first, second] = selections.map(selection => selection[key]);
    assert.deepEqual(location.selections[key], [first, second]);
    assert.ok(border.text.content.includes(`${prefix}: Block ${location.between[0]}: ${escape(first)} (50%); Block ${location.between[1]}: ${escape(second)} (50%).`));
  }
  assert.equal(location.selections.worldPrivate, undefined);
  assert.equal(location.selections.worldDisabled, undefined);
  assert.equal(location.selections.worldEvent, undefined);
  assert.doesNotMatch(border.text.content, /Private detail|Disabled detail|Root event:/);
});

test("related tiles stay unchanged when no enabled alternative is available", () => {
  const { generator, lists } = setupGenerator();
  generator.includeOtherLists = false;
  for (const binding of generator.lists) {
    const list = lists[binding.key];
    list.options = [list.options.find(option => typeof option === "string")];
  }
  const plan = buildWorldPlan(generator, layout(1, 1), lists, "", 8);
  assert.equal(plan.shortfalls, 8);
  assert.ok(plan.tiles.filter(tile => tile.kind === "related").every(tile => {
    assert.deepEqual(tile.variations, []);
    assert.match(tile.prompt, /Changed 0 of 1 requested attributes \(not enough enabled alternatives\)/);
    return JSON.stringify(tile.selections) === JSON.stringify(plan.blocks[0].selections);
  }));
});

test("legacy world profiles still treat world events as inherited core events", () => {
  const { generator, lists } = setupGenerator();
  for (const binding of generator.lists) delete binding.tileRules;
  const plan = buildWorldPlan(generator, layout(2, 1, 1), lists, "", 42);
  for (const tile of plan.tiles) {
    if (tile.kind === "border") assert.equal(tile.selections.worldEvent, undefined);
    else assert.equal(tile.selections.worldEvent, plan.blocks[tile.blockId - 1].selections.worldEvent);
  }
});

test("block settings reject oversized layouts and support zero borders and disabled lists", () => {
  const { generator, lists } = setupGenerator();
  assert.throws(() => buildWorldPlan(generator, layout(2, 15, 0), lists, ""), /limit is 1000/);
  assert.throws(() => buildWorldPlan(generator, layout(0, 0, 0), lists, ""), /Invalid world block count/);
  const plan = buildWorldPlan(generator, layout(2, 1), {}, "", 42);
  assert.equal(plan.blocks.length, 2);
  assert.equal(plan.tiles.filter(tile => tile.kind === "border").length, 0);
  assert.ok(plan.blocks.every(block => Object.keys(block.selections).length === 0));
  assert.ok(plan.tiles.some(tile => tile.neighbors.some(id => plan.tiles[id - 1].blockId !== tile.blockId)));
});

test("world controls create multiple journals before selecting one for AI", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  generator.lists.find(binding => binding.key === "worldClimate").multiSelect = true;
  const journals = new Map();
  const create = globalThis.JournalEntry.create;
  globalThis.JournalEntry.create = async data => {
    const journal = await create(data);
    journals.set(journal.id, journal);
    return journal;
  };
  game.journal = { get: id => journals.get(id) };
  game.settings = { get: () => false };
  foundry.applications = { api: { DialogV2: { confirm: async () => true } } };
  const warnings = [];
  globalThis.ui = { notifications: { info() {}, warn(message) { warnings.push(message); }, error(message) { assert.fail(message); } } };
  t.after(() => { delete globalThis.ui; });
  const handlers = {};
  const fields = {
    '[name="override"]': { value: "First world" },
    '[name="worldJournal"]': { value: "", addEventListener: (_name, callback) => { handlers.select = callback; } },
    '[data-action="create-world"]': { addEventListener: (_name, callback) => { handlers.create = callback; } },
    '[data-action="enrich-world"]': { addEventListener: (_name, callback) => { handlers.enrich = callback; } },
    "[data-generation-status]": {}
  };
  const app = {
    element: { querySelector: selector => fields[selector] }, type: "world",
    optionValues: layout(2), disableLists: false,
    listRanges: { worldClimate: { min: 2, max: 2 } },
    async applyOptionSelections() {}, render() {}
  };
  const calls = [];
  bindWorldControls(app, {
    getGenerator: () => generator,
    resolveInputs: () => ({ lists: app.disableLists ? {} : lists, selectedOptions: app.optionValues }),
    provider: () => ({ generateText: async prompt => {
      calls.push(prompt);
      if (!prompt.includes("Edited location pages (HTML):")) return "Prepared context";
      const batch = JSON.parse(prompt.split("Edited location pages (HTML):\n")[1]);
      return JSON.stringify({ locations: batch.map(page => ({ id: page.id, title: "Site", description: "Place", npcs: "None" })) });
    } }),
    reviewPrompt: async text => text, startGeneration() {}, finishGeneration() {}
  });
  await handlers.create();
  const first = app.worldJournalId;
  assert.deepEqual(journals.get(first).flags.FoundryGPT.world.listRanges, app.listRanges);
  assert.equal(worldLocationPages(journals.get(first))[0].flags.FoundryGPT.worldLocation.selections.worldClimate.length, 2);
  fields['[name="override"]'].value = "Second world";
  await handlers.create();
  assert.notEqual(app.worldJournalId, first);
  assert.equal(calls.length, 0);
  assert.equal(journals.size, 2);
  app.optionValues = layout(1, 1);
  app.disableLists = true;
  await handlers.create();
  assert.equal(journals.size, 3);
  assert.equal(journals.get(app.worldJournalId).flags.FoundryGPT.world.variationShortfalls, 8);
  assert.match(warnings[0], /8 reference tiles have fewer variations/);
  fields['[name="worldJournal"]'].value = first;
  await handlers.enrich();
  assert.equal(calls.length, 3);
  assert.equal(journals.get(first).flags.FoundryGPT.world.phase, "complete");
  assert.equal(journals.get(app.worldJournalId).flags.FoundryGPT.world.phase, "procedural");
});

test("world location scene button is attached once and opens the edited page", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  const journal = await createProceduralWorld({ generator, options: layout(1), lists, override: "" });
  const page = worldLocationPages(journal)[0];
  const buttons = [];
  const container = {
    querySelector: () => buttons[0],
    append: button => buttons.push(button)
  };
  const previousDocument = globalThis.document;
  const previousCss = globalThis.CSS;
  globalThis.document = { createElement: () => ({ addEventListener: (_event, callback) => { container.click = callback; } }) };
  globalThis.CSS = { escape: value => value };
  t.after(() => { globalThis.document = previousDocument; globalThis.CSS = previousCss; });
  let selected;
  const root = { querySelectorAll: () => [container] };
  addWorldSceneButtons({ document: journal }, root, value => { selected = value; });
  addWorldSceneButtons({ document: journal }, root, value => { selected = value; });
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].textContent, "Generate Scene for this Location");
  page.text.content += "<p>Edited NPC</p>";
  container.click();
  assert.match(selected.text.content, /Edited NPC/);
});

test("procedural journals are text-only, linked, editable, and do not call AI", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  const journal = await createProceduralWorld({ generator, options: layout(3), lists, override: "Floating islands" });
  assert.equal(journal.ownership.default, 0);
  assert.equal(journal.flags.FoundryGPT.world.phase, "procedural");
  assert.deepEqual(journal.flags.FoundryGPT.world.lists, lists);
  assert.equal(journal.pages.length, 4);
  for (const page of worldLocationPages(journal)) {
    assert.match(page.text.content, /(?:North|South|East|West): @UUID\[JournalEntry\./);
    assert.match(page.text.content, /Floating islands/);
    assert.equal(page.flags.FoundryGPT.worldLocation.complete, false);
    assert.equal(typeof page.flags.FoundryGPT.worldLocation.position.x, "number");
    assert.equal(typeof page.flags.FoundryGPT.worldLocation.position.y, "number");
  }
});

test("journal connection directions match persisted cardinal tile positions", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  generator.output.rules.loopChance = 1;
  const journal = await createProceduralWorld({
    generator, options: layout(1, 1), lists, override: ""
  });
  const pages = worldLocationPages(journal);
  const destinations = new Map(pages.map(page => [page.uuid, page]));
  const offsets = { North: [0, -1], South: [0, 1], East: [1, 0], West: [-1, 0] };
  const directions = new Set();
  for (const page of pages) {
    const position = page.flags.FoundryGPT.worldLocation.position;
    for (const [, direction, uuid] of page.text.content.matchAll(/<li>(North|South|East|West): @UUID\[([^\]]+)\]/g)) {
      directions.add(direction);
      const target = destinations.get(uuid);
      assert.ok(target);
      const other = target.flags.FoundryGPT.worldLocation.position;
      assert.deepEqual([other.x - position.x, other.y - position.y], offsets[direction]);
    }
  }
  assert.deepEqual([...directions].sort(), Object.keys(offsets).sort());
});

test("procedural pages persist block and border details for review and AI enrichment", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  generator.options.push({ id: "season", label: "Season", choices: ["Winter"], default: "Winter" });
  const options = { ...layout(2, 1, 1), season: "Winter" };
  const journal = await createProceduralWorld({
    generator, options, lists, override: ""
  });
  const pages = worldLocationPages(journal);
  assert.deepEqual(journal.flags.FoundryGPT.world.options, options);
  for (const page of pages) {
    assert.doesNotMatch(page.text.content, /Number of blocks:|Layers of surrounding tiles:|Border tiles between blocks:/);
    assert.match(page.text.content, /Season: Winter/);
  }
  const border = pages.find(page => page.flags.FoundryGPT.worldLocation.kind === "border");
  assert.ok(border);
  assert.deepEqual(border.flags.FoundryGPT.worldLocation.between, [1, 2]);
  assert.match(border.text.content, /Climate:/);
  assert.match(border.text.content, /lull between core events/);
  const regular = pages.find(page => page.flags.FoundryGPT.worldLocation.kind === "center");
  assert.ok(regular.flags.FoundryGPT.worldLocation.selections.worldClimate);
  assert.ok(regular.flags.FoundryGPT.worldLocation.selections.worldEvent);
  assert.match(regular.text.content, /Root event:/);
  const calls = [];
  await enrichWorld(journal, { provider: { async generateText(prompt) {
    calls.push(prompt);
    if (!prompt.includes("Edited location pages (HTML):")) return "Prepared context";
    const batch = JSON.parse(prompt.split("Edited location pages (HTML):\n")[1]);
    return JSON.stringify({ locations: batch.map(page => ({ id: page.id, title: "Site", description: "Place", npcs: "None" })) });
  } } });
  assert.match(calls[0], /"season":"Winter"/);
  for (const prompt of calls) {
    assert.doesNotMatch(prompt, /"blockCount"|"surroundingLayers"|"borderTiles"|Number of blocks:|Layers of surrounding tiles:|Border tiles between blocks:/);
  }
});

test("scene integration uses current location text and links the created scene", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  const journal = await createProceduralWorld({ generator, options: layout(1), lists, override: "" });
  const page = worldLocationPages(journal)[0];
  page.name = "Revised location";
  page.text.content += "<p>NPC: the keeper</p>";
  const previousParser = globalThis.DOMParser;
  const previousFromUuid = globalThis.fromUuid;
  globalThis.DOMParser = class {
    parseFromString(content) { return { body: { textContent: content.replace(/<[^>]+>/g, "") } }; }
  };
  globalThis.fromUuid = async uuid => uuid === page.uuid ? page : null;
  t.after(() => { globalThis.DOMParser = previousParser; globalThis.fromUuid = previousFromUuid; });
  assert.match(worldSceneRequest(page), /Revised location/);
  assert.match(worldSceneRequest(page), /NPC: the keeper/);
  await linkWorldScene(page.uuid, { name: "Map", document: { uuid: "Scene.created" } });
  assert.match(page.text.content, /@UUID\[Scene.created\]\{Open generated scene\}/);
  await assert.rejects(() => linkWorldScene("missing", { document: { uuid: "Scene.created" } }), /scene was created/);
});

test("a procedural world can persist 1000 distinct location pages", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  const progress = [];
  const journal = await createProceduralWorld({
    generator, options: layout(1000), lists, override: "",
    onProgress: (...entry) => progress.push(entry)
  });
  const locations = worldLocationPages(journal);
  assert.equal(locations.length, 1000);
  assert.equal(new Set(locations.map(page => page.id)).size, 1000);
  assert.equal(new Set(locations.map(page => page.flags.FoundryGPT.worldLocation.id)).size, 1000);
  assert.equal(journal.flags.FoundryGPT.world.phase, "procedural");
  assert.deepEqual(progress.at(-1), ["Linking locations", 1000, 1000]);
});

test("AI batches persist per page and resume after interruption using current edits", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  generator.output.rules.batchSize = 2;
  const journal = await createProceduralWorld({ generator, options: layout(4), lists, override: "Original concept" });
  const pages = worldLocationPages(journal);
  pages[0].text.content += "<p>GM edit before AI</p>";
  let fail = true;
  const update = pages[1].update;
  pages[1].update = async changes => {
    if (fail && changes["flags.FoundryGPT.worldLocation.complete"]) { fail = false; throw new Error("interrupted"); }
    await update(changes);
  };
  const calls = [];
  const provider = { async generateText(prompt) {
    calls.push(prompt);
    if (prompt.includes("Edited location pages (HTML):")) {
      const batch = JSON.parse(prompt.split("Edited location pages (HTML):\n")[1]);
      return JSON.stringify({ locations: batch.map(page => ({
        id: page.id, title: `Site ${page.id}`, description: `Description <${page.id}>`, npcs: "A guide"
      })) });
    }
    return calls.length === 1 ? "Prepared world prompt" : "A shared world bible";
  } };
  await assert.rejects(() => enrichWorld(journal, { provider }), /interrupted/);
  assert.match(calls[1], /GM edit before AI/);
  assert.equal(pages[0].flags.FoundryGPT.worldLocation.complete, true);
  assert.equal(pages[1].flags.FoundryGPT.worldLocation.complete, false);
  assert.match(pages[0].text.content, /GM edit before AI/);
  assert.match(pages[0].text.content, /&lt;1&gt;/);
  assert.match(journal.pages[0].text.content, /A shared world bible/);
  pages[1].text.content += "<p>GM edit before resuming</p>";
  const before = calls.length;
  const result = await enrichWorld(journal, { provider });
  assert.deepEqual(result, { completed: 4, total: 4 });
  assert.equal(calls.length - before, 2);
  assert.match(calls[before], /GM edit before resuming/);
  assert.doesNotMatch(calls[before], /GM edit before AI/);
  assert.equal(journal.flags.FoundryGPT.world.phase, "complete");
  assert.ok(pages.every(page => page.flags.FoundryGPT.worldLocation.complete));
  assert.match(pages[1].text.content, /GM edit before resuming/);
});

test("legacy procedural journals can still resume AI enrichment", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  const journal = await createProceduralWorld({ generator, options: layout(2), lists, override: "" });
  const source = readFileSync(new URL("../packs/foundrygpt-attributes.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line));
  const legacy = source.find(entry => entry._id === "fgptWorldProf001");
  journal.flags.FoundryGPT.world.generator = JSON.parse(legacy.pages[0].text.content.replace(/^<pre>|<\/pre>$/g, "")).world;
  journal.flags.FoundryGPT.world.options = { tileCount: 2 };
  delete journal.flags.FoundryGPT.world.tileCount;
  const provider = { async generateText(prompt) {
    if (!prompt.includes("Edited location pages (HTML):")) return "Prepared context";
    const batch = JSON.parse(prompt.split("Edited location pages (HTML):\n")[1]);
    return JSON.stringify({ locations: batch.map(page => ({ id: page.id, title: "Site", description: "Place", npcs: "None" })) });
  } };
  assert.deepEqual(await enrichWorld(journal, { provider }), { completed: 2, total: 2 });
});

test("AI batches receive individual reference changes and border gradients", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  generator.output.rules.batchSize = 20;
  const journal = await createProceduralWorld({ generator, options: layout(2, 1, 1), lists, override: "" });
  let pages;
  const provider = { async generateText(prompt) {
    if (!prompt.includes("Edited location pages (HTML):")) return "Prepared context";
    pages = JSON.parse(prompt.split("Edited location pages (HTML):\n")[1]);
    return JSON.stringify({ locations: pages.map(page => ({ id: page.id, title: "Site", description: "Place", npcs: "None" })) });
  } };
  await enrichWorld(journal, { provider });
  assert.equal(pages.length, 19);
  const reference = pages.find(page => page.content.includes("Pass 2:"));
  assert.match(reference.content, /layer 1 from core tile \d/);
  assert.match(reference.content, /Changed 1 of 1 requested attributes/);
  const border = pages.find(page => page.content.includes("Pass 3:"));
  assert.match(border.content, /between block 1 .* and block 2/);
  assert.match(border.content, /Block 1: .* \(50%\); Block 2: .* \(50%\)/);
});

test("invalid AI batches do not mark any location complete", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  const journal = await createProceduralWorld({ generator, options: layout(2), lists, override: "" });
  let calls = 0;
  const provider = { async generateText() {
    calls++;
    return calls < 3 ? "prepared" : JSON.stringify({ locations: [
      { id: 1, title: "One", description: "Description", npcs: "None" },
      { id: 1, title: "Duplicate", description: "Description", npcs: "None" }
    ] });
  } };
  await assert.rejects(() => enrichWorld(journal, { provider }), /invalid or duplicate/);
  assert.ok(worldLocationPages(journal).every(page => !page.flags.FoundryGPT.worldLocation.complete));
});

test("canceling prompt review does not start the world bible or locations", async t => {
  installFoundry(t);
  const { generator, lists } = setupGenerator();
  const journal = await createProceduralWorld({ generator, options: layout(1), lists, override: "" });
  let requests = 0;
  const result = await enrichWorld(journal, {
    provider: { generateText: async () => { requests++; return "Prepared"; } },
    reviewPrompt: async () => null
  });
  assert.equal(result, null);
  assert.equal(requests, 1);
  assert.equal(journal.flags.FoundryGPT.world.preparedPrompt, undefined);
  assert.equal(worldLocationPages(journal)[0].flags.FoundryGPT.worldLocation.complete, false);
});
