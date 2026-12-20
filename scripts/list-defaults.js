// Compatibility snapshot; generators use the explicitly imported list cache.
export const DEFAULT_LISTS = {
  "itemType": {
    "label": "Item Type",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Weapon",
      "Armor",
      "Tool",
      "Ring",
      "Amulet",
      "Consumable",
      {
        "value": "Potion",
        "theme": "Fantasy"
      },
      {
        "value": "Scroll",
        "theme": "Fantasy"
      },
      {
        "value": "Relic",
        "theme": "Fantasy"
      },
      {
        "value": "Wondrous item",
        "theme": "Fantasy"
      },
      {
        "value": "Energy weapon",
        "theme": "Sci-Fi"
      },
      {
        "value": "Cybernetic implant",
        "theme": "Sci-Fi"
      },
      {
        "value": "Data chip",
        "theme": "Sci-Fi"
      },
      {
        "value": "Gadget",
        "theme": "Sci-Fi"
      }
    ]
  },
  "itemMaterial": {
    "label": "Material",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Iron",
      "Steel",
      "Silver",
      "Gold",
      "Bronze",
      "Wood",
      "Obsidian",
      "Crystal",
      "Bone",
      "Cloth",
      {
        "value": "Composite",
        "theme": "Sci-Fi"
      },
      {
        "value": "Ceramic",
        "theme": "Sci-Fi"
      },
      {
        "value": "Titanium alloy",
        "theme": "Sci-Fi"
      }
    ]
  },
  "itemQuality": {
    "label": "Craftsmanship",
    "enabled": true,
    "options": [
      "Crude",
      "Functional",
      "Fine",
      "Masterwork",
      "Exquisite"
    ]
  },
  "itemCondition": {
    "label": "Condition",
    "enabled": true,
    "options": [
      "Damaged",
      "Worn",
      "Maintained",
      "Pristine"
    ]
  },
  "itemRarity": {
    "label": "Rarity",
    "enabled": true,
    "options": [
      "Common",
      "Uncommon",
      "Rare",
      "Very rare",
      "Legendary",
      "Unique"
    ]
  },
  "itemPower": {
    "label": "Function",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Protection",
      "Healing",
      "Deception",
      "Strength enhancement",
      "Offense",
      "Transformation",
      {
        "value": "Divination",
        "theme": "Fantasy"
      },
      {
        "value": "Summoning",
        "theme": "Fantasy"
      }
    ]
  },
  "itemAge": {
    "label": "Object Age",
    "enabled": true,
    "options": [
      "Recently made",
      "Decades old",
      "Centuries old",
      "Ancient"
    ]
  },
  "npcLevel": {
    "label": "Character Level",
    "enabled": true,
    "options": [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
      "18",
      "19",
      "20"
    ]
  },
  "sceneLocation": {
    "label": "Location Type",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      {
        "value": "Tavern",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Temple",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Manor",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Warehouse",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Shop",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Tower",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Workshop",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Library",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Dungeon",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Castle",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Monastery",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Orbital station",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Moon base",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Research facility",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Building"
        }
      },
      {
        "value": "Merchant ship",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Warship",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Fishing boat",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Ferry",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Smuggler vessel",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Airship",
        "theme": "Fantasy",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Starship",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Derelict spacecraft",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Ship"
        }
      },
      {
        "value": "Forest clearing",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Bridge",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Ruins",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Mountain pass",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Campsite",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Cave entrance",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Village square",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Village",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "City",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Fortress",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Road",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Hidden valley",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Borderland",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Alien planet",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Asteroid",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Colony",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Megacity",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Outdoor"
        }
      },
      {
        "value": "Dyson structure",
        "theme": "Sci-Fi",
        "when": {
          "locationKind": "Outdoor"
        }
      }
    ]
  },
  "npcRace": {
    "label": "Ancestry",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Human",
      {
        "value": "Elf",
        "theme": "Fantasy"
      },
      {
        "value": "Dwarf",
        "theme": "Fantasy"
      },
      {
        "value": "Halfling",
        "theme": "Fantasy"
      },
      {
        "value": "Orc",
        "theme": "Fantasy"
      },
      {
        "value": "Tiefling",
        "theme": "Fantasy"
      },
      {
        "value": "Gnome",
        "theme": "Fantasy"
      },
      {
        "value": "Goblin",
        "theme": "Fantasy"
      },
      {
        "value": "Dragonborn",
        "theme": "Fantasy"
      },
      {
        "value": "Android",
        "theme": "Sci-Fi"
      },
      {
        "value": "Alien",
        "theme": "Sci-Fi"
      }
    ]
  },
  "npcGender": {
    "label": "Gender",
    "enabled": true,
    "options": [
      "Woman",
      "Man",
      "Nonbinary"
    ]
  },
  "npcAge": {
    "label": "Life Stage",
    "enabled": true,
    "options": [
      "Child",
      "Young adult",
      "Adult",
      "Middle-aged",
      "Older adult",
      "Ancient"
    ]
  },
  "npcClass": {
    "label": "Class or Role",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Warrior",
      "Rogue",
      "Scholar",
      "Healer",
      "Scout",
      {
        "value": "Mage",
        "theme": "Fantasy"
      },
      {
        "value": "Cleric",
        "theme": "Fantasy"
      },
      {
        "value": "Ranger",
        "theme": "Fantasy"
      },
      {
        "value": "Druid",
        "theme": "Fantasy"
      },
      {
        "value": "Bard",
        "theme": "Fantasy"
      },
      {
        "value": "Paladin",
        "theme": "Fantasy"
      },
      {
        "value": "Monk",
        "theme": "Fantasy"
      },
      {
        "value": "Pilot",
        "theme": "Sci-Fi"
      },
      {
        "value": "Engineer",
        "theme": "Sci-Fi"
      },
      {
        "value": "Medic",
        "theme": "Sci-Fi"
      },
      {
        "value": "Hacker",
        "theme": "Sci-Fi"
      },
      {
        "value": "Scientist",
        "theme": "Sci-Fi"
      }
    ]
  },
  "npcBackground": {
    "label": "Background",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Noble upbringing",
      "Military upbringing",
      "Raised in a remote community",
      "Raised in a city",
      "Former apprentice",
      "Former prisoner",
      "Academic upbringing",
      "Nomadic upbringing"
    ]
  },
  "npcPersonality": {
    "label": "Personality",
    "enabled": true,
    "options": [
      "Brave",
      "Cautious",
      "Cheerful",
      "Suspicious",
      "Ambitious",
      "Compassionate",
      "Grim",
      "Eccentric",
      "Patient",
      "Impulsive"
    ]
  },
  "npcMotivation": {
    "label": "Motivation",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Protect family",
      "Gain knowledge",
      "Seek redemption",
      "Accumulate wealth",
      "Protect a secret",
      "Seek revenge",
      "Explore",
      "Gain status",
      "Find belonging",
      {
        "value": "Serve a deity",
        "theme": "Fantasy"
      }
    ]
  },
  "npcAppearance": {
    "label": "Physical Appearance",
    "enabled": true,
    "options": [
      "Scarred",
      "Weathered",
      "Tattooed",
      "Wild-haired",
      "Pale",
      "Broad-shouldered",
      "Freckled",
      "Limping",
      "Tall",
      "Short"
    ]
  },
  "questObjective": {
    "label": "Objective",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Rescue a captive",
      "Investigate a mystery",
      "Recover an object",
      "Negotiate a settlement",
      "Explore uncharted territory",
      "Infiltrate a secure site",
      "Escort a traveller",
      "Capture a fugitive",
      "Defend a location",
      "Uncover a secret",
      "Deliver a message",
      {
        "value": "Break a curse",
        "theme": "Fantasy"
      },
      {
        "value": "Prevent a ritual",
        "theme": "Fantasy"
      }
    ]
  },
  "questAntagonist": {
    "label": "Antagonist",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Bandit leader",
      "Corrupt official",
      "Mysterious benefactor",
      {
        "value": "Cult leader",
        "theme": "Fantasy"
      },
      {
        "value": "Dragon",
        "theme": "Fantasy"
      },
      {
        "value": "Necromancer",
        "theme": "Fantasy"
      },
      {
        "value": "Warlock",
        "theme": "Fantasy"
      },
      {
        "value": "Rogue AI",
        "theme": "Sci-Fi"
      },
      {
        "value": "Corporate executive",
        "theme": "Sci-Fi"
      },
      {
        "value": "Alien commander",
        "theme": "Sci-Fi"
      }
    ]
  },
  "questComplication": {
    "label": "Complication",
    "enabled": true,
    "options": [
      "A traitor",
      "Bad weather",
      "A rival party",
      "Limited time",
      "A moral choice",
      "An unreliable guide",
      "Political tension",
      "A false accusation"
    ]
  },
  "questReward": {
    "label": "Reward",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Information",
      "Land",
      "Favor",
      "Renown",
      "Safe passage",
      "Rare resource",
      {
        "value": "Gold",
        "theme": "Fantasy"
      },
      {
        "value": "Magic item",
        "theme": "Fantasy"
      },
      {
        "value": "Credits",
        "theme": "Sci-Fi"
      },
      {
        "value": "Advanced device",
        "theme": "Sci-Fi"
      },
      {
        "value": "Data cache",
        "theme": "Sci-Fi"
      }
    ]
  },
  "sceneWorld": {
    "label": "Setting Genre",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      {
        "value": "High fantasy",
        "theme": "Fantasy"
      },
      {
        "value": "Dark fantasy",
        "theme": "Fantasy"
      },
      {
        "value": "Sword and sorcery",
        "theme": "Fantasy"
      },
      {
        "value": "Folk fantasy",
        "theme": "Fantasy"
      },
      {
        "value": "Heroic fantasy",
        "theme": "Fantasy"
      },
      {
        "value": "Low fantasy",
        "theme": "Fantasy"
      },
      {
        "value": "Space opera",
        "theme": "Sci-Fi"
      },
      {
        "value": "Cyberpunk",
        "theme": "Sci-Fi"
      },
      {
        "value": "Post-apocalyptic",
        "theme": "Sci-Fi"
      },
      {
        "value": "Interstellar",
        "theme": "Sci-Fi"
      },
      {
        "value": "Near future",
        "theme": "Sci-Fi"
      },
      {
        "value": "First contact",
        "theme": "Sci-Fi"
      }
    ]
  },
  "sceneRegion": {
    "label": "Terrain",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Mountains",
      "Coast",
      "Forest",
      "Desert",
      "Wetlands",
      "Plains",
      "Tundra",
      "Islands",
      "River valley",
      "Volcanic terrain",
      "Cultivated land",
      {
        "value": "Space",
        "theme": "Sci-Fi"
      }
    ]
  },
  "sceneTime": {
    "label": "Time of Day",
    "enabled": true,
    "options": [
      "Dawn",
      "Morning",
      "Midday",
      "Afternoon",
      "Sunset",
      "Night"
    ]
  },
  "sceneWeather": {
    "label": "Weather",
    "enabled": true,
    "options": [
      "Clear",
      "Overcast",
      "Rain",
      "Fog",
      "Snow",
      "Thunderstorm",
      "Windy"
    ]
  },
  "sceneMood": {
    "label": "Atmosphere",
    "enabled": true,
    "options": [
      "Peaceful",
      "Tense",
      "Mysterious",
      "Ominous",
      "Celebratory",
      "Melancholy",
      "Triumphant",
      "Heroic",
      "Comedic",
      "Romantic"
    ]
  },
  "sciTech": {
    "label": "Technology",
    "themes": [
      "Sci-Fi"
    ],
    "enabled": false,
    "options": [
      "Cybernetics",
      "Artificial intelligence",
      "Nanotechnology",
      "Faster-than-light travel",
      "Energy shields",
      "Genetic engineering",
      "Robotics",
      "Quantum systems"
    ]
  },
  "factionType": {
    "label": "Faction Type",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Research guild",
      "Smuggler union",
      {
        "value": "Fey court",
        "theme": "Fantasy"
      },
      {
        "value": "Knightly order",
        "theme": "Fantasy"
      },
      {
        "value": "Wizard conclave",
        "theme": "Fantasy"
      },
      {
        "value": "Corporate enclave",
        "theme": "Sci-Fi"
      },
      {
        "value": "Planetary republic",
        "theme": "Sci-Fi"
      },
      {
        "value": "Alien alliance",
        "theme": "Sci-Fi"
      },
      {
        "value": "Synthetic collective",
        "theme": "Sci-Fi"
      },
      {
        "value": "Rebel fleet",
        "theme": "Sci-Fi"
      }
    ]
  },
  "threatType": {
    "label": "Threat",
    "themes": [
      "Fantasy",
      "Sci-Fi"
    ],
    "enabled": true,
    "options": [
      "Civil war",
      "Resource collapse",
      "Natural disaster",
      {
        "value": "Undead uprising",
        "theme": "Fantasy"
      },
      {
        "value": "Dragon rampage",
        "theme": "Fantasy"
      },
      {
        "value": "Magical catastrophe",
        "theme": "Fantasy"
      },
      {
        "value": "AI uprising",
        "theme": "Sci-Fi"
      },
      {
        "value": "Alien incursion",
        "theme": "Sci-Fi"
      },
      {
        "value": "Biohazard",
        "theme": "Sci-Fi"
      },
      {
        "value": "Solar event",
        "theme": "Sci-Fi"
      },
      {
        "value": "Rogue fleet",
        "theme": "Sci-Fi"
      }
    ]
  }
};
