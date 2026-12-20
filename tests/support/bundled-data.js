import { readFileSync } from "node:fs";
import { FoundryGPTCore } from "../../scripts/core.js";
import { readJournalDefinitions } from "../../scripts/journal-data.js";

const journals = readFileSync(new URL("../../packs/foundrygpt-attributes.db", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
FoundryGPTCore.setBundledData(readJournalDefinitions(journals));
