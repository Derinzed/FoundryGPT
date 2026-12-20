# FoundryGPT

FoundryGPT is an opt-in AI generation module for Foundry VTT 13. It is system-neutral and adds scene, NPC, item, quest, actor-chat, campaign-context, and automated-notetaking features.

## Setup

1. Open **Module Settings** and select **Configure FoundryGPT**.
2. Enter a text API key and choose a text model.
3. Optionally open **Advanced** and enable a separate image model/key.
4. Add campaign notes to the **FoundryGPTContext** journal.

All API keys and list templates are stored with client settings. The module does not modify a world or create content until a generation is started.

## Generating Content

The module creates four world macros:

- Generate Scene
- Generate NPC
- Generate Item
- Generate Quest

Each macro opens a dedicated generator. Lists are randomized deterministically with Foundry-side conventional randomness, not by the AI model.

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
