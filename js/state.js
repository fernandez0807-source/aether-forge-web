// Persistent Player State, Lives Regen, Dragons, Artifacts, Pass, Shop & Club Boss
import {
  DRAGONS_CATALOG,
  ARTIFACTS_CATALOG,
  COSMETICS_CATALOG,
  BATTLE_PASS_TIERS,
  COLLECTION_MILESTONES,
  SHOP_PACKS,
  EXPEDITIONS
} from "./data.js";
import { getETParts } from "./events.js";
import { DRAGON_ID_MIGRATION, STARTER_DRAGONS } from "./dragons.js";

const STORAGE_KEY = "aether_forge_state_v2";
const LEGACY_STORAGE_KEY = "aether_forge_state_v1";
export const MAX_LIVES = 5;

function defaultState() {
  const todayKey = getETParts().dateKey;
  return {
    playerName: "Forgekeeper",
    tutorialDone: false,
    muted: false,
    lives: MAX_LIVES,
    lastLifeTick: Date.now(),
    lastDailyRefillDate: "",
    streakDays: 1,
    lastLoginDate: todayKey,
    crystals: 120,
    essence: 80,
    summonTickets: 2,
    shards: { fire: 6, nature: 6, water: 6, earth: 6, storm: 6, aether: 4 },
    boosters: { doubleCharge: 2, rowCleave: 2, aetherShuffle: 1, dragonElixir: 2 },
    version: 2,
    dragons: Object.fromEntries(STARTER_DRAGONS.map((id, i) => [id, {
      id, xp: i === 0 ? 25 : 0, stage: 1, mood: 82, charge: i === 2 ? 100 : 40, lastFedAt: Date.now()
    }])),
    activeDragonId: "fire_pyrax",
    team: [...STARTER_DRAGONS],
    campaign: { unlocked: 1, stars: {} },
    artifacts: {}, // id -> { level: 1 }
    equippedArtifactId: null,
    expeditions: {}, // dragonId -> { expId, endsAt }
    collectionClaimed: [], // milestone counts
    cosmetics: {
      owned: {
        looks: ["look_natural"],
        skins: ["skin_obsidian_core"],
        auras: ["aura_none"],
        frames: ["frame_iron"],
        trails: ["trail_sparks"]
      },
      equipped: {
        look: "look_natural",
        skin: "skin_obsidian_core",
        aura: "aura_none",
        frame: "frame_iron",
        trail: "trail_sparks"
      }
    },
    pass: {
      xp: 45,
      premium: false,
      claimedFree: [],
      claimedPremium: []
    },
    shop: {
      foundersBought: false,
      firstPurchaseBonusUsed: false,
      firstPurchaseReady: false,
      flashBoughtWeek: -1,
      vipActive: false,
      lastVipClaimDate: ""
    },
    stats: {
      matchesTotal: 0,
      synergiesTriggered: 0,
      trialsWon: 0,
      trialsLost: 0,
      bestTrialScore: 0,
      weeklySurgeScore: 0,
      weeklySurgeClaimedWeek: -1,
      mpGamesPlayed: 0,
      mpWins: 0
    },
    club: {
      name: "Obsidian Guild",
      points: 420,
      bossMaxHp: 12000,
      bossHp: 8450,
      bossMilestonesClaimed: [],
      chat: [
        { author: "MeadowForge", text: "Welcome to Obsidian Guild! Hit the Titan in Realm Trials!", time: "2h ago" },
        { author: "GemKeeper", text: "My Pyrax and Verdanth took down the boss together!", time: "45m ago" }
      ]
    }
  };
}

export class GameState {
  constructor() {
    this.data = this.load();
    this.listeners = new Set();
    this.tick();
  }

