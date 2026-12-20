# Overview
FoundryGPT should be a module bringing AI support and aid to the FoundryVTT system.  It should not assume any system.  It should be user friendly, and everything should be opt-in. Nothing should be forced on the user.

# Part 1 - Functional Requirements
## 1: Setup
After installing the module, the user should go to the settings and select the AI model they wish to use, and provide a valid API key. the module should own valid models as a drop down, but the API key should be saved client side as a setting.

## 2: Lists and Generation Selections
The module should allow for different kinds of generations (outlined below), but in every case the generation should be guided using list of options, that can each be toggled on and off. These lists should work together to create a single prompt (by the model randomly selecting one or more options from each list), to create a prompt. For example, an NPC may have several lists: Race, Gender, Class.  Each list will have multiple options.  the module will then select from the options that are ENABLED to be used in the prompt.  We should not ask the user to provide text to generate, though there should be the option in each type of generation to allow a user override where they can add text.

The user should be allowed to create custom list templates, meaning if a user removes several checkmarks from a list, they may save that to a template, for use later.

All lists must be modifieable and saveable client side in the module's settings menu

Generation windows shall render every list option as an individual checkbox.  Unchecked options shall be excluded from deterministic selection; checked options shall remain eligible.  List-level enablement shall determine whether a list is available, while option-level checkboxes determine whether individual values may be selected.  Saving settings or generating content shall use explicit ApplicationV2 click handlers and shall not depend on nested forms.

All FoundryGPT list definitions shall be stored as JournalEntries in a Foundry VTT compendium supplied by the module.  The built-in compendium shall contain fully defined list journals, organized for scene, NPC, item, quest, fantasy, and sci-fi generation.  Users shall be able to import those journal entries into their world and modify or extend the imported copies; imported modifications shall be saved client-side with the module settings.  The original compendium journals shall remain read-only module-owned definitions and shall not be overwritten by local edits.

Lists must be able to be enabed/disabled in the settings menu

The lists must be grouped into themes, that can be quickly enabled or disabled based on theme (Fantasy, Sci-Fi) in the settings menu

Further, there should be a journal called "FoundryGPTContext" and that may be a place where the user may add campaign notes, and those notes may impact the generations.

All generations should have a dedicated window for its respective type of generation (outlined below), where the user may fill in the settings as they desire.

The system should have an option in the settings, allowing it to query random actors, items, scenes, and journals to add as context to future generations.

## 3: Scene Generation
The module should come with a macro, within a compendium, that can be added to the hotbar. This macro should allow a new Scene to be generated. The generator should create an image that accurately reflects the scene.  There should be options for World, region, city, location. and more lists for specific details of those. The module should save the generated image locally, and add a new scene with it set as background with no padding.

## 4: NPC Generation
The module should have another macro for NPC generation.  The generator should create an actor, create an image for the actor, add a token using the image, and a description for that NPC.  The appropriate lists should be created.

## 5: Item Generation
The module should have another macro for item generation. Items should create images, and descriptions based on the list selections

## 6: Quest Generation
the module should have a macro that generates quest and storylines. The quests should be written and saved to a new journal. 

## 7: NPC chatting
The user should be able to right click on an NPC, and select "Chat with". This should start a conversation, using Foundry's already existing text menu with the actor. the model should consume the actor's description and information as context for the chatting.  The conversation ends when the user selects an "End Conversation" button.

## 8: Automated Notetaking
The module should take key things and add them to the FoundryGPTContext journal. This should be allowed to be disabled in the settings. It should also have a setting controlled weight, as to how much power the journal context has over future generations.


# Part 2 - Implementation & Architectural Requirements
## 1: AI Model Support
The module should support separate text and image models. Both model selectors shall appear in the main settings and image generation shall not have an enable/disable setting. The image API key is optional; when blank, the text API key is used for both services.

The module should also outline which models in the dropdowns are best for what, and will use the most tokens for specific tasks.

## 2: Data ownership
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
