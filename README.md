# FoundryGPT

FoundryGPT is an opt-in AI generation module for Foundry VTT 13. It adds world, scene, NPC, item, quest, actor-chat, campaign-context, and automated-notetaking features. NPC stat building is provided through system adapters.

## Setup

1. Open **Module Settings** and select **Configure FoundryGPT**.
2. Enter a text API key and choose a text model.
3. Choose an image model. Optionally enter a separate image API key; otherwise, the text key is used.
4. Under **Lists & Themes**, choose **Bundled lists and generator profiles**, click **Preview Import**, and select the definitions to import.
5. To show generated NPC descriptions and save conversations on actors, enter your system's existing text field paths under **System & Context**. To find paths, run the **Find Actor Text Fields** world macro, choose an owned actor of the appropriate type, and copy the paths into settings. A selected token's actor appears first. Suggestions are based on field names, so confirm them for your system and actor type; expand the full list if needed.
6. Click **Save Settings**. Optionally add campaign notes to the **FoundryGPTContext** journal.

API keys, list caches, templates, and generator definitions are stored in client settings; context-source and notetaking controls are world settings. Model inputs accept provider-supported custom model IDs. On world load, the module creates its context journal and generation macros if they do not already exist.

API keys are trimmed and validated as secret keys beginning with `sk-` before sending a request. A network-blocked request is reported separately from an HTTP error. An HTTP 429 means the API rejected the request for a quota or rate limit; rejected requests may not appear as usage. Check API billing and the key's organization and project limits. ChatGPT subscriptions and API billing are separate. The error notification includes the API error code and request ID when available; do not share your API key when seeking support.

