// Static Game Catalog: Elements, Synergies, Spirits, Artifacts, Cosmetics, Pass, Shop

export const ELEMENTS = {
  fire:   { id: "fire",   name: "Ignis",  symbol: "🔥", color: "#ff5a2f", glow: "rgba(255,90,47,0.55)",  bg: "#3b140c" },
  water:  { id: "water",  name: "Tide",   symbol: "💧", color: "#26c6ff", glow: "rgba(38,198,255,0.55)", bg: "#0c2b3b" },
  earth:  { id: "earth",  name: "Terra",  symbol: "🌿", color: "#4ade80", glow: "rgba(74,222,128,0.55)", bg: "#10331e" },
  air:    { id: "air",    name: "Zephyr", symbol: "💨", color: "#e2e8f0", glow: "rgba(226,232,240,0.5)", bg: "#222b3d" },
  aether: { id: "aether", name: "Aether", symbol: "✨", color: "#c084fc", glow: "rgba(192,132,252,0.6)", bg: "#2a1440" }
};

export const ELEMENT_LIST = ["fire", "water", "earth", "air", "aether"];

// Original Mechanic #1: Elemental Synergy Combos
export const SYNERGIES = {
  "air+fire":     { id: "solar_flare",     name: "Solar Flare",     desc: "Scorches a + cross & +40% spirit charge", bonusScore: 180, chargeBonus: 22, effect: "cross" },
  "earth+water":  { id: "verdant_bloom",   name: "Verdant Bloom",   desc: "+1 Trial Move & spawns Aether rune",      bonusScore: 150, chargeBonus: 18, effect: "move_and_aether" },
  "fire+water":   { id: "steam_burst",     name: "Steam Burst",     desc: "Clears a 3x3 mist blast around match",    bonusScore: 200, chargeBonus: 20, effect: "blast3x3" },
  "air+earth":    { id: "crystal_shatter", name: "Crystal Shatter", desc: "Converts 2 runes to your Spirit's element", bonusScore: 160, chargeBonus: 24, effect: "convert" },
  "aether_combo": { id: "aether_overdrive",name: "Aether Overdrive",desc: "2x Spirit Charge & +220 Resonance score", bonusScore: 220, chargeBonus: 35, effect: "overdrive" }
};

export function getSynergy(elA, elB) {
  if (!elA || !elB || elA === elB) return null;
  if (elA === "aether" || elB === "aether") return SYNERGIES.aether_combo;
  const key = [elA, elB].sort().join("+");
  return SYNERGIES[key] || null;
}

