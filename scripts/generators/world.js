import { FoundryGPTCore } from "../core.js";
import { generationFolder, renderPrompt } from "./common.js";

const running = new Set();
const CHUNK_SIZE = 100;
const PROCEDURAL_OPTIONS = new Set(["tileCount", "blockMin", "blockMax", "borderTiles"]);

function randomSeed() {
  const values = new Uint32Array(1);
  globalThis.crypto.getRandomValues(values);
  return values[0];
}

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

export function buildWorldPlan(generator, options, lists, override, seed = randomSeed()) {
  const count = Number(options.tileCount);
  if (!Number.isInteger(count) || count < 1 || count > 1000) throw new Error("A world must have between 1 and 1000 tiles.");
  const setting = (id, fallback, min, max) => {
    const option = generator.options.find(entry => entry.id === id);
    const value = options[id] ?? option?.default ?? fallback;
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) throw new Error(`Invalid world ${id}.`);
    return number;
  };
  const min = setting("blockMin", 1, 1, 1000);
  const max = setting("blockMax", 6, 1, 1000);
  const borderSize = setting("borderTiles", 1, 0, 20);
  if (min > max) throw new Error("Minimum block size cannot exceed maximum block size.");
  const possible = [];
  for (let blocks = 1; blocks <= count; blocks++) {
    const regular = count - (blocks - 1) * borderSize;
    if (regular >= blocks * min && regular <= blocks * max) possible.push(blocks);
  }
  if (!possible.length) throw new Error("The tile count cannot be divided into blocks of the selected size with this many border tiles.");
  const rng = seededRandom(seed);
  const blockCount = possible[FoundryGPTCore.randomIndex(possible.length, rng)];
  let remaining = count - (blockCount - 1) * borderSize;
  const available = FoundryGPTCore.generatorLists("world", generator, lists, options);
  const bindings = new Map(generator.lists.map(binding => [binding.key, binding]));
  const rulesFor = key => bindings.get(key)?.tileRules ?? (key === "worldEvent"
    ? { center: "select", related: "inherit", border: "omit", coreEvent: true }
    : { center: "select", related: "vary", border: "blend" });
  const baseGenerator = { ...generator, options: generator.options.filter(option => !PROCEDURAL_OPTIONS.has(option.id)),
    lists: [], includeOtherLists: false };
  const basePrompt = FoundryGPTCore.buildGeneratorPromptData("world", baseGenerator, {}, options, override, rng).prompt;
  const tiles = [];
  const blocks = [];
  const positions = new Map();
  const positionKey = (x, y) => `${x},${y}`;
  const addTile = (details, selections, metadata) => {
    const lines = Object.entries(selections).map(([key, value]) => {
      const text = Array.isArray(value)
        ? value.length === 1 ? value[0] : `${value[0]} (${Math.round((1 - metadata.progress) * 100)}%) to ${value[1]} (${Math.round(metadata.progress * 100)}%)`
        : value;
      const binding = bindings.get(key);
      return binding ? binding.prompt.replace(`{${key}}`, () => text) : `${FoundryGPTCore.listLabel(key, available[key])}: ${text}.`;
    });
    const tile = { id: tiles.length + 1, prompt: [basePrompt, details, ...lines].join("\n"), selections, neighbors: [], ...metadata };
    const key = positionKey(tile.position.x, tile.position.y);
    if (positions.has(key)) throw new Error("Procedural world tiles overlap.");
    positions.set(key, tile);
    tiles.push(tile);
    return tile;
  };
  const select = key => FoundryGPTCore.chooseOption(available[key], rng);
  const connect = (a, b) => {
    if (a === b || a.neighbors.includes(b.id)) return;
    if (Math.abs(a.position.x - b.position.x) + Math.abs(a.position.y - b.position.y) !== 1) {
      throw new Error("Procedural world connections must be cardinally adjacent.");
    }
    a.neighbors.push(b.id);
    b.neighbors.push(a.id);
  };
  let nextX = 0;
  for (let index = 0; index < blockCount; index++) {
    const left = blockCount - index - 1;
    const low = Math.max(min, remaining - left * max);
    const high = Math.min(max, remaining - left * min);
    const size = low + FoundryGPTCore.randomIndex(high - low + 1, rng);
    remaining -= size;
    const selections = {};
    for (const key of Object.keys(available)) {
      if (rulesFor(key).center !== "select") continue;
      const choice = select(key);
      if (choice) selections[key] = choice;
    }
    const minHeight = Math.min(size, Math.max(2, borderSize));
    const width = Math.min(Math.ceil(Math.sqrt(size)), Math.floor(size / minHeight));
    const cells = [];
    for (let x = 0; x < width; x++) {
      const height = Math.floor(size / width) + (x < size % width ? 1 : 0);
      for (let y = 0; y < height; y++) cells.push({ x: nextX + x, y });
    }
    const meanX = cells.reduce((sum, cell) => sum + cell.x, 0) / size;
    const meanY = cells.reduce((sum, cell) => sum + cell.y, 0) / size;
    const distance = cell => (cell.x - meanX) ** 2 + (cell.y - meanY) ** 2;
    const central = cells.reduce((best, cell) => distance(cell) < distance(best) ? cell : best);
    const ordered = [central, ...cells.filter(cell => cell !== central)];
    const block = { id: index + 1, center: tiles.length + 1, selections, tiles: [], leftX: nextX, rightX: nextX + width - 1 };
    nextX += width + (borderSize ? 1 : 0);
    for (let i = 0; i < size; i++) {
      const values = {};
      let variation;
      if (i === 0) Object.assign(values, selections);
      else {
        const variations = [];
        for (const [key, list] of Object.entries(available)) {
          const rule = rulesFor(key).related;
          if (rule === "select") {
            const choice = select(key);
            if (choice) values[key] = choice;
          } else if ((rule === "inherit" || rule === "vary") && Object.hasOwn(selections, key)) {
            values[key] = selections[key];
            if (rule === "vary") {
              const alternatives = FoundryGPTCore.filterListOptions(list, option =>
                (typeof option === "string" ? option : option.value) !== selections[key]);
              const choice = FoundryGPTCore.chooseOption(alternatives, rng);
              if (choice) variations.push({ key, choice });
            }
          }
        }
        if (variations.length) {
          const chosen = variations[FoundryGPTCore.randomIndex(variations.length, rng)];
          values[chosen.key] = chosen.choice;
          variation = chosen.key;
        }
      }
      const tile = addTile(`Block ${block.id}; ${i === 0 ? "central tile" : `related to central tile ${block.center}`}.`,
        values, { kind: i === 0 ? "center" : "related", blockId: block.id, center: block.center,
          position: ordered[i], ...(variation ? { variation } : {}) });
      block.tiles.push(tile.id);
    }
    const queue = [tiles[block.center - 1]];
    const visited = new Set([block.center]);
    for (const tile of queue) {
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const adjacent = positions.get(positionKey(tile.position.x + dx, tile.position.y + dy));
        if (!adjacent || adjacent.blockId !== block.id || visited.has(adjacent.id)) continue;
        connect(tile, adjacent);
        visited.add(adjacent.id);
        queue.push(adjacent);
      }
    }
    if (visited.size !== size) throw new Error("Procedural block tiles are not connected.");
    for (const id of block.tiles) {
      const tile = tiles[id - 1];
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const adjacent = positions.get(positionKey(tile.position.x + dx, tile.position.y + dy));
        if (adjacent?.blockId === block.id && !tile.neighbors.includes(adjacent.id)
          && rng() < generator.output.rules.loopChance) connect(tile, adjacent);
      }
    }
    blocks.push(block);
  }
  for (let index = 1; index < blocks.length; index++) {
    const from = blocks[index - 1];
    const to = blocks[index];
    let previous;
    for (let offset = 1; offset <= borderSize; offset++) {
      const progress = offset / (borderSize + 1);
      const values = {};
      for (const key of Object.keys(available)) {
        const rule = rulesFor(key).border;
        if (rule === "select") {
          const choice = select(key);
          if (choice) values[key] = choice;
        } else if (rule === "blend") {
          const sources = [from.selections[key], to.selections[key]].filter(value => value !== undefined);
          if (sources.length) values[key] = sources;
        }
      }
      const details = `Border between blocks ${from.id} and ${to.id}. This is a lull between regional root events, not a new root event.`;
      const tile = addTile(details, values, { kind: "border", between: [from.id, to.id], progress,
        position: { x: from.rightX + 1, y: offset - 1 } });
      const left = positions.get(positionKey(tile.position.x - 1, tile.position.y));
      const right = positions.get(positionKey(tile.position.x + 1, tile.position.y));
      if (left?.blockId === from.id) connect(tile, left);
      if (right?.blockId === to.id) connect(tile, right);
      if (previous) connect(previous, tile);
      previous = tile;
    }
    if (!borderSize) {
      for (let y = 0; ; y++) {
        const left = positions.get(positionKey(from.rightX, y));
        const right = positions.get(positionKey(to.leftX, y));
        if (!left || !right) break;
        if (y === 0 || rng() < generator.output.rules.loopChance) connect(left, right);
      }
    }
  }
  return { seed, tiles, blocks };
}