OpenAI has retired `gpt-image-1` and `dall-e-3`. Existing selections of those models are changed to GPT-Image-2.6 Sunburst on world load; GPT-Image-2.6 Flare is also available in settings. Check [model pricing](https://developers.openai.com/api/docs/pricing) and your project access before generating images.

## Generating Content

The module creates these world macros:

- Generate Scene
- Generate NPC
- Generate Item
- Generate Quest
- Generate World
- Find Actor Text Fields

Each generator uses a type-specific prompt with slots filled by conventional randomness from enabled list options, not by the AI model. Disabled lists and themes are hidden; clear an individual checkbox to exclude that option. Custom lists can specify a `label` in their settings definition.

For a list binding configured with multi-select, set its minimum and maximum selections in the generator window. A random count in that inclusive range is drawn from distinct checked, theme-eligible entries. If some entries are checked but fewer than the maximum are eligible, generation reports an error; if none are checked, the list is omitted. The default range is 1–1.

Select **Disable lists** to generate from the user request without selecting or importing lists. List-backed dropdowns are skipped; other generator options remain available. For scenes, describe the desired map scale in the request instead of choosing it from the dropdown. List selections are preserved when switching modes.

Before AI content generation, the text model rewrites the selected inputs and user request into a generation prompt. The original inputs accompany that prompt to preserve the selections. This adds one text-model request per generation. The procedural world step makes no AI requests.

Enable **Advanced > Review and edit the prepared prompt before generation** to review and modify that prompt before the remaining requests. Cancel closes the review without generating content. Output rules, generator options, and system requirements still apply.

The NPC generator can select a character level from 1 to 20. Leave only one level checked to select it explicitly. In PF2e, the generated NPC must use the selected level.

For scenes, choose **World**, **Region**, **City**, or **Location** to request the corresponding overhead TTRPG map; locations use a playable battlemap. Location categories include building, ship, outdoor, and, when Sci-Fi is enabled, starship. The Sci-Fi starship hull-shape list is available only for the starship category. Scene images use automatic sizing by default; specify a desired orientation in the override if needed. The image API chooses the actual size, and the Foundry scene matches its pixel dimensions without stretching. NPC and item generation request character portraits and item images, respectively.

After changing themes in settings, reopen any existing generator window to refresh its options. Generation also validates choices against the current themes.

Existing clients must import the updated **Generator Profiles**, **Location Types**, and **Starship Shapes** definitions under **Lists & Themes → Preview Import** to use the new category and shapes. Review replacements before importing; customized cached generators are not replaced automatically.

## World Generator

Restart the Foundry server after updating to register **FoundryGPT Layered World Generator**. Import **World Attributes**, `worldClimate`, and `worldEvent` under **Lists & Themes → Preview Import**, then open **Generate World** or choose World under **Generators**. Existing cached World profiles use the new layout controls without replacing their prompts or list bindings; the editable **Layered World Generator** profile can also be imported explicitly. Older bundled World profiles remain available in their compendiums but are superseded in the bundled import.

If the bundled **World Generator** or **World Attributes** journal is empty, FoundryGPT warns and temporarily uses its recovery copy. To restore the actual compendium journals, a GM must unlock **FoundryGPT Generation Lists** using Foundry's compendium controls, then click **Preview Import** or reload the world. The module restores only the empty journals and does not change the compendium lock; the GM can relock it afterward.

1. Select the theme and individual list options, enter a world concept, and choose the number of blocks, surrounding layers, and border tiles per connection. Each block contains one core and complete square layers including diagonals. The total is `blocks × (2 × layers + 1)² + (blocks − 1) × borders` and cannot exceed **1,000**. **Large worlds can take a very long time and consume a great many tokens, with substantial API cost.** You can disable lists and use the text request instead.
2. Click **Create Procedural Journal**. Three procedural passes create all core tiles, then surrounding reference layers, then border gradients. It creates a private journal with an overview and one text page per tile, with conventional seeded choices and a connected network of links. No AI or image request occurs. Create as many journals as desired.
3. Review and edit the overview, page text, names, and connections in Foundry. Keep the location pages and their FoundryGPT flags; missing pages or duplicate IDs stop generation. Editing links changes the material the AI sees.
4. In the generator window, select the desired procedural journal and click **Generate / Resume AI Descriptions**. Confirm the cost warning. The model prepares a prompt, writes a world bible into the overview, then writes locations in small batches. The optional prepared-prompt review applies before the bible. Each validated location is appended without replacing your procedural text and is checkpointed immediately.
5. If interrupted or a batch fails, select the same journal and retry. Completed locations and the world bible are not regenerated; a failed or interrupted batch may incur another API charge. Edit the overview or unfinished pages before retrying. Do not run generation for the same journal on multiple clients at once.
6. On an owned location page, **Generate Scene for this Location** opens the normal scene generator with the current location and NPC text prefilled. The scene is linked back to the page after creation. This makes an image-backed Scene, not NPC actors, tokens, walls, or lighting.

The default batch size is four, so an untouched world needs approximately `2 + ceil(tiles / 4)` text requests, excluding retries and later scene requests. The confirmation warns before journal text is sent to the configured provider. A generated journal stores its generator snapshot, seed, selected inputs, and progress; later cache edits do not change that journal. Procedural choices are reproducible from the seed and snapshot, but AI output is not deterministic. The world journal defaults to GM-only; review permissions and links before sharing.

The **Layered World Generator** profile is an editable, importable journal in **FoundryGPT Layered World Generator**; climate and event lists are in **FoundryGPT World Regions**, and other attributes are in **FoundryGPT Generation Lists**. Each reference tile inherits its block's core selections and changes one eligible attribute per layer of distance, including diagonals. Its page names the core, layer, and individual changes. If too few enabled alternatives exist, it changes those available, identifies the shortfall on the page, and warns after creation. Generated connections run only north, south, east, or west, and every tile is reachable. Border tiles form a gradient between adjacent cores and identify both selections for every applicable blended list, including newly added compatible lists; core events are omitted. Zero borders connects blocks directly. Existing journals and manually edited connections are not changed.

Each list binding may define `tileRules`, for example `{"center":"select","related":"vary","border":"blend"}`. `center` is `select` or `omit`; `related` is `inherit`, `vary`, `select`, or `omit`; and `border` is `blend`, `select`, or `omit`. `vary` makes a list eligible for the layer's variations; `select` selects independently. Set `coreEvent` to `true` for a core-event list: its border must be `omit` and related tiles must `inherit` or `omit` it. Unspecified rules default to selecting at the center, allowing related variations, and blending at borders; the legacy `worldEvent` binding defaults to inherited core-event behavior. The profile also configures batch size, loop chance, bible instructions, and section/button labels. Trusted code handles graph construction, validation, checkpointing, and journal actions.

The Pathfinder 2e NPC adapter targets PF2e 7.9.1. It requests core statistics, equipment, actions/feats, and spells, and creates PF2e NPC statistics and skill modifiers. Accessible Item compendiums are searched by exact, case-insensitive name, preferring PF2e system packs. Weapon attacks use PF2e's NPC attack conversion. Spells are placed in innate or focus spellcasting entries (rituals remain rituals); focus points and spell uses are set when applicable. Feats that have no matching action are converted into NPC actions with their description and action cost, but their feat-specific automated rules are not transferred. Missing items, failed searches, ambiguous matches, and feat conversions are reported; requested and missing names are stored in actor flags. Always review the NPC's statistics, actions, equipment, and spellcasting before play.

Other systems, or PF2e actor types other than `npc`, receive only the portrait and description; no statistics or compendium items are generated. For PF2e, `system.details.publicNotes` and `system.details.privateNotes` are example description and notes paths; confirm paths with the field-finder macro.

Use **Save Template** in a generator to cache its options, multi-select ranges, user request, list mode, and individual list selections; select the saved name from that generator's dropdown to restore them. Loading a template updates the corresponding selections in your client-side list cache. Templates do not replace the list definitions.

An indicator in generator windows shows active generation requests, including concurrent requests. You can continue using the interface while requests run.

When campaign notes or random documents are used as references, generation prompts request original content inspired by only one abstract hook across all references, without recreating the sources.

## Definition Journals

The **FoundryGPT Generation Lists** compendium contains journals for reusable attributes and **Generator Profiles**. Import a journal into your world using Foundry's compendium controls to edit it, then select that world journal under **Import source** and click **Preview Import**. A journal's FoundryGPT flags distinguish `kind: "lists"` from `kind: "generators"` and specify `schemaVersion: 1`; legacy unflagged world journals are treated as lists. Each text page contains a JSON object keyed by list or generator ID. Do not put credentials in journals.

After updating, restart Foundry VTT so it discovers the updated compendium. Existing cached definitions are not replaced. If the generator cache is empty, the bundled profiles initialize it on world load to preserve the previous built-in experience; lists still require explicit import. To import only levels, select **Bundled character levels only**.

Generators use client-side cached definitions; changing a journal does not change the cache until it is imported again. The preview identifies new and existing definitions and lets you choose each replacement. Matching lists retain their enabled state and matching individual selections, and themes and unrelated definitions remain unchanged. Superseded legacy lists can optionally be excluded from automatic selection in the preview; explicit bindings still use them. Imports retain the five most recent client-side backups; **Restore Last Import Backup** restores lists, generators, theme states, and provenance from before that import, replacing edits made since. Save or discard list drafts before importing or restoring.

The guided list editor changes names, themes, compatibility, enablement, and adds options while preserving structured option metadata. Apply edits to the draft, then save settings. Advanced JSON supports richer conditions. List `generators` is an array of compatible generator IDs; an empty array makes the list shared. Lists without this field retain legacy key-prefix compatibility. Explicit generator bindings may use any list.

Lists and individual object-valued options can belong to multiple themes using, for example, `"themes": ["Fantasy", "Sci-Fi"]`; `"theme": "Fantasy"` is also supported. An enabled list or themed value is available if at least one of its themes is enabled. Unthemed values are available with any theme. Object values may also specify a condition such as `{"value":"Starship","theme":"Sci-Fi","when":{"locationKind":"Starship"}}`. The condition filters the value when that option is present; generators without the option can still reuse the value. A list-level `"when": {"locationKind": "Starship"}` instead requires the named option to match before the list can be used, including for automatic list inclusion. Hidden checkboxes retain their selections.

## Custom Generators

Under **Generators**, select an existing generator or **Create new generator**. Provide an ID, name, base prompt, pre-generation, text and image instructions, options, list bindings, and an output document type. Save the generator and open it using the adjacent dropdown. Existing built-in definitions provide examples. Existing saved definitions without newer fields use the bundled journal defaults until edited. Unsaved generator drafts are retained when switching generators or sections.

Existing clients keep their saved generators. After importing the revised bundled lists, use **Use Revised Built-in Generators** to adopt the new bindings. This backs up the previous built-in definitions without changing custom generators; **Restore Previous Built-in Generators** restores the latest backup.

Options are a JSON array, for example `[{"id":"style","label":"Style","choices":["Ancient",{"value":"Futuristic","theme":"Sci-Fi"}],"default":"Ancient"}]`. A numeric slider is defined as `{"id":"count","label":"Count","type":"slider","min":1,"max":1000,"step":1,"default":12}`. Generator options and object-valued choices can specify `theme` or `themes`; they are available when any assigned theme is enabled. Plain string choices remain unthemed. Use `sourceList` instead of `choices` to populate an option from an enabled cached list. An option with `disableWithLists: true` is hidden in list-free mode. List bindings are a JSON array such as `[{"key":"itemType","prompt":"Item type: {itemType}.","when":{"style":"Ancient"}}]`. A `when` object can also conditionally display an option; it must reference earlier options. Enabled list values are randomly substituted into bindings. **Include other compatible lists** adds unbound compatible lists to the prompt.

To enable multi-select for an explicit list binding, add `"multiSelect": true`, for example `{"key":"itemMaterial","prompt":"Materials: {itemMaterial}.","multiSelect":true}`. Save the generator or import the edited profile, then reopen its window to set the range. Other bindings and automatically included lists retain single selection. In worlds, each core selects independently; a reference variation replaces one selected value, and borders show each core's selections. Avoid multi-select for fields requiring a single value, such as a PF2e NPC's level.

Pre-generation instructions can use `{selectedPrompt}` for the selected inputs and `{sceneScale}` or `{sceneScaleDetail}` for scene outputs. If `{selectedPrompt}` is omitted, the inputs are appended automatically. Text and image instructions support `{selectedPrompt}`, `{description}`, `{sceneScale}`, and `{sceneScaleDetail}`; their selected prompt includes the refinement and original inputs. The generated description is available to the image prompt; the scale placeholders apply to scenes. Scene scale descriptions are editable JSON keyed by the `sceneScale` option choices. Keep map-specific instructions if the output should be a usable map. Required NPC response and adapter instructions are added automatically.

Output rules can create a scene, actor, item, journal, or procedural world. For actors and items, an optional system document type selects the subtype. An optional image size can select automatic, square, landscape, or portrait sizing. Scene output rules accept `{"padding": 0, "grid": "square"}` (or `"gridless"`); journal rules accept `{"pageName": "Quest"}`. Actor and item rules are `{}`. World rules use `batchSize` (1–20), `loopChance` (0–1), `biblePrompt`, and the `sections` labels shown in the bundled profile; a `tileCount` slider with range 1–1000 is required. These rules do not execute code or update arbitrary documents. Custom generators and templates are stored client-side.

## Chats

Right-click an actor and choose **Chat with**, or use the actor-sheet header button. The conversation consumes the actor's description and optional campaign context. Configure a valid notes path first: each completed exchange is appended to that existing actor field without replacing its contents. **End Conversation** closes the chat. NPC generation adds the portrait to the actor and prototype token, writes the description to the configured description field, and appends it to the configured notes field. If both paths are the same, the description is appended once. Without a description path, the description remains in the actor's FoundryGPT flag and the module warns that it is not shown in the description field.

## Generated Files

Newly generated scenes, actors, items, and journals are placed in a root-level **FoundryGPT** folder in their respective Foundry directories. Existing documents are not moved.

Generated data is saved below:

- `modules/FoundryGPT/Generated/Images`
- `modules/FoundryGPT/Generated/Descriptions`
- `modules/FoundryGPT/Generated/Chats`

Generated files are ignored by Git; the empty folder placeholders remain tracked.

## Tests

Run the dependency-free unit tests with:

```powershell
npm test
```
