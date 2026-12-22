import { FoundryGPTCore } from "../core.js";

export const PROCEDURAL_OPTIONS = new Set(["tileCount", "blockMin", "blockMax", "blockCount", "surroundingLayers", "borderTiles"]);

export function worldTileCount(options) {
  const { blockCount, surroundingLayers, borderTiles } = options;
  for (const [label, value, min, max] of [
    ["block count", blockCount, 1, 1000], ["surrounding layers", surroundingLayers, 0, 15], ["border tiles", borderTiles, 0, 20]
  ]) {
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid world ${label}.`);
  }
  return blockCount * (2 * surroundingLayers + 1) ** 2 + (blockCount - 1) * borderTiles;
}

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

export function buildWorldPlan(generator, options, lists, override, seed = randomSeed(), listRanges = {}) {
  const layout = Object.fromEntries(["blockCount", "surroundingLayers", "borderTiles"].map(id => {
    const option = generator.options.find(entry => entry.id === id);
    return [id, options[id] ?? option?.default];
  }));
  const total = worldTileCount(layout);
  if (total > 1000) throw new Error(`This world would contain ${total} tiles; the limit is 1000.`);
  const { blockCount, surroundingLayers: layers, borderTiles } = layout;
  const side = 2 * layers + 1;
  const rng = seededRandom(seed);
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
  const select = key => FoundryGPTCore.chooseListSelection(available[key], bindings.get(key), listRanges[key], rng);
  const addTile = (details, selections, metadata) => {
    const lines = Object.entries(selections).map(([key, value]) => {
      const binding = bindings.get(key);
      const label = FoundryGPTCore.listLabel(key, available[key]);
      const isBlend = metadata.kind === "border" && rulesFor(key).border === "blend";
      const text = isBlend ? value.map((source, index) => {
        const weight = index === 0 ? 1 - metadata.progress : metadata.progress;
        const percent = value.every(entry => entry !== null) ? ` (${Math.round(weight * 100)}%)` : "";
        const display = Array.isArray(source) ? source.join(", ") : source ?? "not selected";
        return `Block ${metadata.between[index]}: ${display}${source === null ? "" : percent}`;
      }).join("; ") : Array.isArray(value) ? value.join(", ") : value;
      const line = binding ? binding.prompt.replace(`{${key}}`, () => text) : `${label}: ${text}.`;
      return isBlend && binding ? `[${label}] ${line}` : line;
    });
    const tile = { id: tiles.length + 1, prompt: [basePrompt, details, ...lines].join("\n"), selections, neighbors: [], ...metadata };
    const key = positionKey(tile.position.x, tile.position.y);
    if (positions.has(key)) throw new Error("Procedural world tiles overlap.");
    positions.set(key, tile);
    tiles.push(tile);
    return tile;
  };
  const connect = (a, b) => {
    if (a === b || a.neighbors.includes(b.id)) return;
    if (Math.abs(a.position.x - b.position.x) + Math.abs(a.position.y - b.position.y) !== 1) {
      throw new Error("Procedural world connections must be cardinally adjacent.");
    }
    a.neighbors.push(b.id);
    b.neighbors.push(a.id);
  };

  for (let index = 0; index < blockCount; index++) {
    const selections = {};
    for (const key of Object.keys(available)) {
      if (rulesFor(key).center !== "select") continue;
      const choice = select(key);
      if (choice) selections[key] = choice;
    }
    const leftX = index * (side + borderTiles);
    const block = { id: index + 1, center: tiles.length + 1, selections, tiles: [], leftX, rightX: leftX + side - 1 };
    const tile = addTile(`Pass 1: Core tile for block ${block.id}.`, selections,
      { kind: "center", pass: 1, blockId: block.id, center: block.center, layer: 0, position: { x: leftX + layers, y: layers } });
    block.tiles.push(tile.id);
    blocks.push(block);
  }

  let shortfalls = 0;
  for (let layer = 1; layer <= layers; layer++) {
    for (const block of blocks) {
      for (let dy = -layer; dy <= layer; dy++) {
        for (let dx = -layer; dx <= layer; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== layer) continue;
          const values = {};
          const candidates = [];
          for (const [key, list] of Object.entries(available)) {
            const rule = rulesFor(key).related;
            if (rule === "select") {
              const choice = select(key);
              if (choice) values[key] = choice;
            } else if ((rule === "inherit" || rule === "vary") && Object.hasOwn(block.selections, key)) {
              values[key] = block.selections[key];
              if (rule === "vary") {
                const current = Array.isArray(block.selections[key]) ? block.selections[key] : [block.selections[key]];
                const alternatives = FoundryGPTCore.filterListOptions(list, option =>
                  !current.includes(typeof option === "string" ? option : option.value));
                let choice = FoundryGPTCore.chooseOption(alternatives, rng);
                if (choice && Array.isArray(block.selections[key])) {
                  choice = [...current];
                  choice[FoundryGPTCore.randomIndex(choice.length, rng)] = FoundryGPTCore.chooseOption(alternatives, rng);
                }
                if (choice) candidates.push({ key, choice });
              }
            }
          }
          const changes = [];
          while (changes.length < layer && candidates.length) {
            const [chosen] = candidates.splice(FoundryGPTCore.randomIndex(candidates.length, rng), 1);
            values[chosen.key] = chosen.choice;
            changes.push(chosen);
          }
          if (changes.length < layer) shortfalls++;
          const description = changes.length
            ? changes.map(({ key, choice }) => `${FoundryGPTCore.listLabel(key, available[key])}: ${block.selections[key]} -> ${choice}`).join("; ")
            : "No eligible changes.";
          const details = `Pass 2: Reference tile in block ${block.id}, layer ${layer} from core tile ${block.center}. `
            + `Changed ${changes.length} of ${layer} requested attributes${changes.length < layer ? " (not enough enabled alternatives)" : ""}. ${description}`;
          const tile = addTile(details, values, {
            kind: "related", pass: 2, blockId: block.id, center: block.center, layer,
            variations: changes.map(change => change.key), position: { x: block.leftX + layers + dx, y: layers + dy }
          });
          block.tiles.push(tile.id);
        }
      }
    }
  }

  for (let index = 1; index < blocks.length; index++) {
    const from = blocks[index - 1];
    const to = blocks[index];
    for (let offset = 1; offset <= borderTiles; offset++) {
      const progress = offset / (borderTiles + 1);
      const values = {};
      for (const key of Object.keys(available)) {
        const rule = rulesFor(key).border;
        if (rule === "select") {
          const choice = select(key);
          if (choice) values[key] = choice;
        } else if (rule === "blend") {
          const sources = [from.selections[key] ?? null, to.selections[key] ?? null];
          if (sources.some(value => value !== null)) values[key] = sources;
        }
      }
      const details = `Pass 3: Border tile ${offset} of ${borderTiles}, between block ${from.id} (core tile ${from.center}) and block ${to.id} (core tile ${to.center}). This is a lull between core events, not a new core event.`;
      addTile(details, values, { kind: "border", pass: 3, between: [from.id, to.id], progress,
        position: { x: from.rightX + offset, y: layers } });
    }
  }

  for (const block of blocks) {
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
    if (visited.size !== block.tiles.length) throw new Error("Procedural block tiles are not connected.");
    for (const id of block.tiles) {
      const tile = tiles[id - 1];
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const adjacent = positions.get(positionKey(tile.position.x + dx, tile.position.y + dy));
        if (adjacent?.blockId === block.id && !tile.neighbors.includes(adjacent.id)
          && rng() < generator.output.rules.loopChance) connect(tile, adjacent);
      }
    }
  }
  for (let index = 1; index < blocks.length; index++) {
    const from = blocks[index - 1];
    const to = blocks[index];
    let previous = positions.get(positionKey(from.rightX, layers));
    for (let offset = 1; offset <= borderTiles; offset++) {
      const border = positions.get(positionKey(from.rightX + offset, layers));
      connect(previous, border);
      previous = border;
    }
    connect(previous, positions.get(positionKey(to.leftX, layers)));
    if (!borderTiles) {
      for (let y = 0; y < side; y++) {
        if (y === layers || rng() >= generator.output.rules.loopChance) continue;
        connect(positions.get(positionKey(from.rightX, y)), positions.get(positionKey(to.leftX, y)));
      }
    }
  }
  return { seed, tiles, blocks, shortfalls };
}
