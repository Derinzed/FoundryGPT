# FoundryGPT

FoundryGPT is an opt-in AI generation module for Foundry VTT 13. It adds scene, NPC, item, quest, actor-chat, campaign-context, and automated-notetaking features. NPC stat building is provided through system adapters.

## Setup

1. Open **Module Settings** and select **Configure FoundryGPT**.
2. Enter a text API key and choose a text model.
3. Choose an image model. Optionally enter a separate image API key; otherwise, the text key is used.
4. Choose **Bundled list compendium** under **Generation Lists** and click **Import Lists into Cache** to enable the bundled attributes.
5. To show generated NPC descriptions and save conversations on actors, enter your system's existing text field paths under **Advanced > Actor description field path** and **Actor notes field path**. To find paths, run the **Find Actor Text Fields** world macro, choose an owned actor of the appropriate type, and copy the paths into settings. A selected token's actor appears first. Suggestions are based on field names, so confirm them for your system and actor type; expand the full list if needed.
6. Click **Save Settings**. Optionally add campaign notes to the **FoundryGPTContext** journal.

API keys, list caches, templates, and generator definitions are stored in client settings. On world load, the module creates its context journal and generation macros if they do not already exist.

API keys are trimmed and validated as secret keys beginning with `sk-` before sending a request. A network-blocked request is reported separately from an HTTP error. An HTTP 429 means the API rejected the request for a quota or rate limit; rejected requests may not appear as usage. Check API billing and the key's organization and project limits. ChatGPT subscriptions and API billing are separate. The error notification includes the API error code and request ID when available; do not share your API key when seeking support.

