# FoundryGPT

FoundryGPT is an opt-in AI generation module for Foundry VTT 13. It is system-neutral and adds scene, NPC, item, quest, actor-chat, campaign-context, and automated-notetaking features.

## Setup

1. Open **Module Settings** and select **Configure FoundryGPT**.
2. Enter a text API key and choose a text model.
3. Choose an image model. Optionally enter a separate image API key; otherwise, the text key is used.
4. Click **Save Settings**. Optionally add campaign notes to the **FoundryGPTContext** journal.

All API keys and list templates are stored with client settings. The module does not modify a world or create content until a generation is started.

API keys are trimmed and validated as secret keys beginning with `sk-` before sending a request. A network-blocked request is reported separately from an HTTP error. An HTTP 429 means the API rejected the request for a quota or rate limit; rejected requests may not appear as usage. Check API billing and the key's organization and project limits. ChatGPT subscriptions and API billing are separate. The error notification includes the API error code and request ID when available; do not share your API key when seeking support.

OpenAI has retired `gpt-image-1` and `dall-e-3`. Existing selections of those models are changed to GPT-Image-2.6 Sunburst on world load; GPT-Image-2.6 Flare is also available in settings. Check [model pricing](https://developers.openai.com/api/docs/pricing) and your project access before generating images.

## Generating Content

The module creates four world macros:

- Generate Scene
- Generate NPC
- Generate Item
- Generate Quest

Each macro opens a dedicated generator. Lists are randomized deterministically with Foundry-side conventional randomness, not by the AI model.
Every value in a list has its own checkbox. Clear a checkbox to exclude that value from generation; the list itself can still remain enabled.

## List Journals

The **FoundryGPT Generation Lists** compendium contains fully defined JournalEntry definitions for every built-in Fantasy, Sci-Fi, scene, NPC, item, and quest list. Use **Import Lists from Compendium** in module settings to create editable world copies. Local imports and modifications are saved in client settings; compendium journals remain unchanged.

## Chats

Right-click an actor and choose **Chat with**, or use the actor-sheet header button. The conversation consumes the actor's description and optional campaign context. **End Conversation** closes and saves the chat transcript.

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
