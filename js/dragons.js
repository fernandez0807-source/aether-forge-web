// Dragon roster and elemental combat rules.
export const ELEMENTS = {
  fire:   { gem: "Fire Gem", id: "fire",   name: "Fire",   symbol: "🔥", color: "#ff6a2a", glow: "rgba(255,106,42,0.55)", bg: "#3b140c" },
  nature: { gem: "Leaf Gem", id: "nature", name: "Nature", symbol: "🌿", color: "#65d96b", glow: "rgba(101,217,107,0.55)", bg: "#10331e" },
  earth:  { gem: "Rock Gem", id: "earth",  name: "Earth",  symbol: "◆", color: "#e0b45c", glow: "rgba(224,180,92,0.55)", bg: "#382a10" },
  storm:  { gem: "Lightning Gem", id: "storm",  name: "Storm",  symbol: "⚡", color: "#f4ed65", glow: "rgba(244,237,101,0.5)", bg: "#302e10" },
  water:  { gem: "Water Gem", id: "water",  name: "Water",  symbol: "💧", color: "#35c8ff", glow: "rgba(53,200,255,0.55)", bg: "#0c2b3b" },
  aether: { gem: "Star Gem", id: "aether", name: "Aether", symbol: "★", color: "#c084fc", glow: "rgba(192,132,252,0.6)", bg: "#2a1440" }
};
export const ELEMENT_LIST = ["fire", "nature", "earth", "storm", "water", "aether"];
export const STRONG_AGAINST = { fire: "nature", nature: "earth", earth: "storm", storm: "water", water: "fire", aether: "aether" };
export function weaknessOf(element) {
  return Object.keys(STRONG_AGAINST).find(k => STRONG_AGAINST[k] === element) || "aether";
}
export function effectiveness(attack, defend) {
  if (STRONG_AGAINST[attack] === defend) return 1.5;
  if (STRONG_AGAINST[defend] === attack) return 0.7;
  return 1;
}

const roster = [
  ["ember_fox", "fire_pyrax", "Pyrax", "Ember Dragon", "fire", "Common", 110, "Fire Breath", "fire", [1,2,3], "Burns {n} row(s) and sears the enemy"],
  ["moss_golem", "nature_verdanth", "Verdanth", "Thorn Dragon", "nature", "Common", 115, "Thorn Bloom", "nature", [6,9,12], "Clears {n} gems with thorns and heals your team"],
  ["tide_sprite", "water_glacira", "Glacira", "Frost Dragon", "water", "Common", 110, "Frost Freeze", "water", [1,2,3], "Freezes {n} column(s): shatters ice and delays the enemy attack"],
  ["terra_colossus", "earth_orynth", "Orynth", "Stone Dragon", "earth", "Common", 125, "Earthquake", "earth", [5,8,12], "Clears {n} gems, reshuffles the board and shields your team"],
  ["gale_owl", "storm_volthar", "Volthar", "Storm Dragon", "storm", "Rare", 130, "Chain Lightning", "storm", [6,9,13], "Chains lightning through {n} gems"],
  ["astral_wisp", "aether_luminar", "Luminar", "Aether Dragon", "aether", "Rare", 135, "Aether Wing Gust", "aether", [1,2,3], "Sweeps both diagonals with a radius-{n} wing gust"],
  ["cinder_wolf", "fire_kaeldrak", "Kaeldrak", "Founder's Magma Dragon", "fire", "Epic", 165, "Meteor Strike", "meteor", [9,13,21], "Drops a meteor that shatters {n} gems"],
  ["abyssal_leviathan", "water_thalassyn", "Thalassyn", "Tidal Dragon", "water", "Epic", 155, "Tidal Surge", "tidal", [6,10,14], "Washes away {n} gems and grants bonus moves"],
  ["solaris_drake", "aether_aurel", "Aurelion", "Solaris Dragon", "aether", "Legendary", 190, "Solar Cross", "solar", [9,11,13], "Fires a radiant cross through {n} gems and forges a Star Burst"],
  ["zephyr_phoenix", "storm_seraphis", "Seraphis", "Tempest Dragon", "storm", "Legendary", 185, "Cyclone", "cyclone", [8,12,16], "Spins a cyclone through {n} gems"]
];

export const DRAGON_ID_MIGRATION = Object.fromEntries(roster.map(d => [d[0], d[1]]));
export const STARTER_DRAGONS = ["fire_pyrax", "nature_verdanth", "water_glacira"];
export const ABILITY_DAMAGE = [1, 1.3, 1.65];

