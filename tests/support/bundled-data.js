import { readFileSync } from "node:fs";
import { FoundryGPTCore } from "../../scripts/core.js";
import { readJournalDefinitions } from "../../scripts/journal-data.js";

const journals = readFileSync(new URL("../../packs/foundrygpt-attributes.db", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const regionalJournals = readFileSync(new URL("../../packs/foundrygpt-world-regions.db", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const tileJournals = readFileSync(new URL("../../packs/foundrygpt-world-tiles.db", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const layerJournals = readFileSync(new URL("../../packs/foundrygpt-world-layers.db", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
FoundryGPTCore.setBundledData(readJournalDefinitions([
  ...journals.filter(journal => journal._id !== "fgptWorldProf001"),
  ...regionalJournals.filter(journal => journal._id !== "fgptWorldRegP001"),
  ...tileJournals.filter(journal => journal._id !== "fgptWorldTile001"), ...layerJournals
]));
