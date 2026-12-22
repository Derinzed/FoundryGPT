# Overview
FoundryGPT should be a module bringing AI support and aid to the FoundryVTT system.  It should not assume any system.  It should be user friendly, and everything should be opt-in. Nothing should be forced on the user.

# Part 1 - Functional Requirements
## 1: Setup
After installing the module, the user should choose or enter a provider-supported AI model and provide a valid API key. Model suggestions and editable model IDs shall be available; API keys shall be saved client-side and never imported from journals.

## 2: Lists and Generation Selections
The module should allow for different kinds of generations (outlined below), guided by lists of options that can each be toggled on and off. Each generation type shall have a standard prompt with slots for its relevant lists. The module shall use conventional randomness to fill each slot from enabled options, omit slots with no enabled options, and include enabled custom lists as additional details. User override text is optional.

The user shall be able to save named, client-cached templates containing a generator's options, override, list-disabled mode, and individual list selections. Each generator shall offer a dropdown of its saved templates, and loading one shall restore those selections without replacing list definitions.

The NPC generator shall provide a journal-defined character-level list containing levels 1 through 20, with individual level checkboxes. A selected level shall be included in the generation prompt; the PF2e adapter shall require generated NPC statistics to match it. The list shall be independently importable into the cache without replacing other lists.

All lists must be modifieable and saveable client side in the module's settings menu

Generation windows shall show only enabled lists, with readable list names and an individual checkbox for each option. Unchecked options shall be excluded from selection; checked options shall remain eligible. List-level and theme enablement shall determine whether a list is available. Saving settings or generating content shall use explicit ApplicationV2 click handlers and shall not depend on nested forms.

Generator list bindings may opt into multi-select using a boolean in their JSON definition. Their generation windows shall accept an inclusive minimum and maximum selection count, defaulting to one. Generation shall choose a random count and that many distinct checked, eligible entries without replacement. If no entries are eligible, the list shall be omitted; if fewer than the requested maximum are eligible, generation shall report an error. Saved templates and procedural world journals shall preserve the chosen ranges, and world variations and borders shall retain the selected values.

Every generator shall offer a mode that disables list selection and randomization, skips list-backed options, and accepts a free-text request without requiring lists. Other generator options remain available, except that a list-free scene shall use the request to determine map scale instead of defaulting to a location battlemap. Switching modes shall preserve list selections.

Before AI content generation, the configured text model shall receive the generator's selected inputs and user request and return a formatted generation prompt. Its instructions shall be editable per generator in settings, with a default for existing definitions. The refined prompt and original inputs shall be supplied to subsequent content and image generation; existing output and system-adapter instructions shall continue to apply. A failed refinement shall stop generation and be reported. Procedural world generation shall not make any AI request.

An advanced client setting, disabled by default, shall allow users to review and edit the prepared prompt and its original inputs before content and image generation. Canceling or closing the review shall stop the generation without making those requests. The edited prompt shall be used for both requests, while generator options, output rules, and system-adapter requirements remain in effect.

List options shall use a compact, responsive layout. Generator windows shall show a non-blocking status indicator while generation is active, including concurrent requests, and clear it on completion or failure.

FoundryGPT shall supply fully defined list and generator-profile journals in one compendium, with clearly named journals and populated text pages. Each list shall represent one reusable attribute. Users can import journals into their world to edit them. Journal flags shall identify list or generator kind and schema version; legacy list journals remain importable. Settings shall preview individual definitions and conflicts, permit selection, preserve existing list selections and unrelated definitions, record provenance, and keep restorable import backups. Superseded list keys may be explicitly excluded from automatic additions while remaining available to explicit bindings. Generation shall use cached definitions; journal changes shall not affect caches until reimported. An empty generator cache shall initialize from bundled profiles for compatibility. Cache edits shall not overwrite journals.

Settings shall provide Connection, Lists & Themes, Generators, System & Context, and Advanced sections, scope labels, a guided list editor, and advanced JSON. Generator drafts shall survive navigation. A generator definition shall contain a base prompt, editable text and image instructions, options, list bindings, and an output rule for a scene, actor, item, journal, or procedural world. Options may be validated numeric sliders. Scene scale descriptions, image size, scene padding and grid, journal page name, actor/item subtypes, and world batch size, graph loop chance, prompts, and page-section labels shall be configurable. Lists may explicitly identify compatible generators, with legacy prefix fallback for older lists. Existing cached definitions shall receive compatible defaults for newly added fields. No arbitrary document update or code execution rule shall be supported; system adapters and document creation remain trusted code.