  load() {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      let legacy = false;
      if (!raw) {
        raw = localStorage.getItem(LEGACY_STORAGE_KEY);
        legacy = Boolean(raw);
      }
      if (!raw) return defaultState();

      const convert = (value) => {
        if (Array.isArray(value)) return value.map(convert);
        if (typeof value === "string") return DRAGON_ID_MIGRATION[value] || value;
        if (value && typeof value === "object") {
          const result = {};
          for (const [key, val] of Object.entries(value)) {
            let k = key.replace(/Spirit/g, "Dragon").replace(/spirit/g, "dragon");
            k = DRAGON_ID_MIGRATION[k] || k;
            result[k] = convert(val);
          }
          return result;
        }
        return value;
      };
      const source = JSON.parse(raw);
      if (!source || typeof source !== "object" || Array.isArray(source)) throw new Error("Invalid save");
      const parsed = legacy ? convert(source) : source;
      const def = defaultState();
      if (legacy && parsed.shards && parsed.shards.air !== undefined) {
        parsed.shards.storm = (parsed.shards.storm || 0) + (Number(parsed.shards.air) || 0);
        delete parsed.shards.air;
      }

      const dragons = {};
      for (const [key, value] of Object.entries(parsed.dragons || {})) {
        const id = DRAGON_ID_MIGRATION[key] || key;
        const defn = DRAGONS_CATALOG.find(d => d.id === id);
        if (!defn || !value || typeof value !== "object") continue;
        const xp = Math.max(0, Number(value.xp) || 0);
        let stage = Math.max(1, Math.min(3, Math.floor(Number(value.stage) || 1)));
        for (let i = 0; i < 3; i++) if (xp >= defn.stages[i].xpReq) stage = Math.max(stage, i + 1);
        dragons[id] = {
          ...value, id, xp, stage,
          mood: Math.max(0, Math.min(100, Number.isFinite(Number(value.mood)) ? Number(value.mood) : 80)),
          charge: Math.max(0, Math.min(100, Number.isFinite(Number(value.charge)) && value.charge !== undefined ? Number(value.charge) : 50)),
          lastFedAt: value.lastFedAt || Date.now()
        };
      }
      if (legacy || Object.keys(dragons).length === 0) {
        for (const id of STARTER_DRAGONS) {
          if (!dragons[id]) dragons[id] = { ...def.dragons[id] };
        }
      }
      const active = dragons[parsed.activeDragonId] ? parsed.activeDragonId : Object.keys(dragons)[0];
      let team = [active];
      const requested = Array.isArray(parsed.team) && !legacy ? parsed.team : [...STARTER_DRAGONS, ...Object.keys(dragons)];
      for (const id of requested) {
        if (team.length >= 3) break;
        if (dragons[id] && !team.includes(id) && !(parsed.expeditions || {})[id]) team.push(id);
      }
      const expeditions = {};
      for (const [id, exp] of Object.entries(parsed.expeditions || {})) {
        if (dragons[id] && exp && EXPEDITIONS.some(e => e.id === exp.expId)) expeditions[id] = exp;
      }
      const cosmetics = {
        owned: { ...def.cosmetics.owned, ...(parsed.cosmetics?.owned || {}) },
        equipped: { ...def.cosmetics.equipped, ...(parsed.cosmetics?.equipped || {}) }
      };
      for (const [cat, items] of Object.entries(COSMETICS_CATALOG)) {
        const owned = Array.isArray(cosmetics.owned[cat]) ? cosmetics.owned[cat] : [...def.cosmetics.owned[cat]];
        cosmetics.owned[cat] = [...new Set([...def.cosmetics.owned[cat], ...owned.filter(id => items.some(i => i.id === id))])];
      }
      if (parsed.shop?.vipActive && !cosmetics.owned.looks.includes("look_eternal_vip")) {
        cosmetics.owned.looks.push("look_eternal_vip");
        if (legacy) cosmetics.equipped.look = "look_eternal_vip";
      }
      const result = {
        ...def,
        ...parsed,
        version: 2,
        dragons,
        activeDragonId: active,
        team,
        expeditions,
        campaign: {
          unlocked: Math.max(1, Math.min(12, Number(parsed.campaign?.unlocked) || 1)),
          stars: parsed.campaign?.stars || {}
        },
        shards: { ...def.shards, ...(parsed.shards || {}) },
        boosters: { ...def.boosters, ...(parsed.boosters || {}) },
        cosmetics,
        pass: { ...def.pass, ...(parsed.pass || {}) },
        shop: { ...def.shop, ...(parsed.shop || {}) },
        stats: { ...def.stats, ...(parsed.stats || {}) },
        club: { ...def.club, ...(parsed.club || {}) }
      };
      if (Array.isArray(result.club?.chat)) {
        result.club.chat = result.club.chat.map(c => {
          if (!c || typeof c !== "object") return c;
          const author = c.author === "RuneWeaver" ? "GemKeeper" : c.author === "ValkyrieForge" ? "MeadowForge" : c.author;
          const text = typeof c.text === "string" ? c.text.replace(/Obsidian Titan/g, "Obsidian Moose") : c.text;
          return { ...c, author, text };
        });
      }
      if (legacy) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
      return result;
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {}
      return defaultState();
    }
  }

  getTeam() {
    return this.data.team.map(id => {
      const owned = this.data.dragons[id];
      return owned ? { owned, def: this.getDragonDef(id) } : null;
    }).filter(Boolean);
  }

  setLeader(id) {
    if (!this.data.dragons[id] || this.data.expeditions[id]) return false;
    const previous = this.data.activeDragonId;
    let team = [...this.data.team];
    if (team.includes(id)) {
      team = [id, ...team.filter(x => x !== id)];
    } else {
      team = [id, ...team.filter(x => x !== previous)].slice(0, 3);
    }
    this.data.activeDragonId = id;
    this.data.team = team;
    this.save();
    return true;
  }

  toggleTeam(id) {
    if (!this.data.dragons[id] || this.data.expeditions[id]) return { ok: false, reason: "This dragon is unavailable." };
    if (this.data.team.includes(id)) {
      if (this.data.team.length <= 1) return { ok: false, reason: "Your team needs at least one dragon." };
      this.data.team = this.data.team.filter(x => x !== id);
      this.data.activeDragonId = this.data.team[0];
    } else {
      if (this.data.team.length >= 3) return { ok: false, reason: "Your team already has 3 dragons. Remove one first." };
      this.data.team.push(id);
    }
    this.save();
    return { ok: true };
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {}
    this.emit();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this.data);
  }

  getLifeRegenMs() {
    // 30 minutes standard, 15 minutes with Eternal Forge VIP
    return (this.data.shop.vipActive ? 15 : 30) * 60 * 1000;
  }

  tick(now = Date.now()) {
    let changed = false;

    // 1. Life regeneration
    const regenMs = this.getLifeRegenMs();
    if (this.data.lives < MAX_LIVES) {
      const elapsed = now - this.data.lastLifeTick;
      if (elapsed >= regenMs) {
        const gained = Math.floor(elapsed / regenMs);
        this.data.lives = Math.min(MAX_LIVES, this.data.lives + gained);
        this.data.lastLifeTick = this.data.lives >= MAX_LIVES ? now : this.data.lastLifeTick + gained * regenMs;
        changed = true;
      }
    } else {
      this.data.lastLifeTick = now;
    }

    // 2. Daily login streak
    const todayKey = getETParts(new Date(now)).dateKey;
    if (this.data.lastLoginDate !== todayKey) {
      // Check if yesterday
      const prev = new Date(this.data.lastLoginDate + "T12:00:00Z");
      const curr = new Date(todayKey + "T12:00:00Z");
      const diffDays = Math.round((curr - prev) / 86400000);
      if (diffDays === 1) {
        this.data.streakDays += 1;
      } else if (diffDays > 1) {
        this.data.streakDays = 1;
      }
      this.data.lastLoginDate = todayKey;
      changed = true;
    }

    if (changed) this.save();
  }

  getNextLifeCountdownMs(now = Date.now()) {
    if (this.data.lives >= MAX_LIVES) return 0;
    const regenMs = this.getLifeRegenMs();
    return Math.max(0, regenMs - (now - this.data.lastLifeTick));
  }

  canClaimDailyLifeRefill() {
    return this.data.lastDailyRefillDate !== getETParts().dateKey;
  }

  claimDailyLifeRefill() {
    const today = getETParts().dateKey;
    if (this.data.lastDailyRefillDate === today) return false;
    this.data.lastDailyRefillDate = today;
    this.data.lives = MAX_LIVES;
    this.data.lastLifeTick = Date.now();
    // Streak bonus essence
    const bonusEssence = 20 + Math.min(this.data.streakDays, 7) * 10;
    this.data.essence += bonusEssence;
    this.save();
    return { bonusEssence, streakDays: this.data.streakDays };
  }

  canClaimVipDaily() {
    return this.data.shop.vipActive && this.data.shop.lastVipClaimDate !== getETParts().dateKey;
  }

  claimVipDaily() {
    if (!this.canClaimVipDaily()) return false;
    this.data.shop.lastVipClaimDate = getETParts().dateKey;
    this.data.crystals += 30;
    this.save();
    return true;
  }

  spendLife() {
    this.tick();
    if (this.data.lives <= 0) return false;
    if (this.data.lives === MAX_LIVES) {
      this.data.lastLifeTick = Date.now();
    }
    this.data.lives -= 1;
    this.save();
    return true;
  }

  addLives(count = 1) {
    this.data.lives = Math.min(MAX_LIVES, this.data.lives + count);
    if (this.data.lives >= MAX_LIVES) this.data.lastLifeTick = Date.now();
    this.save();
  }

  refillLivesWithCrystals(cost = 40) {
    if (this.data.crystals < cost) return false;
    this.data.crystals -= cost;
    this.data.lives = MAX_LIVES;
    this.data.lastLifeTick = Date.now();
    this.save();
    return true;
  }

  // Dragon helpers
  getDragonDef(id) {
    return DRAGONS_CATALOG.find((s) => s.id === id);
  }

  getActiveDragon() {
    const owned = this.data.dragons[this.data.activeDragonId] || Object.values(this.data.dragons)[0];
    const def = this.getDragonDef(owned.id);
    const stageDef = def.stages[owned.stage - 1];
    return { owned, def, stageDef, moodInfo: this.getMoodInfo(owned.mood) };
  }

  getMoodInfo(mood) {
    if (mood >= 75) return { label: "Radiant", mult: 1.25, color: "#fbbf24", icon: "✨" };
    if (mood >= 45) return { label: "Focused", mult: 1.0,  color: "#38bdf8", icon: "💠" };
    if (mood >= 20) return { label: "Restless",mult: 0.9,  color: "#fb923c", icon: "⚡" };
    return { label: "Dormant", mult: 0.8, color: "#94a3b8", icon: "💤" };
  }

  getCollectionPowerBonus() {
    const count = Object.keys(this.data.dragons).length;
    let bonus = 0;
    for (const m of COLLECTION_MILESTONES) {
      if (count >= m.count) bonus = m.powerBonus;
    }
    return bonus;
  }

  getDragonPower(id) {
    const owned = this.data.dragons[id];
    if (!owned) return 0;
    const def = this.getDragonDef(id);
    const stageDef = def.stages[owned.stage - 1];
    const moodMult = this.getMoodInfo(owned.mood).mult;
    const colBonus = 1 + this.getCollectionPowerBonus();
    return Math.round(def.basePower * stageDef.powerMult * moodMult * colBonus);
  }

  chargeActiveDragon(xpGain, matchedFavElement = false) {
    const s = this.data.dragons[this.data.activeDragonId];
    if (!s) return { evolved: false };
    const def = this.getDragonDef(s.id);
    s.xp += Math.round(xpGain);
    if (matchedFavElement) {
      s.mood = Math.min(100, s.mood + 2);
    }
    let evolved = false;
    while (s.stage < def.stages.length && s.xp >= def.stages[s.stage].xpReq) {
      s.stage += 1;
      evolved = true;
    }
    this.save();
    return { evolved, newStage: s.stage, dragonName: def.stages[s.stage - 1].name };
  }

  feedDragon(id) {
    const s = this.data.dragons[id];
    if (!s || this.data.essence < 25) return false;
    this.data.essence -= 25;
    s.mood = Math.min(100, s.mood + 25);
    s.xp += 18;
    const def = this.getDragonDef(id);
    while (s.stage < def.stages.length && s.xp >= def.stages[s.stage].xpReq) {
      s.stage += 1;
    }
    this.save();
    return true;
  }

  speedEvolveDragon(id, cost = 60) {
    const s = this.data.dragons[id];
    if (!s || this.data.crystals < cost) return false;
    const def = this.getDragonDef(id);
    if (s.stage >= def.stages.length) return false;
    this.data.crystals -= cost;
    s.xp = Math.max(s.xp, def.stages[s.stage].xpReq);
    s.stage += 1;
    this.save();
    return true;
  }

  // Dragon Summon (Gacha / Collection)
  summonDragon(useTicket = true, guaranteedRare = false) {
    if (useTicket) {
      if (this.data.summonTickets <= 0) return null;
      this.data.summonTickets -= 1;
    } else {
      if (this.data.crystals < 80) return null;
      this.data.crystals -= 80;
    }

    const roll = Math.random();
    let targetRarity = "Common";
    if (guaranteedRare) {
      targetRarity = roll < 0.35 ? "Legendary" : "Epic";
    } else {
      if (roll < 0.08) targetRarity = "Legendary";
      else if (roll < 0.28) targetRarity = "Epic";
      else if (roll < 0.62) targetRarity = "Rare";
    }
    const pool = DRAGONS_CATALOG.filter((s) => s.rarity === targetRarity && !s.exclusive);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    const isNew = !this.data.dragons[chosen.id];
    if (isNew) {
      this.data.dragons[chosen.id] = {
        id: chosen.id,
        xp: 0,
        stage: 1,
        mood: 80,
        lastFedAt: Date.now()
      };
    } else {
      // Duplicate converts to massive Dragon XP + Forge Dust
      this.data.dragons[chosen.id].xp += 65;
      this.data.essence += 50;
      const s = this.data.dragons[chosen.id];
      while (s.stage < chosen.stages.length && s.xp >= chosen.stages[s.stage].xpReq) {
        s.stage += 1;
      }
    }
    this.addPassXp(25);
    this.save();
    return { dragon: chosen, isNew };
  }

  claimCollectionMilestone(count) {
    const m = COLLECTION_MILESTONES.find((x) => x.count === count);
    if (!m) return false;
    if (Object.keys(this.data.dragons).length < count) return false;
    if (this.data.collectionClaimed.includes(count)) return false;
    this.data.collectionClaimed.push(count);
    this.data.crystals += m.rewardCrystals;
    this.save();
    return true;
  }

  // Artifacts
  craftOrUpgradeArtifact(artId) {
    const def = ARTIFACTS_CATALOG.find((a) => a.id === artId);
    if (!def) return false;
    const current = this.data.artifacts[artId];
    const mult = current ? current.level + 1 : 1;
    const needShards = def.costShards * mult;
    const needEssence = def.costEssence * mult;
    if ((this.data.shards[def.element] || 0) < needShards || this.data.essence < needEssence) {
      return false;
    }
    this.data.shards[def.element] -= needShards;
    this.data.essence -= needEssence;
    this.data.artifacts[artId] = { level: current ? current.level + 1 : 1 };
    if (!this.data.equippedArtifactId) this.data.equippedArtifactId = artId;
    this.addPassXp(35);
    this.save();
    return true;
  }

  // Offline Expeditions (Original Mechanic #4)
  startExpedition(dragonId, expId) {
    if (dragonId === this.data.activeDragonId) return { ok: false, reason: "Unequip dragon first or pick an idle dragon." };
    if (!this.data.dragons[dragonId]) return { ok: false, reason: "Dragon not owned." };
    if (this.data.team.includes(dragonId)) return { ok: false, reason: "Remove this dragon from your battle team first." };
    if (this.data.expeditions[dragonId]) return { ok: false, reason: "Already on expedition." };
    const exp = EXPEDITIONS.find((e) => e.id === expId);
    if (!exp) return { ok: false, reason: "Invalid expedition." };
    this.data.expeditions[dragonId] = {
      expId,
      endsAt: Date.now() + exp.durationSec * 1000
    };
    this.save();
    return { ok: true };
  }

  claimExpedition(dragonId, instantWithAdOrCrystals = false) {
    const active = this.data.expeditions[dragonId];
    if (!active) return null;
    if (!instantWithAdOrCrystals && Date.now() < active.endsAt) return null;
    const exp = EXPEDITIONS.find((e) => e.id === active.expId);
    const def = this.getDragonDef(dragonId);
    this.data.essence += exp.essence;
    this.data.shards[def.element] = (this.data.shards[def.element] || 0) + exp.shards;
    if (exp.crystals) this.data.crystals += exp.crystals;
    const s = this.data.dragons[dragonId];
    if (s) {
      s.xp += exp.dragonXp;
      while (s.stage < def.stages.length && s.xp >= def.stages[s.stage].xpReq) s.stage += 1;
    }
    delete this.data.expeditions[dragonId];
    this.addPassXp(20);
    this.save();
    return exp;
  }

  // Battle Pass
  addPassXp(amount) {
    this.data.pass.xp += Math.round(amount);
    this.save();
  }

  claimPassReward(tier, track) {
    const def = BATTLE_PASS_TIERS.find((t) => t.tier === tier);
    if (!def || this.data.pass.xp < def.xpRequired) return false;
    if (track === "premium" && !this.data.pass.premium) return false;
    const list = track === "free" ? this.data.pass.claimedFree : this.data.pass.claimedPremium;
    if (list.includes(tier)) return false;
    list.push(tier);
    const rew = track === "free" ? def.free : def.premium;
    this.grantReward(rew);
    this.save();
    return rew;
  }

  grantReward(rew) {
    if (rew.type === "crystals") this.data.crystals += rew.amount;
    else if (rew.type === "essence") this.data.essence += rew.amount;
    else if (rew.type === "ticket") this.data.summonTickets += rew.amount;
    else if (rew.type === "booster") this.data.boosters[rew.key] = (this.data.boosters[rew.key] || 0) + rew.amount;
    else if (rew.type === "cosmetic") {
      if (!this.data.cosmetics.owned[rew.category].includes(rew.id)) {
        this.data.cosmetics.owned[rew.category].push(rew.id);
      }
    } else if (rew.type === "dragon") {
      if (!this.data.dragons[rew.id]) {
        this.data.dragons[rew.id] = { id: rew.id, xp: 0, stage: 1, mood: 90, lastFedAt: Date.now() };
      } else {
        this.data.dragons[rew.id].xp += 100;
      }
    }
  }

  // Cosmetics
  buyOrEquipCosmetic(category, id) {
    const list = COSMETICS_CATALOG[category];
    const item = list.find((x) => x.id === id);
    if (!item) return { ok: false, reason: "Not found" };
    const ownedList = this.data.cosmetics.owned[category];
    if (!ownedList.includes(id)) {
      if (item.vipOnly && !this.data.shop.vipActive) {
        return { ok: false, reason: "Requires Eternal Forge VIP" };
      }
      if (this.data.crystals < item.price) {
        return { ok: false, reason: "Not enough Aether Crystals" };
      }
      this.data.crystals -= item.price;
      ownedList.push(id);
    }
    const eqKey = category === "looks" ? "look" : category === "skins" ? "skin" : category === "auras" ? "aura" : category === "frames" ? "frame" : "trail";
    this.data.cosmetics.equipped[eqKey] = id;
    this.save();
    return { ok: true };
  }

  // Simulated Purchases (Prototype - NO real charges)
  simulatePurchase(packId, liveEvents = null) {
    if (packId === "founders_pack") {
      if (this.data.shop.foundersBought) return { ok: false, msg: "Already claimed" };
      const p = SHOP_PACKS.foundersPack;
      this.data.shop.foundersBought = true;
      if (!this.data.shop.firstPurchaseBonusUsed) this.data.shop.firstPurchaseReady = true;
      this.data.crystals += p.crystals;
      this.data.lives = MAX_LIVES;
      this.data.boosters.doubleCharge += p.boosters.doubleCharge;
      this.data.boosters.rowCleave += p.boosters.rowCleave;
      this.data.boosters.dragonElixir = (this.data.boosters.dragonElixir || 0) + (p.boosters.dragonElixir || 0);
      if (this.data.team.length < 3) this.data.team.push(p.dragonId);
      if (!this.data.dragons[p.dragonId]) {
        this.data.dragons[p.dragonId] = { id: p.dragonId, xp: 40, stage: 1, mood: 95, lastFedAt: Date.now() };
      }
      this.save();
      return { ok: true, msg: "Founder's Pack unlocked! +500 Crystals, Kaeldrak dragon & First Purchase 2x Bonus armed!" };
    }

    if (packId === "season_pass_premium") {
      this.data.pass.premium = true;
      if (!this.data.shop.firstPurchaseBonusUsed) this.data.shop.firstPurchaseReady = true;
      this.save();
      return { ok: true, msg: "Forge Season Premium Pass unlocked!" };
    }

    if (packId === "eternal_vip") {
      this.data.shop.vipActive = true;
      if (!this.data.shop.firstPurchaseBonusUsed) this.data.shop.firstPurchaseReady = true;
      if (!this.data.cosmetics.owned.skins.includes("skin_eternal_flame")) {
        this.data.cosmetics.owned.skins.push("skin_eternal_flame");
      }
      if (!this.data.cosmetics.owned.frames.includes("frame_eternal_vip")) {
        this.data.cosmetics.owned.frames.push("frame_eternal_vip");
      }
      this.data.cosmetics.equipped.skin = "skin_eternal_flame";
      this.data.cosmetics.equipped.frame = "frame_eternal_vip";
      if (!this.data.cosmetics.owned.looks.includes("look_eternal_vip")) this.data.cosmetics.owned.looks.push("look_eternal_vip");
      this.data.cosmetics.equipped.look = "look_eternal_vip";
      this.save();
      return { ok: true, msg: "Eternal Forge VIP activated! No ads, 2x life regen, exclusive VIP dragon look & +30 daily crystals." };
    }

    if (packId === "flash_offer" && liveEvents?.flashOffer?.offer) {
      const o = liveEvents.flashOffer.offer;
      this.data.shop.flashBoughtWeek = liveEvents.weeklySurge.weekNumber;
      if (o.crystals) this.data.crystals += o.crystals;
      if (o.summonTickets) this.data.summonTickets += o.summonTickets;
      if (o.boosters) {
        for (const [k, v] of Object.entries(o.boosters)) {
          this.data.boosters[k] = (this.data.boosters[k] || 0) + v;
        }
      }
      this.save();
      return { ok: true, msg: `Flash Offer claimed: ${o.title}!` };
    }

    const cp = SHOP_PACKS.crystalPacks.find((x) => x.id === packId);
    if (cp) {
      let amount = cp.crystals;
      let doubled = false;
      if (this.data.shop.firstPurchaseReady && !this.data.shop.firstPurchaseBonusUsed) {
        amount *= 2;
        this.data.shop.firstPurchaseBonusUsed = true;
        this.data.shop.firstPurchaseReady = false;
        doubled = true;
      } else if (!this.data.shop.firstPurchaseBonusUsed) {
        this.data.shop.firstPurchaseReady = true;
      }
      this.data.crystals += amount;
      this.save();
      return {
        ok: true,
        msg: doubled
          ? `FIRST PURCHASE 2x BONUS! +${amount} Aether Crystals added!`
          : `+${amount} Aether Crystals added!`
      };
    }

    return { ok: false, msg: "Unknown pack" };
  }

  // Club Boss Damage (Original Mechanic #5)
  dealClubBossDamage(damage, clubPointsGain) {
    this.data.club.bossHp = Math.max(0, this.data.club.bossHp - Math.round(damage));
    this.data.club.points += Math.round(clubPointsGain);
    if (this.data.club.bossHp === 0) {
      // Respawn stronger Titan with bonus crystals
      this.data.crystals += 60;
      this.data.club.bossMaxHp += 4000;
      this.data.club.bossHp = this.data.club.bossMaxHp;
      this.data.club.chat.unshift({
        author: "System",
        text: `${this.data.playerName} shattered the Obsidian Moose! +60 Crystals to all!`,
        time: "Just now"
      });
    }
    this.save();
  }

  postClubChat(text) {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    this.data.club.chat.unshift({
      author: this.data.playerName,
      text: clean,
      time: "Just now"
    });
    if (this.data.club.chat.length > 20) this.data.club.chat.pop();
    this.save();
  }

  getPublicProfile() {
    const { owned, def, stageDef } = this.getActiveDragon();
    const frame = COSMETICS_CATALOG.frames.find(f => f.id === this.data.cosmetics.equipped.frame);
    const aura = COSMETICS_CATALOG.auras.find(a => a.id === this.data.cosmetics.equipped.aura);
    return {
      name: this.data.playerName,
      dragonId: def.id,
      dragonName: def.name,
      look: this.data.cosmetics.equipped.look,
      trail: this.data.cosmetics.equipped.trail,
      frameColor: frame?.border || "#64748b",
      auraColor: aura && aura.id !== "aura_none" ? aura.color : "",
      team: this.getTeam().map(({owned, def}) => ({ id: def.id, stage: owned.stage, power: this.getDragonPower(def.id) })),
      dragonIcon: stageDef.icon,
      dragonElement: def.element,
      dragonStage: owned.stage,
      power: this.getDragonPower(owned.id),
      frame: this.data.cosmetics.equipped.frame,
      aura: this.data.cosmetics.equipped.aura,
      skin: this.data.cosmetics.equipped.skin,
      vip: this.data.shop.vipActive
    };
  }
}