export const DRAGONS_CATALOG = roster.map(([old, id, name, title, element, rarity, basePower, ability, effect, values, description]) => {
  const xp = { Common: [0,120,320], Rare: [0,140,360], Epic: [0,160,400], Legendary: [0,180,450] }[rarity];
  const mult = { Common: [1,1.4,1.9], Rare: [1,1.4,1.95], Epic: [1,1.45,2], Legendary: [1,1.5,2.1] }[rarity];
  return {
    id, name, title, element, rarity, basePower, ability,
    exclusive: id === "fire_kaeldrak",
    skill: { name: ability, effect, values, description },
    stages: ["Hatchling", "Drake", "Elder Dragon"].map((label, i) => ({
      stage: i + 1, name: name + " " + label, label, icon: "🐉", xpReq: xp[i], powerMult: mult[i]
    }))
  };
});

export function describeAbility(def, stage = 1) {
  const s = Math.max(1, Math.min(3, stage));
  return def.skill.description.replace("{n}", String(def.skill.values[s - 1])).replace("row(s)", s === 1 ? "row" : "rows").replace("column(s)", s === 1 ? "column" : "columns") + ". Ability damage " + ABILITY_DAMAGE[s - 1] + "×.";
}

export const DRAGON_LOOKS = [
  { id: "look_natural", name: "Natural Scales", price: 0, desc: "Each dragon's own elemental colors", color: null },
  { id: "look_obsidian", name: "Obsidian Scales", price: 150, desc: "Black forged scales with molten trim", color: "#4b435c", accent: "#ff8a3d" },
  { id: "look_rose", name: "Rose Quartz Scales", price: 150, desc: "Crystalline pink scales", color: "#f472b6", accent: "#ffe4f1" },
  { id: "look_prism", name: "Prismatic Scales", price: 220, desc: "Iridescent pearl-white and cyan scales", color: "#d8f3ff", accent: "#a78bfa" },
  { id: "look_eternal_vip", name: "Eternal Sovereign Dragon", price: 0, vipOnly: true, desc: "VIP exclusive: royal golden scales and a crown", color: "#fbbf24", accent: "#a855f7", crown: true }
];

export const REALMS = [
  { name: "Emberreach Caverns", color: "#ff6a2a", bg: "#35140f" },
  { name: "Verdant Hollow", color: "#65d96b", bg: "#10301f" },
  { name: "Stormglass Peaks", color: "#c084fc", bg: "#21163f" }
];

const enemyNames = {
  fire: ["Ember Fox", "Flame Fox"],
  nature: ["Leafy Bramble", "Thorn Beast"],
  earth: ["Granite Golem", "Crag Beetle"],
  storm: ["Thunder Bird", "Zap Cloud"],
  water: ["Rime Crab", "Sea Serpent"],
  aether: ["Crystal Bat", "Sky Golem"]
};
const bosses = [
  ["King Bram, the Ember King","fire"], ["Thornmother Veyra","nature"], ["Rkorr, Mountainbreaker","earth"],
  ["Tempest Wyvern","storm"], ["Glacial Hydra","water"], ["King Barnaby, Crystal Bear","aether"],
  ["Lava Tortoise","fire"], ["Old Oak Giant","nature"], ["Titan of the Deep Forge","earth"],
  ["Storm Emperor","storm"], ["Ocean Octopus","water"], ["Captain Rowan, Sky Knight","aether"]
];

export const REALM_LEVELS = Array.from({ length: 12 }, (_, i) => {
  const order = ["nature","earth","fire","storm","water","nature","fire","earth","storm","aether","water","aether"];
  const scale = 1 + i * 0.25;
  const es = [order[i], ELEMENT_LIST[(ELEMENT_LIST.indexOf(order[i]) + 1) % 5]].map((element, j) => ({
    name: enemyNames[element][j], element, hp: Math.round((j === 0 ? 240 : 320) * scale),
    attack: Math.round((28 + i * 4) * (j === 0 ? 1 : 1.15)), interval: j === 0 ? 3 : 2, boss: false
  }));
  const [name, element] = bosses[i];
  es.push({ name, element, hp: Math.round(650 * scale), attack: Math.round(48 + i * 6), interval: 3, boss: true });
  return {
    id: i + 1, realm: Math.floor(i / 4), name: (Math.floor(i / 4) + 1) + "-" + (i % 4 + 1),
    title: i % 4 === 3 ? name : ["Outer Gate", "Forgotten Bridge", "Dragon Path"][i % 4],
    moves: 22, enemies: es, crystals: 25 + i * 5
  };
});