function escape(value) {
  return foundry.utils.escapeHTML(String(value));
}

function paragraphs(value) {
  return escape(value).split(/\r?\n/).map(line => `<p>${line || "&nbsp;"}</p>`).join("");
}

function pagesOf(journal) {
  return journal.pages.contents ?? [...journal.pages];
}

export function worldLocationPages(journal) {
  return pagesOf(journal).filter(page => page.flags?.FoundryGPT?.worldLocation);
}

function tileNumber(page) {
  return page.flags.FoundryGPT.worldLocation.id;
}

export async function createProceduralWorld({ generator, options, lists, override, onProgress = () => {} }) {
  const plan = buildWorldPlan(generator, options, lists, override);
  const sections = generator.output.rules.sections;
  const journal = await JournalEntry.create({
    name: `Procedural World ${new Date().toLocaleString()}`,
    folder: await generationFolder("JournalEntry"),
    ownership: { default: 0 },
    flags: { FoundryGPT: { world: {
      schemaVersion: 1, phase: "building", seed: plan.seed,
      generator: structuredClone(generator), lists: structuredClone(lists), options: structuredClone(options), override
    } } }
  });
  if (!journal?.id) throw new Error("Foundry could not create the procedural world journal.");
  const pageData = [
    { name: sections.overview, flags: { FoundryGPT: { worldOverview: true } },
      text: { content: `<h2>${escape(sections.concept)}</h2>${paragraphs(override || "Add your world concept here before AI generation.")}<p>Seed: ${plan.seed}. Review and edit the locations and links before generating their descriptions.</p>` } },
    ...plan.tiles.map(tile => ({
      name: sections.location.replaceAll("{number}", String(tile.id)), flags: { FoundryGPT: { worldLocation: {
        id: tile.id, complete: false, selections: tile.selections, position: tile.position,
        ...(tile.kind !== "border" ? { kind: tile.kind, blockId: tile.blockId, center: tile.center, ...(tile.variation ? { variation: tile.variation } : {}) }
          : { kind: tile.kind, between: tile.between, progress: tile.progress })
      } } },
      text: { content: `<h2>${escape(sections.procedural)}</h2>${paragraphs(tile.prompt)}` }
    }))
  ].map(page => ({ ...page, type: "text", text: { ...page.text, format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML } }));
  try {
    const shortConcept = (override || "").trim().replace(/\s+/g, " ").slice(0, 60);
    await journal.update({ name: `${shortConcept || "Procedural World"} (${journal.id.slice(-6)})` });
    for (let index = 0; index < pageData.length; index += CHUNK_SIZE) {
      await journal.createEmbeddedDocuments("JournalEntryPage", pageData.slice(index, index + CHUNK_SIZE));
      onProgress("Creating pages", Math.min(index + CHUNK_SIZE, pageData.length), pageData.length);
    }
    const locations = new Map(worldLocationPages(journal).map(page => [tileNumber(page), page]));
    if (locations.size !== plan.tiles.length) throw new Error("Not all procedural location pages were created.");
    const updates = plan.tiles.map(tile => {
      const page = locations.get(tile.id);
      const exits = tile.neighbors.map(id => {
        const destination = locations.get(id);
        const target = plan.tiles[id - 1];
        const dx = target.position.x - tile.position.x;
        const dy = target.position.y - tile.position.y;
        const direction = dx === 1 ? "East" : dx === -1 ? "West" : dy === 1 ? "South" : "North";
        return `<li>${direction}: @UUID[${destination.uuid}]{${escape(destination.name).replace(/[{}]/g, "")}}</li>`;
      }).join("");
      return { _id: page.id, "text.content": `${page.text.content}<h2>${escape(sections.connections)}</h2>${exits ? `<ul>${exits}</ul>` : "<p>No connections.</p>"}` };
    });
    for (let index = 0; index < updates.length; index += CHUNK_SIZE) {
      await journal.updateEmbeddedDocuments("JournalEntryPage", updates.slice(index, index + CHUNK_SIZE));
      onProgress("Linking locations", Math.min(index + CHUNK_SIZE, updates.length), updates.length);
    }
    await journal.update({ "flags.FoundryGPT.world.phase": "procedural" });
  } catch (error) {
    await journal.update({ "flags.FoundryGPT.world.phase": "build-failed" });
    throw new Error(`Procedural world creation failed: ${error.message}. The incomplete journal "${journal.name}" was retained for inspection.`, { cause: error });
  }
  return journal;
}

