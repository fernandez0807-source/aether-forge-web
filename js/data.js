// Static Game Catalog: Elements, Synergies, Dragons, Artifacts, Cosmetics, Pass, Shop

import { ELEMENTS, ELEMENT_LIST, DRAGONS_CATALOG, DRAGON_LOOKS, DRAGON_ID_MIGRATION } from "./dragons.js";
export { ELEMENTS, ELEMENT_LIST, DRAGONS_CATALOG };
// Original Mechanic #1: Elemental Synergy Combos
export const SYNERGIES = {
  "fire+storm":     { id: "solar_flare",     name: "Solar Flare",     desc: "Scorches a + cross & +40% dragon charge", bonusScore: 180, chargeBonus: 22, effect: "cross" },
  "nature+water": { id: "verdant_bloom",   name: "Verdant Bloom",   desc: "+1 Trial Move & spawns a Star Gem",      bonusScore: 150, chargeBonus: 18, effect: "move_and_aether" },
  "fire+water":   { id: "steam_burst",     name: "Steam Burst",     desc: "Clears a 3x3 mist blast around match",    bonusScore: 200, chargeBonus: 20, effect: "blast3x3" },
  "earth+storm":    { id: "crystal_shatter", name: "Crystal Shatter", desc: "Converts 2 gems to your Dragon's element", bonusScore: 160, chargeBonus: 24, effect: "convert" },
  "aether_combo": { id: "aether_overdrive",name: "Aether Overdrive",desc: "2x Dragon Charge & +220 Resonance score", bonusScore: 220, chargeBonus: 35, effect: "overdrive" }
};

export function getSynergy(elA, elB) {
  if (!elA || !elB || elA === elB) return null;
  if (elA === "aether" || elB === "aether") return SYNERGIES.aether_combo;
  if ((elA === "nature" && elB === "earth") || (elA === "earth" && elB === "nature")) return SYNERGIES["nature+water"];
  const key = [elA, elB].sort().join("+");
  return SYNERGIES[key] || null;
}

export const COLLECTION_MILESTONES = [
  { count: 2, label: "Novice Keeper", bonusText: "+5% Trial Power", powerBonus: 0.05, rewardCrystals: 40 },
  { count: 4, label: "Dragon Keeper", bonusText: "+10% Trial Power", powerBonus: 0.10, rewardCrystals: 80 },
  { count: 6, label: "Elemental Champion", bonusText: "+15% Trial Power", powerBonus: 0.15, rewardCrystals: 150 },
  { count: 8, label: "Aether Sovereign", bonusText: "+25% Trial Power", powerBonus: 0.25, rewardCrystals: 300 }
];

// Craftable Evolving Artifacts
export const ARTIFACTS_CATALOG = [
  { id: "ember_anvil",   name: "Ember Anvil",   icon: "⚒️", element: "fire",   costShards: 12, costEssence: 60,  bonus: "+12% Fire & Trial Score",   scoreMult: 0.12 },
  { id: "tidal_lens",    name: "Tidal Lens",    icon: "🔍", element: "water",  costShards: 12, costEssence: 60,  bonus: "+15% Dragon Charge Rate",    chargeMult: 0.15 },
  { id: "terracore_idol",name: "Terracore Stone",icon: "🪨", element: "earth",  costShards: 15, costEssence: 80,  bonus: "+1 Extra Move in Trials",    extraMove: 1 },
  { id: "zephyr_prism",  name: "Storm Prism",  icon: "💠", element: "storm",    costShards: 15, costEssence: 80,  bonus: "+20% Anvil Heat Build",      heatMult: 0.20 },
  { id: "astral_crown",  name: "Starlight Crown",  icon: "👑", element: "aether", costShards: 20, costEssence: 120, bonus: "+20% All Synergy Damage",    synergyMult: 0.20 }
];