Lists must be able to be enabed/disabled in the settings menu

Lists, individual list values, generator options, and object-valued generator choices may belong to one or more themes that can be enabled or disabled in settings. An enabled entry assigned to multiple themes shall be available when at least one of its themes is enabled. Existing single-theme definitions and unthemed string choices shall remain supported. List values may also be filtered by generator option conditions; when a generator does not have the referenced option, the value condition shall not prevent reuse. A list-level option condition shall require matching selected options for both explicit and automatic inclusion. Hidden checkbox selections shall be preserved.

Further, there should be a journal called "FoundryGPTContext" and that may be a place where the user may add campaign notes, and those notes may impact the generations.

All generations should have a dedicated window for its respective type of generation (outlined below), where the user may fill in the settings as they desire.

The system should have an option in the settings, allowing it to query random actors, items, scenes, and journals to add as context to future generations. Each random document source shall be independently selectable.

When generating content with campaign notes or other documents as references, the model shall create new content rather than recreate a source. It may use only one abstract hook across all references combined, and shall not copy source names, wording, identifiable entities, plots, or visual designs. If no usable hook exists, it shall use none. NPC conversations shall continue to portray the chosen actor.

## 3: Scene Generation
The module should come with a macro, within a compendium, that can be added to the hotbar. This macro should allow a new Scene to be generated. The generator should create an image that accurately reflects the scene.  There should be options for World, region, city, location. and more lists for specific details of those. The module should save the generated image locally, and add a new scene with it set as background with no padding.

The scene generator shall let the user choose a world, region, city, or location scale. Location shall additionally offer building, ship, outdoor, and Sci-Fi-only starship categories, filtering the values of a shared location-type attribute rather than duplicating category lists. A Sci-Fi hull-shape list shall be available only when the starship category is selected. Both text and image prompts shall specify an overhead TTRPG map at the selected scale: a world map, regional map, city map, or playable location battlemap. Scene images shall use automatic size selection rather than requiring a square, and each created scene shall match the generated image's actual pixel dimensions. NPC and item image prompts shall instead explicitly request a character and an item, respectively. Generation prompts shall use the selected generation type's lists and shared lists, not lists belonging exclusively to other types.

## 4: NPC Generation
The module should have another macro for NPC generation. The generator shall create an actor with a portrait, a prototype token using the image, and generated description text. The description shall be stored in a module flag and written to a separately configured system-specific actor description field. It shall also be appended to the configured actor notes field, without duplication if both paths match. An unconfigured description field shall be reported.

NPC generation shall use a system adapter selected by system ID and actor type. The Pathfinder 2e NPC adapter shall request and validate core statistics, skills, equipment, actions/feats, and spells; map statistics to PF2e NPC fields; and search accessible Item compendiums for exact names, preferring PF2e system packs. It shall create PF2e-compatible NPC actions for feats when necessary, report that feat automation requires review, derive weapon attacks using PF2e's API, and link innate and focus spells to appropriate spellcasting entries. It shall report missing names, search failures, ambiguous matches, and feat conversions, and retain requested and missing names in actor flags. Rituals shall remain rituals. The adapter targets PF2e 7.9.1 and generated mechanics require review.

For unsupported systems or actor types, NPC generation shall create the image and description without requesting or assigning statistics, spells, feats, or equipment, and shall not search Item compendiums.

The module shall provide a macro to choose an owned actor and inspect compatible system text-field paths. It shall suggest likely description and notes fields by name, allow access to all compatible paths, and not modify the actor or display field contents.

## 5: Item Generation
The module should have another macro for item generation. Items should create images, and descriptions based on the list selections

## 6: Quest Generation
the module should have a macro that generates quest and storylines. The quests should be written and saved to a new journal. 