function parseBatch(text, expected) {
  let result;
  try {
    const json = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    result = JSON.parse(json);
  } catch (error) {
    throw new Error("The AI returned invalid world batch JSON.", { cause: error });
  }
  if (!Array.isArray(result?.locations) || result.locations.length !== expected.length) throw new Error("The AI returned the wrong number of locations.");
  const byId = new Map();
  for (const location of result.locations) {
    if (!expected.includes(location?.id) || byId.has(location.id)
      || typeof location.title !== "string" || !location.title.trim()
      || typeof location.description !== "string" || !location.description.trim()
      || typeof location.npcs !== "string" || !location.npcs.trim()) {
      throw new Error("The AI returned an invalid or duplicate location. No unvalidated batch was saved.");
    }
    byId.set(location.id, location);
  }
  return byId;
}

export async function enrichWorld(journal, { provider, reviewPrompt, onProgress = () => {} }) {
  if (!journal?.id || !journal.flags?.FoundryGPT?.world || journal.isOwner === false) throw new Error("Select an owned procedural world journal.");
  if (running.has(journal.id)) throw new Error("This world is already being generated on this client.");
  const world = journal.flags.FoundryGPT.world;
  if (world.schemaVersion !== 1 || !["procedural", "complete"].includes(world.phase)) throw new Error("This procedural journal is incomplete or has an unsupported version.");
  running.add(journal.id);
  try {
    const generator = FoundryGPTCore.validateGenerator("world", world.generator);
    const locations = worldLocationPages(journal).sort((a, b) => tileNumber(a) - tileNumber(b));
    const ids = locations.map(tileNumber);
    if (ids.length !== world.options.tileCount || ids.some((id, index) => id !== index + 1)) {
      throw new Error("The world is missing location pages or contains invalid or duplicate location IDs.");
    }
    const overview = pagesOf(journal).find(page => page.flags?.FoundryGPT?.worldOverview);
    if (!overview) throw new Error("The world overview page is missing.");
    if (locations.every(page => page.flags.FoundryGPT.worldLocation.complete)) {
      if (world.phase !== "complete") await journal.update({ "flags.FoundryGPT.world.phase": "complete" });
      return { completed: locations.length, total: locations.length };
    }

    let prepared = world.preparedPrompt;
    if (!prepared) {
      const contentOptions = Object.fromEntries(Object.entries(world.options).filter(([id]) => !PROCEDURAL_OPTIONS.has(id)));
      const inputs = `${generator.basePrompt}\nWorld options: ${JSON.stringify(contentOptions)}\nUser request: ${world.override || "(none)"}\nEdited overview (HTML):\n${overview.text.content}`;
      const instructions = renderPrompt(generator.preGenerationPrompt, { selectedPrompt: inputs });
      prepared = await provider.generateText(generator.preGenerationPrompt.includes("{selectedPrompt}") ? instructions : `${instructions}\n\n${inputs}`, {
        systemPrompt: "You prepare prompts for Foundry VTT generation. Return only the requested prompt, not generated content. Preserve the supplied selections and user request."
      });
      prepared = `${prepared}\n\nOriginal generation inputs:\n${inputs}`;
      if (reviewPrompt) {
        prepared = await reviewPrompt(prepared);
        if (prepared == null) return null;
        if (typeof prepared !== "string" || !prepared.trim()) throw new Error("The prepared prompt cannot be empty.");
      }
      await journal.update({ "flags.FoundryGPT.world.preparedPrompt": prepared });
    }
    if (!overview.flags.FoundryGPT.worldBibleGenerated) {
      const sampleCount = Math.min(20, locations.length);
      const sample = Array.from({ length: sampleCount }, (_, index) => {
        const page = locations[sampleCount === 1 ? 0 : Math.floor(index * (locations.length - 1) / (sampleCount - 1))];
        return { id: tileNumber(page), name: page.name, content: page.text.content.slice(0, 1200) };
      });
      const oldContent = overview.text.content;
      const bible = await provider.generateText(`${prepared}\n\nCurrent edited overview (HTML):\n${oldContent}\n\nRepresentative edited location pages (possibly truncated, not a complete inventory):\n${JSON.stringify(sample)}\n\n${generator.output.rules.biblePrompt}\nCreate original content. Return a concise world bible without changing the existing locations or connections.`);
      if (overview.text.content !== oldContent) throw new Error("The world overview changed during generation; retry to use the latest edits.");
      await overview.update({
        "text.content": `${oldContent}<h2>${escape(generator.output.rules.sections.bible)}</h2>${paragraphs(bible)}`,
        "flags.FoundryGPT.worldBibleGenerated": true
      });
    }
    const batchSize = generator.output.rules.batchSize;
    const pending = locations.filter(page => !page.flags.FoundryGPT.worldLocation.complete);
    const byUuid = new Map(locations.map(page => [page.uuid, page]));
    let completed = locations.length - pending.length;
    onProgress(completed, locations.length);
    for (let index = 0; index < pending.length; index += batchSize) {
      const batch = pending.slice(index, index + batchSize);
      const snapshots = batch.map(page => {
        const links = [...page.text.content.matchAll(/@UUID\[([^\]]+)\]|data-uuid=["']([^"']+)["']/g)]
          .map(match => byUuid.get(match[1] ?? match[2])).filter(Boolean);
        const neighbors = [...new Set(links)].slice(0, 10).map(linked => ({
          id: tileNumber(linked), name: linked.name, content: linked.text.content.slice(0, 400)
        }));
        return { id: tileNumber(page), name: page.name, content: page.text.content, neighbors };
      });
      const text = await provider.generateText(`${prepared}\n\nWorld overview and bible (HTML):\n${overview.text.content}\n\n${generator.textPrompt}\nRespect the existing location details and connections. Do not invent or alter links. Return only JSON of the form {"locations":[{"id":1,"title":"...","description":"...","npcs":"..."}]}. Return exactly the supplied IDs. The NPCs field may say none.\n\nEdited location pages (HTML):\n${JSON.stringify(snapshots)}`);
      const results = parseBatch(text, snapshots.map(page => page.id));
      for (let i = 0; i < batch.length; i++) {
        const page = batch[i];
        const snapshot = snapshots[i];
        if (page.name !== snapshot.name || page.text.content !== snapshot.content) throw new Error(`"${page.name}" changed during generation; retry to use the latest edits.`);
        const result = results.get(snapshot.id);
        await page.update({
          "text.content": `${snapshot.content}<h2>${escape(result.title)}</h2>${paragraphs(result.description)}<h3>${escape(generator.output.rules.sections.npcs)}</h3>${paragraphs(result.npcs)}`,
          "flags.FoundryGPT.worldLocation.complete": true
        });
        onProgress(++completed, locations.length);
      }
    }
    await journal.update({ "flags.FoundryGPT.world.phase": "complete" });
    return { completed, total: locations.length };
  } finally {
    running.delete(journal.id);
  }
}
