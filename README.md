# FoundryGPT

FoundryGPT is an opt-in AI generation module for Foundry VTT 13. It is system-neutral and adds scene, NPC, item, quest, actor-chat, campaign-context, and automated-notetaking features.

## Setup

1. Open **Module Settings** and select **Configure FoundryGPT**.
2. Enter a text API key and choose a text model.
3. Choose an image model. Optionally enter a separate image API key; otherwise, the text key is used.
4. Choose **Bundled list compendiums** under **Generation Lists** and click **Import Lists into Cache**. This is required before using the location generator.
5. To save NPC descriptions and conversations in actors, enter your system's existing text field path under **Advanced > Actor notes field path**, for example `system.details.biography.value` if that field exists in your system.
6. Click **Save Settings**. Optionally add campaign notes to the **FoundryGPTContext** journal.

API keys, list caches, templates, and generator definitions are stored in client settings. On world load, the module creates its context journal and generation macros if they do not already exist.

API keys are trimmed and validated as secret keys beginning with `sk-` before sending a request. A network-blocked request is reported separately from an HTTP error. An HTTP 429 means the API rejected the request for a quota or rate limit; rejected requests may not appear as usage. Check API billing and the key's organization and project limits. ChatGPT subscriptions and API billing are separate. The error notification includes the API error code and request ID when available; do not share your API key when seeking support.

OpenAI has retired `gpt-image-1` and `dall-e-3`. Existing selections of those models are changed to GPT-Image-2.6 Sunburst on world load; GPT-Image-2.6 Flare is also available in settings. Check [model pricing](https://developers.openai.com/api/docs/pricing) and your project access before generating images.

## Generating Content

The module creates four world macros:

- Generate Scene
- Generate NPC
- Generate Item
- Generate Quest

Each generator uses a type-specific prompt with slots filled by conventional randomness from enabled list options, not by the AI model. Disabled lists and themes are hidden; clear an individual checkbox to exclude that option. Custom lists can specify a `label` in their settings definition.

For scenes, choose **World**, **Region**, **City**, or **Location** to request the corresponding overhead TTRPG map; locations use a playable battlemap. Location categories select the applicable building, ship, or outdoor list. NPC and item generation request character portraits and item images, respectively.

Use **Save Template** in a generator to cache its options, override text, and individual list selections; select the saved name from that generator's dropdown to restore them. Loading a template updates the corresponding selections in your client-side list cache. Templates do not replace the list definitions.

When campaign notes or random documents are used as references, generation prompts request original content inspired by only one abstract hook across all references, without recreating the sources.

## List Journals

The **FoundryGPT Generation Lists** and **FoundryGPT Location Lists** compendiums contain the built-in JournalEntry definitions. Import a journal from a compendium into your world using Foundry's compendium controls to edit it. Then select that world journal under **Import source** and click **Import Lists into Cache**. Alternatively, import the bundled compendiums directly.

Generators read only the client-side cache, not the journals. Importing merges lists into the cache and asks before replacing matching keys; other cached lists remain untouched. Save or discard edits in the settings JSON before importing. Journals and compendiums are not changed by cache edits, and changing a journal has no effect until it is imported again.

## Custom Generators

Under **Advanced > Generator Creator / Editor**, select an existing generator or **Create new generator**. Provide an ID, name, base prompt, options, list bindings, and an output document type. Save the generator and open it using the adjacent dropdown. Existing built-in definitions provide examples.

Options are a JSON array, for example `[{"id":"style","label":"Style","choices":["Ancient","Modern"],"default":"Ancient"}]`. Use `sourceList` instead of `choices` to populate an option from an enabled cached list. List bindings are a JSON array such as `[{"key":"itemType","prompt":"Item type: {itemType}.","when":{"style":"Ancient"}}]`. A `when` object can also conditionally display an option; it must reference earlier options. Enabled list values are randomly substituted into bindings. **Include other compatible lists** adds unbound compatible lists to the prompt.

Output rules can only create a scene, actor, item, or journal. For actors and items, an optional system document type selects the subtype. Custom generators and templates are stored client-side.

## Chats

Right-click an actor and choose **Chat with**, or use the actor-sheet header button. The conversation consumes the actor's description and optional campaign context. Configure a valid notes path first: each completed exchange is appended to that existing actor field without replacing its contents. **End Conversation** closes the chat. NPC generation also adds the portrait to the actor and prototype token, and appends the description to the configured notes field. Without a configured path, the description remains in the actor's FoundryGPT flag and the module warns that it is not shown in notes.

## Generated Files

Generated data is saved below:

- `modules/FoundryGPT/Generated/Images`
- `modules/FoundryGPT/Generated/Descriptions`
- `modules/FoundryGPT/Generated/Chats`

## Tests

Run the dependency-free unit tests with:

```powershell
npm test
```