// Cosmetics & Status (fully cosmetic, visible in Multiplayer & Leaderboards)
export const COSMETICS_CATALOG = {
  looks: DRAGON_LOOKS,
  skins: [
    { id: "skin_obsidian_core", name: "Obsidian Core",  price: 0,   cssClass: "skin-obsidian", desc: "Default forged iron & indigo glow" },
    { id: "skin_solar_crucible",name: "Solar Crucible", price: 180, cssClass: "skin-solar",    desc: "Molten gold & crimson embers" },
    { id: "skin_astral_prism",  name: "Starlight Prism",   price: 220, cssClass: "skin-astral",   desc: "Iridescent starlight violet frame" },
    { id: "skin_eternal_flame", name: "Eternal Flame",  price: 0,   vipOnly: true, cssClass: "skin-eternal", desc: "VIP Exclusive gold-violet forge" }
  ],
  auras: [
    { id: "aura_none",       name: "Calm Spark",   price: 0,   color: "#64748b", desc: "Subtle natural shimmer" },
    { id: "aura_ember_halo", name: "Ember Sparkles",   price: 120, color: "#ff5a2f", desc: "Warm flickering flames around your dragon" },
    { id: "aura_tidal_mist", name: "Tidal Mist",   price: 120, color: "#26c6ff", desc: "Luminous ocean pulse" },
    { id: "aura_astral_ring",name: "Starlight Crown", price: 160, color: "#c084fc", desc: "Twinkling starlight around your dragon" }
  ],
  frames: [
    { id: "frame_iron",        name: "Iron Keeper",  price: 0,   badge: "⚔️", border: "#475569" },
    { id: "frame_forge_lord",  name: "Forge Lord",   price: 140, badge: "🔥", border: "#f97316" },
    { id: "frame_astral_crest",name: "Starlight Crest", price: 180, badge: "✨", border: "#a855f7" },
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
    { type: "essence", amount: 50, label: "50 Forge Dust" },
    { type: "crystals", amount: 25, label: "25 Crystals" },
    { type: "booster", key: "doubleCharge", amount: 1, label: "1x 2x Charge" },
    { type: "ticket", amount: 1, label: "1x Dragon Egg Ticket" },
    { type: "crystals", amount: 40, label: "40 Crystals" }
  ];
  const premRewards = [
    { type: "crystals", amount: 60, label: "60 Crystals" },
    { type: "ticket", amount: 2, label: "2x Dragon Egg Tickets" },
    { type: "booster", key: "rowCleave", amount: 2, label: "2x Row Cleave" },
    { type: "cosmetic", category: "auras", id: "aura_astral_ring", label: "Starlight Crown Sparkles" },
    { type: "dragon", id: "aether_aurel", label: "Aurelion (Legendary)" }
  ];
  let prem = premRewards[i % 3];
  if (tier === 5) prem = premRewards[3];
  if (tier === 3) prem = { type: "booster", key: "dragonElixir", amount: 3, label: "3x Dragon Snack" };
  if (tier === 10) prem = { type: "cosmetic", category: "skins", id: "skin_solar_crucible", label: "Solar Crucible Skin" };
  if (tier === 15) prem = premRewards[4];

  let free = freeRewards[i % freeRewards.length];
  if (tier === 2) free = { type: "booster", key: "dragonElixir", amount: 1, label: "1x Dragon Snack" };
  if (tier === 8) free = { type: "cosmetic", category: "looks", id: "look_rose", label: "Rose Quartz Dragon Scales" };
  return {
    tier,
    xpRequired,
    free,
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
    desc: "500 Aether Crystals + Exclusive Epic Founder's Magma Dragon Kaeldrak + 4 Boosters + Full Lives",
    crystals: 500,
    dragonId: "fire_kaeldrak",
    boosters: { doubleCharge: 2, rowCleave: 1, dragonElixir: 1 }
  },
  crystalPacks: [
    { id: "crystals_100",  name: "Handful of Aether", crystals: 100,  price: "$0.99", tag: "" },
    { id: "crystals_550",  name: "Crucible Pouch",    crystals: 550,  price: "$4.99", tag: "POPULAR" },
    { id: "crystals_1400", name: "Forge Chest",       crystals: 1400, price: "$9.99", tag: "BEST VALUE" },
    { id: "crystals_3500", name: "Starlight Vault",      crystals: 3500, price: "$24.99", tag: "WHALE TIER" }
  ],
  premiumPass: {
    id: "season_pass_premium",
    name: "Forge Season Premium Pass",
    price: "$7.99",
    desc: "Unlocks all 15 Premium Track rewards including Solar Crucible Skin & Legendary Aurelion."
  },
  eternalVip: {
    id: "eternal_vip",
    name: "Eternal Forge VIP (Monthly)",
    price: "$4.99/mo",
    desc: "Zero interstitial ads, +30 daily Aether Crystals, 2x faster Life regen (15m), exclusive Eternal Sovereign golden dragon look, Eternal Flame forge skin & title frame, early event access."
  }
};

// Offline Expedition Options (Original Mechanic #4)
export const EXPEDITIONS = [
  { id: "exp_quick",  name: "Ember Outskirts", durationSec: 90,  essence: 45,  shards: 3, dragonXp: 25, desc: "Quick 90s scout for fast prototype testing" },
  { id: "exp_mid",    name: "Sunken Crucible", durationSec: 600, essence: 140, shards: 9, dragonXp: 70, desc: "10-min delve for rich elemental shards" },
  { id: "exp_deep",   name: "Starlight Spire",    durationSec: 1800,essence: 320, shards: 18,dragonXp: 150,desc: "30-min deep expedition + bonus Crystals", crystals: 15 }
];

// Simulated Leaderboard & Club Rivals
export const SIMULATED_RIVALS = [
  { name: "MeadowForge", dragon: "Aurelion", stage: 3, frame: "frame_astral_crest", aura: "aura_astral_ring", vip: true,  score: 2640, club: "Obsidian Guild" },
  { name: "Kaelen_99",     dragon: "Thalassyn", stage: 2, frame: "frame_forge_lord",   aura: "aura_tidal_mist",  vip: false, score: 2180, club: "Solar Anvil" },
  { name: "GemKeeper",    dragon: "Luminar",   stage: 2, frame: "frame_astral_crest", aura: "aura_ember_halo",  vip: true,  score: 1890, club: "Obsidian Guild" },
  { name: "IgnisPrime",    dragon: "Pyrax",     stage: 3, frame: "frame_forge_lord",   aura: "aura_ember_halo",  vip: false, score: 1620, club: "Ember Crew" },
  { name: "TideRunner",    dragon: "Glacira",   stage: 2, frame: "frame_iron",         aura: "aura_tidal_mist",  vip: false, score: 1340, club: "Solar Anvil" },
  { name: "MossKnight",    dragon: "Verdanth",  stage: 1, frame: "frame_iron",         aura: "aura_none",        vip: false, score: 980,  club: "Ember Crew" }
];