## 6a: World Generation
The module shall provide a world generator with journal-defined controls for block count, surrounding layers, and border tiles per connection, a limit of 1–1000 calculated location tiles, and a prominent warning about the substantial time, tokens, and cost of large worlds. A procedural-generation button shall use conventional seeded randomization, enabled theme-aware list elements, and editable graph rules to create a connected, private world journal with an overview and one linked text page per location. It shall complete all procedural choices before any AI request. Users may create multiple procedural journals, review and edit their contents and links, and select any eligible journal for a separate AI-generation action.

World generation shall run three procedural passes: create one core per block, create complete square reference layers including diagonals around each core, then create border gradients between neighboring blocks. Reference tiles shall inherit their core's selections and change one eligible attribute per layer of distance by default. Pages shall identify their core, layer, individual changes, and any shortage of enabled alternatives; shortages shall also be reported after creation. Each border shall identify both core selections for every applicable blended list, including newly added compatible lists, while omitting core events. Border tiles count toward the calculated total; zero border tiles connects blocks directly. Generated connections shall join only north, south, east, or west neighbors, and all tiles shall be reachable through the connection graph. Journal-defined list-binding rules shall control selection, inheritance, variation, blending, or exclusion for each tile kind, and shall prevent core events on borders. These choices and transitions shall be computed procedurally before AI work.

The selected journal shall retain the generator and list snapshot, seed, inputs, and progress. AI shall prepare the configurable prompt, optionally present the prompt-review dialog, create a world bible, and then enrich location pages in bounded batches using the edited page content and overview. Each validated location shall be saved with its completion checkpoint without replacing user edits. Failure or interruption shall be reported and retrying the selected journal shall resume incomplete work without redoing completed locations. AI output and journal content shall be escaped and validated, and users shall be warned before sending journal content to the provider.

Location pages shall offer a button opening the existing scene generator with the current location and NPC descriptions. A created scene shall be linked back to that page. World generation itself shall not request images or create scenes, actors, or tokens. World profiles, list attributes, prompt instructions, and section labels shall be defined in importable compendium journals; trusted code shall implement document handling, graph generation, validation, and checkpointing.

If the bundled world journals have lost their pages, the module shall report the problem and temporarily use validated recovery journal data. A GM may unlock the compendium and preview imports or reload to restore only the empty journals through Foundry's document API. The module shall not change the compendium lock or replace nonempty journals. Generator-window errors shall be reported instead of failing silently.

## 7: NPC chatting
The user should be able to right click on an NPC, and select "Chat with". This should start a conversation with the actor. The model should consume the actor's description and information as context for the chatting. Each completed exchange shall be appended to the actor's existing notes through a user-configured system field path, preserving prior contents. Invalid paths or insufficient permissions shall be reported. The conversation ends when the user selects an "End Conversation" button. The module shall not replace or modify actor sheets apart from adding a chat control.

## 8: Automated Notetaking
The module should take key things and add them to the FoundryGPTContext journal. This should be allowed to be disabled in the settings. It should also have a setting controlled weight, as to how much power the journal context has over future generations.


# Part 2 - Implementation & Architectural Requirements
## 1: AI Model Support
The module should support separate text and image models. Both model selectors shall appear in the main settings and image generation shall not have an enable/disable setting. The image API key is optional; when blank, the text API key is used for both services.

The module should also provide suggested models with descriptions, while allowing provider-supported model IDs to be entered.

## 2: Data ownership
Newly generated scenes, actors, items, and journals shall be placed in a root-level FoundryGPT folder for their respective document type. Existing folders shall be reused, and existing documents shall not be moved.

All generations are owned by the user, and are saved on the client for use.  The images shall be saved in the module directory in a "Generated" folder. The folder structure should be: 
FoundryGPT
    Generated:
        Images:
        Descriptions:
        Chats:

## 3: Unit Tests
All features should have accompanying unit tests as oppropriate.

## 4: Dependencies
there shall be no dependencies on other modules. 

## 5: Foundry Version
The module should be built for Foundry version 13

## 6: Randomization
The module uses AI models to create text and images; however, the logic and decisionmaking should be controlled completely deterministically through the model. meaning, while AI may generate an NPC description, picking that description to add to the context journal should use conventional randomness.  further, lists should use conventional randomness, not AI. We wish to use only as much AI as is required to generate the information we need.