// Living Elemental Spirits (persistent identity, 3 evolution stages, mood)
export const SPIRITS_CATALOG = [
  {
    id: "ember_fox",
    name: "Pyra",
    title: "Ember Kit",
    element: "fire",
    rarity: "Common",
    basePower: 110,
    ability: "+15% Ignis match score",
    stages: [
      { stage: 1, name: "Pyra Spark", icon: "🦊", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Pyra Warden", icon: "🔥🦊", xpReq: 120, powerMult: 1.45 },
      { stage: 3, name: "Pyra Ascendant", icon: "👑🦊", xpReq: 320, powerMult: 2.05 }
    ]
  },
  {
    id: "tide_sprite",
    name: "Nereia",
    title: "Tide Sprite",
    element: "water",
    rarity: "Common",
    basePower: 110,
    ability: "+20% Cascade bonus",
    stages: [
      { stage: 1, name: "Nereia Drop", icon: "🐙", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Nereia Current", icon: "💧🐙", xpReq: 120, powerMult: 1.45 },
      { stage: 3, name: "Nereia Sovereign", icon: "🌊👑", xpReq: 320, powerMult: 2.05 }
    ]
  },
  {
    id: "moss_golem",
    name: "Bramble",
    title: "Terra Sprout",
    element: "earth",
    rarity: "Common",
    basePower: 115,
    ability: "+10% Artifact Shard drop",
    stages: [
      { stage: 1, name: "Bramble Seed", icon: "🐢", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Bramble Bastion", icon: "🌿🐢", xpReq: 120, powerMult: 1.45 },
      { stage: 3, name: "Bramble Monolith", icon: "⛰️👑", xpReq: 320, powerMult: 2.05 }
    ]
  },
  {
    id: "gale_owl",
    name: "Vesper",
    title: "Zephyr Owl",
    element: "air",
    rarity: "Rare",
    basePower: 130,
    ability: "+15% Anvil Heat gain",
    stages: [
      { stage: 1, name: "Vesper Chick", icon: "🦉", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Vesper Tempest", icon: "💨🦉", xpReq: 140, powerMult: 1.5 },
      { stage: 3, name: "Vesper Skyking", icon: "⚡🦉", xpReq: 360, powerMult: 2.15 }
    ]
  },
  {
    id: "astral_wisp",
    name: "Lumina",
    title: "Astral Wisp",
    element: "aether",
    rarity: "Rare",
    basePower: 135,
    ability: "+25% Aether rune charge",
    stages: [
      { stage: 1, name: "Lumina Mote", icon: "🦋", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Lumina Weaver", icon: "✨🦋", xpReq: 140, powerMult: 1.5 },
      { stage: 3, name: "Lumina Celestial", icon: "🌌🦋", xpReq: 360, powerMult: 2.2 }
    ]
  },
  {
    id: "cinder_wolf",
    name: "Kael",
    title: "Founder's Hound",
    element: "fire",
    rarity: "Epic",
    basePower: 155,
    ability: "Starts Trials at 25% Anvil Heat",
    stages: [
      { stage: 1, name: "Kael Pup", icon: "🐺", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Kael Blazefang", icon: "🔥🐺", xpReq: 160, powerMult: 1.55 },
      { stage: 3, name: "Kael Hellforge", icon: "☄️🐺", xpReq: 400, powerMult: 2.3 }
    ]
  },
  {
    id: "abyssal_leviathan",
    name: "Thalassa",
    title: "Deep Serpent",
    element: "water",
    rarity: "Epic",
    basePower: 155,
    ability: "+25% Raid Boss damage",
    stages: [
      { stage: 1, name: "Thalassa Eel", icon: "🐉", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Thalassa Wyrm", icon: "🌊🐉", xpReq: 160, powerMult: 1.55 },
      { stage: 3, name: "Thalassa Leviathan", icon: "🔱🐉", xpReq: 400, powerMult: 2.3 }
    ]
  },
  {
    id: "terra_colossus",
    name: "Oryn",
    title: "Crystal Titan",
    element: "earth",
    rarity: "Epic",
    basePower: 160,
    ability: "+1 Bonus Move in Trials",
    stages: [
      { stage: 1, name: "Oryn Shard", icon: "🗿", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Oryn Sentinel", icon: "💎🗿", xpReq: 160, powerMult: 1.55 },
      { stage: 3, name: "Oryn Colossus", icon: "🏔️👑", xpReq: 400, powerMult: 2.3 }
    ]
  },
  {
    id: "solaris_drake",
    name: "Aurelius",
    title: "Solaris Drake",
    element: "aether",
    rarity: "Legendary",
    basePower: 190,
    ability: "+30% Synergy Score & Radiant Aura",
    stages: [
      { stage: 1, name: "Aurelius Hatchling", icon: "🐲", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Aurelius Sunwing", icon: "☀️🐲", xpReq: 180, powerMult: 1.6 },
      { stage: 3, name: "Aurelius Eternal", icon: "🌟🐲", xpReq: 450, powerMult: 2.5 }
    ]
  },
  {
    id: "zephyr_phoenix",
    name: "Seraph",
    title: "Storm Phoenix",
    element: "air",
    rarity: "Legendary",
    basePower: 185,
    ability: "+20% All-Element Charge",
    stages: [
      { stage: 1, name: "Seraph Plume", icon: "🦅", xpReq: 0, powerMult: 1.0 },
      { stage: 2, name: "Seraph Cyclone", icon: "🌪️🦅", xpReq: 180, powerMult: 1.6 },
      { stage: 3, name: "Seraph Nova", icon: "⚡👑", xpReq: 450, powerMult: 2.45 }
    ]
  }
];

export const COLLECTION_MILESTONES = [
  { count: 2, label: "Novice Keeper", bonusText: "+5% Trial Power", powerBonus: 0.05, rewardCrystals: 40 },
  { count: 4, label: "Spirit Binder", bonusText: "+10% Trial Power", powerBonus: 0.10, rewardCrystals: 80 },
  { count: 6, label: "Elemental Archon", bonusText: "+15% Trial Power", powerBonus: 0.15, rewardCrystals: 150 },
  { count: 8, label: "Aether Sovereign", bonusText: "+25% Trial Power", powerBonus: 0.25, rewardCrystals: 300 }
];

// Craftable Evolving Artifacts
export const ARTIFACTS_CATALOG = [
  { id: "ember_anvil",   name: "Ember Anvil",   icon: "⚒️", element: "fire",   costShards: 12, costEssence: 60,  bonus: "+12% Fire & Trial Score",   scoreMult: 0.12 },
  { id: "tidal_lens",    name: "Tidal Lens",    icon: "🔮", element: "water",  costShards: 12, costEssence: 60,  bonus: "+15% Spirit Charge Rate",    chargeMult: 0.15 },
  { id: "terracore_idol",name: "Terracore Idol",icon: "🗿", element: "earth",  costShards: 15, costEssence: 80,  bonus: "+1 Extra Move in Trials",    extraMove: 1 },
  { id: "zephyr_prism",  name: "Zephyr Prism",  icon: "💠", element: "air",    costShards: 15, costEssence: 80,  bonus: "+20% Anvil Heat Build",      heatMult: 0.20 },
  { id: "astral_crown",  name: "Astral Crown",  icon: "👑", element: "aether", costShards: 20, costEssence: 120, bonus: "+20% All Synergy Damage",    synergyMult: 0.20 }
];

// Cosmetics & Status (fully cosmetic, visible in Multiplayer & Leaderboards)
export const COSMETICS_CATALOG = {
  skins: [
    { id: "skin_obsidian_core", name: "Obsidian Core",  price: 0,   cssClass: "skin-obsidian", desc: "Default forged iron & indigo glow" },
    { id: "skin_solar_crucible",name: "Solar Crucible", price: 180, cssClass: "skin-solar",    desc: "Molten gold & crimson embers" },
    { id: "skin_astral_prism",  name: "Astral Prism",   price: 220, cssClass: "skin-astral",   desc: "Iridescent starlight violet frame" },
    { id: "skin_eternal_flame", name: "Eternal Flame",  price: 0,   vipOnly: true, cssClass: "skin-eternal", desc: "VIP Exclusive gold-violet forge" }
  ],
  auras: [
    { id: "aura_none",       name: "Calm Spark",   price: 0,   color: "#64748b", desc: "Subtle natural shimmer" },
    { id: "aura_ember_halo", name: "Ember Halo",   price: 120, color: "#ff5a2f", desc: "Blazing flame ring around your spirit" },
    { id: "aura_tidal_mist", name: "Tidal Mist",   price: 120, color: "#26c6ff", desc: "Luminous ocean pulse" },
    { id: "aura_astral_ring",name: "Astral Crown", price: 160, color: "#c084fc", desc: "Orbiting starlight halo" }
  ],
  frames: [
    { id: "frame_iron",        name: "Iron Keeper",  price: 0,   badge: "⚔️", border: "#475569" },
    { id: "frame_forge_lord",  name: "Forge Lord",   price: 140, badge: "🔥", border: "#f97316" },
    { id: "frame_astral_crest",name: "Astral Crest", price: 180, badge: "✨", border: "#a855f7" },
    { id: "frame_eternal_vip", name: "Eternal VIP",  price: 0,   vipOnly: true, badge: "👑", border: "#fbbf24" }
  ],
  trails: [
    { id: "trail_sparks",    name: "Forge Sparks", price: 0,   color: "#fbbf24" },
    { id: "trail_starlight", name: "Starlight",    price: 100, color: "#c084fc" },
    { id: "trail_plasma",    name: "Neon Plasma",  price: 120, color: "#26c6ff" },
    { id: "trail_emerald",   name: "Verdant Arc",  price: 100, color: "#4ade80" }
  ]
};

// 15-Tier Forge Season Battle Pass
export const BATTLE_PASS_TIERS = Array.from({ length: 15 }, (_, i) => {
  const tier = i + 1;
  const xpRequired = tier * 100;
  const freeRewards = [
    { type: "essence", amount: 50, label: "50 Essence" },
    { type: "crystals", amount: 25, label: "25 Crystals" },
    { type: "booster", key: "doubleCharge", amount: 1, label: "1x 2x Charge" },
    { type: "ticket", amount: 1, label: "1x Summon Ticket" },
    { type: "crystals", amount: 40, label: "40 Crystals" }
  ];
  const premRewards = [
    { type: "crystals", amount: 60, label: "60 Crystals" },
    { type: "ticket", amount: 2, label: "2x Summon Tickets" },
    { type: "booster", key: "rowCleave", amount: 2, label: "2x Row Cleave" },
    { type: "cosmetic", category: "auras", id: "aura_astral_ring", label: "Astral Crown Aura" },
    { type: "spirit", id: "solaris_drake", label: "Aurelius (Legendary)" }
  ];
  let prem = premRewards[i % 3];
  if (tier === 5) prem = premRewards[3];
  if (tier === 10) prem = { type: "cosmetic", category: "skins", id: "skin_solar_crucible", label: "Solar Crucible Skin" };
  if (tier === 15) prem = premRewards[4];

  return {
    tier,
    xpRequired,
    free: freeRewards[i % freeRewards.length],
    premium: prem
  };
});

// Simulated Shop Packs
export const SHOP_PACKS = {
  foundersPack: {
    id: "founders_pack",
    name: "Day-1 Founder's Pack",
    tag: "92% OFF • ONE-TIME",
    price: "$1.99",
    originalPrice: "$24.99",
    desc: "500 Aether Crystals + Exclusive Epic Spirit Kael + 3 Boosters + Full Lives",
    crystals: 500,
    spiritId: "cinder_wolf",
    boosters: { doubleCharge: 2, rowCleave: 1 }
  },
  crystalPacks: [
    { id: "crystals_100",  name: "Handful of Aether", crystals: 100,  price: "$0.99", tag: "" },
    { id: "crystals_550",  name: "Crucible Pouch",    crystals: 550,  price: "$4.99", tag: "POPULAR" },
    { id: "crystals_1400", name: "Forge Chest",       crystals: 1400, price: "$9.99", tag: "BEST VALUE" },
    { id: "crystals_3500", name: "Astral Vault",      crystals: 3500, price: "$24.99", tag: "WHALE TIER" }
  ],
  premiumPass: {
    id: "season_pass_premium",
    name: "Forge Season Premium Pass",
    price: "$7.99",
    desc: "Unlocks all 15 Premium Track rewards including Solar Crucible Skin & Legendary Aurelius."
  },
  eternalVip: {
    id: "eternal_vip",
    name: "Eternal Forge VIP (Monthly)",
    price: "$4.99/mo",
    desc: "Zero interstitial ads, +30 daily Aether Crystals, 2x faster Life regen (15m), VIP Eternal Flame skin & title frame, early event access."
  }
};

// Offline Expedition Options (Original Mechanic #4)
export const EXPEDITIONS = [
  { id: "exp_quick",  name: "Ember Outskirts", durationSec: 90,  essence: 45,  shards: 3, spiritXp: 25, desc: "Quick 90s scout for fast prototype testing" },
  { id: "exp_mid",    name: "Sunken Crucible", durationSec: 600, essence: 140, shards: 9, spiritXp: 70, desc: "10-min delve for rich elemental shards" },
  { id: "exp_deep",   name: "Astral Spire",    durationSec: 1800,essence: 320, shards: 18,spiritXp: 150,desc: "30-min deep expedition + bonus Crystals", crystals: 15 }
];

// Simulated Leaderboard & Club Rivals
export const SIMULATED_RIVALS = [
  { name: "ValkyrieForge", spirit: "Aurelius", stage: 3, frame: "frame_astral_crest", aura: "aura_astral_ring", vip: true,  score: 2640, club: "Obsidian Guild" },
  { name: "Kaelen_99",     spirit: "Thalassa", stage: 2, frame: "frame_forge_lord",   aura: "aura_tidal_mist",  vip: false, score: 2180, club: "Solar Anvil" },
  { name: "RuneWeaver",    spirit: "Lumina",   stage: 2, frame: "frame_astral_crest", aura: "aura_ember_halo",  vip: true,  score: 1890, club: "Obsidian Guild" },
  { name: "IgnisPrime",    spirit: "Pyra",     stage: 3, frame: "frame_forge_lord",   aura: "aura_ember_halo",  vip: false, score: 1620, club: "Ember Pact" },
  { name: "TideRunner",    spirit: "Nereia",   stage: 2, frame: "frame_iron",         aura: "aura_tidal_mist",  vip: false, score: 1340, club: "Solar Anvil" },
  { name: "MossKnight",    spirit: "Bramble",  stage: 1, frame: "frame_iron",         aura: "aura_none",        vip: false, score: 980,  club: "Ember Pact" }
];