OpenAI has retired `gpt-image-1` and `dall-e-3`. Existing selections of those models are changed to GPT-Image-2.6 Sunburst on world load; GPT-Image-2.6 Flare is also available in settings. Check [model pricing](https://developers.openai.com/api/docs/pricing) and your project access before generating images.

## Generating Content

The module creates these world macros:

- Generate Scene
- Generate NPC
- Generate Item
- Generate Quest
- Find Actor Text Fields

Each generator uses a type-specific prompt with slots filled by conventional randomness from enabled list options, not by the AI model. Disabled lists and themes are hidden; clear an individual checkbox to exclude that option. Custom lists can specify a `label` in their settings definition.

Select **Disable lists** to generate from the user request without selecting or importing lists. List-backed dropdowns are skipped; other generator options remain available. For scenes, describe the desired map scale in the request instead of choosing it from the dropdown. List selections are preserved when switching modes.

Before creating content, the text model rewrites the selected inputs and user request into a generation prompt. The original inputs accompany that prompt to preserve the selections. This adds one text-model request per generation.

Enable **Advanced > Review and edit the prepared prompt before generation** to review and modify that prompt before the remaining requests. Cancel closes the review without generating content. Output rules, generator options, and system requirements still apply.

The NPC generator can select a character level from 1 to 20. Leave only one level checked to select it explicitly. In PF2e, the generated NPC must use the selected level.

For scenes, choose **World**, **Region**, **City**, or **Location** to request the corresponding overhead TTRPG map; locations use a playable battlemap. The location category filters the shared location-type attribute to building, ship, or outdoor values. Scene images use automatic sizing; specify a desired orientation in the override if needed. The image API chooses the actual size, and the Foundry scene matches its pixel dimensions without stretching. NPC and item generation request character portraits and item images, respectively.

The Pathfinder 2e NPC adapter targets PF2e 7.9.1. It requests core statistics, equipment, actions/feats, and spells, and creates PF2e NPC statistics and skill modifiers. Accessible Item compendiums are searched by exact, case-insensitive name, preferring PF2e system packs. Weapon attacks use PF2e's NPC attack conversion. Spells are placed in innate or focus spellcasting entries (rituals remain rituals); focus points and spell uses are set when applicable. Feats that have no matching action are converted into NPC actions with their description and action cost, but their feat-specific automated rules are not transferred. Missing items, failed searches, ambiguous matches, and feat conversions are reported; requested and missing names are stored in actor flags. Always review the NPC's statistics, actions, equipment, and spellcasting before play.

Other systems, or PF2e actor types other than `npc`, receive only the portrait and description; no statistics or compendium items are generated. For PF2e, `system.details.publicNotes` and `system.details.privateNotes` are example description and notes paths; confirm paths with the field-finder macro.

Use **Save Template** in a generator to cache its options, user request, list mode, and individual list selections; select the saved name from that generator's dropdown to restore them. Loading a template updates the corresponding selections in your client-side list cache. Templates do not replace the list definitions.

An indicator in generator windows shows active generation requests, including concurrent requests. You can continue using the interface while requests run.

When campaign notes or random documents are used as references, generation prompts request original content inspired by only one abstract hook across all references, without recreating the sources.

## List Journals

The **FoundryGPT Generation Lists** compendium contains separate journals for character levels, NPC traits, items, location types, quests, scenes, and factions, threats and technology. Each journal's text page contains reusable attribute lists; generators share the same list when they need the same attribute. Import a journal into your world using Foundry's compendium controls to edit it. Then select that world journal under **Import source** and click **Import Lists into Cache**. Alternatively, import all bundled journals directly.

After updating, restart Foundry VTT so it discovers the consolidated compendium. The previous pack files are retained but no longer registered; existing world journals and cached lists are unchanged. To import only levels, select **Bundled character levels only** and click **Import Lists into Cache**.

Generators read only the client-side cache, not the journals. Importing merges lists into the cache and asks before replacing matching keys; other cached lists remain untouched. On a full bundled import, superseded built-in lists are retained but no longer added automatically; explicit bindings can still use them. Save or discard edits in the settings JSON before importing. Journals and compendiums are not changed by cache edits, and changing a journal has no effect until it is imported again.

Lists and individual object-valued options can belong to multiple themes using, for example, `"themes": ["Fantasy", "Sci-Fi"]`; `"theme": "Fantasy"` is also supported. An enabled list or themed value is available if at least one of its themes is enabled. Unthemed values are available with any theme. Object values may also specify a condition such as `{"value":"Starship","theme":"Sci-Fi","when":{"locationKind":"Ship"}}`. The condition filters the value when that option is present; generators without the option can still reuse the value. Hidden checkboxes retain their selections.

## Custom Generators

Under **Advanced > Generator Creator / Editor**, select an existing generator or **Create new generator**. Provide an ID, name, base prompt, pre-generation, text and image instructions, options, list bindings, and an output document type. Save the generator and open it using the adjacent dropdown. Existing built-in definitions provide examples. Existing saved definitions without the newer fields use the built-in defaults until edited.

Existing clients keep their saved generators. After importing the revised bundled lists, use **Use Revised Built-in Generators** to adopt the new bindings. This backs up the previous built-in definitions without changing custom generators; **Restore Previous Built-in Generators** restores the latest backup.

Options are a JSON array, for example `[{"id":"style","label":"Style","choices":["Ancient","Modern"],"default":"Ancient"}]`. Use `sourceList` instead of `choices` to populate an option from an enabled cached list. List bindings are a JSON array such as `[{"key":"itemType","prompt":"Item type: {itemType}.","when":{"style":"Ancient"}}]`. A `when` object can also conditionally display an option; it must reference earlier options. Enabled list values are randomly substituted into bindings. **Include other compatible lists** adds unbound compatible lists to the prompt.

Pre-generation instructions can use `{selectedPrompt}` for the selected inputs and `{sceneScale}` or `{sceneScaleDetail}` for scene outputs. If `{selectedPrompt}` is omitted, the inputs are appended automatically. Text and image instructions support `{selectedPrompt}`, `{description}`, `{sceneScale}`, and `{sceneScaleDetail}`; their selected prompt includes the refinement and original inputs. The generated description is available to the image prompt; the scale placeholders apply to scenes. Scene scale descriptions are editable JSON keyed by the `sceneScale` option choices. Keep map-specific instructions if the output should be a usable map. Required NPC response and adapter instructions are added automatically.

Output rules can only create a scene, actor, item, or journal. For actors and items, an optional system document type selects the subtype. Scene output rules accept `{"padding": 0, "grid": "square"}` (or `"gridless"`); journal rules accept `{"pageName": "Quest"}`. Actor and item rules are `{}`. These rules do not execute code or update arbitrary documents. Custom generators and templates are stored client-side.

## Chats

Right-click an actor and choose **Chat with**, or use the actor-sheet header button. The conversation consumes the actor's description and optional campaign context. Configure a valid notes path first: each completed exchange is appended to that existing actor field without replacing its contents. **End Conversation** closes the chat. NPC generation adds the portrait to the actor and prototype token, writes the description to the configured description field, and appends it to the configured notes field. If both paths are the same, the description is appended once. Without a description path, the description remains in the actor's FoundryGPT flag and the module warns that it is not shown in the description field.

## Generated Files

Newly generated scenes, actors, items, and journals are placed in a root-level **FoundryGPT** folder in their respective Foundry directories. Existing documents are not moved.

Generated data is saved below:

- `modules/FoundryGPT/Generated/Images`
- `modules/FoundryGPT/Generated/Descriptions`
- `modules/FoundryGPT/Generated/Chats`

## Tests

Run the dependency-free unit tests with:

```powershell
npm test
```
