// Persistent Player State, Lives Regen, Spirits, Artifacts, Pass, Shop & Club Boss
import {
  SPIRITS_CATALOG,
  ARTIFACTS_CATALOG,
  COSMETICS_CATALOG,
  BATTLE_PASS_TIERS,
  COLLECTION_MILESTONES,
  SHOP_PACKS,
  EXPEDITIONS
} from "./data.js";
import { getETParts } from "./events.js";

const STORAGE_KEY = "aether_forge_state_v1";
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
    shards: { fire: 6, water: 6, earth: 6, air: 6, aether: 4 },
    boosters: { doubleCharge: 2, rowCleave: 2, aetherShuffle: 1 },
    spirits: {
      ember_fox: {
        id: "ember_fox",
        xp: 25,
        stage: 1,
        mood: 82, // 0..100: >=75 Radiant, >=45 Focused, >=20 Restless, <20 Dormant
        lastFedAt: Date.now()
      }
    },
    activeSpiritId: "ember_fox",
    artifacts: {}, // id -> { level: 1 }
    equippedArtifactId: null,
    expeditions: {}, // spiritId -> { expId, endsAt }
    collectionClaimed: [], // milestone counts
    cosmetics: {
      owned: {
        skins: ["skin_obsidian_core"],
        auras: ["aura_none"],
        frames: ["frame_iron"],
        trails: ["trail_sparks"]
      },
      equipped: {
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
        { author: "ValkyrieForge", text: "Welcome to Obsidian Guild! Hit the Titan in Realm Trials!", time: "2h ago" },
        { author: "RuneWeaver", text: "Fire+Air Solar Flare combo melts the boss HP!", time: "45m ago" }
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
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const def = defaultState();
      // Shallow + nested merge so upgrades never break
      return {
        ...def,
        ...parsed,
        shards: { ...def.shards, ...(parsed.shards || {}) },
        boosters: { ...def.boosters, ...(parsed.boosters || {}) },
        cosmetics: {
          owned: { ...def.cosmetics.owned, ...(parsed.cosmetics?.owned || {}) },
          equipped: { ...def.cosmetics.equipped, ...(parsed.cosmetics?.equipped || {}) }
        },
        pass: { ...def.pass, ...(parsed.pass || {}) },
        shop: { ...def.shop, ...(parsed.shop || {}) },
        stats: { ...def.stats, ...(parsed.stats || {}) },
        club: { ...def.club, ...(parsed.club || {}) }
      };
    } catch {
      return defaultState();
    }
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

  // Spirit helpers
  getSpiritDef(id) {
    return SPIRITS_CATALOG.find((s) => s.id === id);
  }

  getActiveSpirit() {
    const owned = this.data.spirits[this.data.activeSpiritId] || Object.values(this.data.spirits)[0];
    const def = this.getSpiritDef(owned.id);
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
    const count = Object.keys(this.data.spirits).length;
    let bonus = 0;
    for (const m of COLLECTION_MILESTONES) {
      if (count >= m.count) bonus = m.powerBonus;
    }
    return bonus;
  }

  getSpiritPower(id) {
    const owned = this.data.spirits[id];
    if (!owned) return 0;
    const def = this.getSpiritDef(id);
    const stageDef = def.stages[owned.stage - 1];
    const moodMult = this.getMoodInfo(owned.mood).mult;
    const colBonus = 1 + this.getCollectionPowerBonus();
    return Math.round(def.basePower * stageDef.powerMult * moodMult * colBonus);
  }

  chargeActiveSpirit(xpGain, matchedFavElement = false) {
    const s = this.data.spirits[this.data.activeSpiritId];
    if (!s) return { evolved: false };
    const def = this.getSpiritDef(s.id);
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
    return { evolved, newStage: s.stage, spiritName: def.stages[s.stage - 1].name };
  }

  feedSpirit(id) {
    const s = this.data.spirits[id];
    if (!s || this.data.essence < 25) return false;
    this.data.essence -= 25;
    s.mood = Math.min(100, s.mood + 25);
    s.xp += 18;
    const def = this.getSpiritDef(id);
    while (s.stage < def.stages.length && s.xp >= def.stages[s.stage].xpReq) {
      s.stage += 1;
    }
    this.save();
    return true;
  }

  speedEvolveSpirit(id, cost = 60) {
    const s = this.data.spirits[id];
    if (!s || this.data.crystals < cost) return false;
    const def = this.getSpiritDef(id);
    if (s.stage >= def.stages.length) return false;
    this.data.crystals -= cost;
    s.xp = Math.max(s.xp, def.stages[s.stage].xpReq);
    s.stage += 1;
    this.save();
    return true;
  }

  // Spirit Summon (Gacha / Collection)
  summonSpirit(useTicket = true, guaranteedRare = false) {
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
    const pool = SPIRITS_CATALOG.filter((s) => s.rarity === targetRarity);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    const isNew = !this.data.spirits[chosen.id];
    if (isNew) {
      this.data.spirits[chosen.id] = {
        id: chosen.id,
        xp: 0,
        stage: 1,
        mood: 80,
        lastFedAt: Date.now()
      };
    } else {
      // Duplicate converts to massive Spirit XP + Essence
      this.data.spirits[chosen.id].xp += 65;
      this.data.essence += 50;
      const s = this.data.spirits[chosen.id];
      while (s.stage < chosen.stages.length && s.xp >= chosen.stages[s.stage].xpReq) {
        s.stage += 1;
      }
    }
    this.addPassXp(25);
    this.save();
    return { spirit: chosen, isNew };
  }

  claimCollectionMilestone(count) {
    const m = COLLECTION_MILESTONES.find((x) => x.count === count);
    if (!m) return false;
    if (Object.keys(this.data.spirits).length < count) return false;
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
  startExpedition(spiritId, expId) {
    if (spiritId === this.data.activeSpiritId) return { ok: false, reason: "Unequip spirit first or pick an idle spirit." };
    if (!this.data.spirits[spiritId]) return { ok: false, reason: "Spirit not owned." };
    if (this.data.expeditions[spiritId]) return { ok: false, reason: "Already on expedition." };
    const exp = EXPEDITIONS.find((e) => e.id === expId);
    if (!exp) return { ok: false, reason: "Invalid expedition." };
    this.data.expeditions[spiritId] = {
      expId,
      endsAt: Date.now() + exp.durationSec * 1000
    };
    this.save();
    return { ok: true };
  }

  claimExpedition(spiritId, instantWithAdOrCrystals = false) {
    const active = this.data.expeditions[spiritId];
    if (!active) return null;
    if (!instantWithAdOrCrystals && Date.now() < active.endsAt) return null;
    const exp = EXPEDITIONS.find((e) => e.id === active.expId);
    const def = this.getSpiritDef(spiritId);
    this.data.essence += exp.essence;
    this.data.shards[def.element] = (this.data.shards[def.element] || 0) + exp.shards;
    if (exp.crystals) this.data.crystals += exp.crystals;
    const s = this.data.spirits[spiritId];
    if (s) {
      s.xp += exp.spiritXp;
      while (s.stage < def.stages.length && s.xp >= def.stages[s.stage].xpReq) s.stage += 1;
    }
    delete this.data.expeditions[spiritId];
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
    } else if (rew.type === "spirit") {
      if (!this.data.spirits[rew.id]) {
        this.data.spirits[rew.id] = { id: rew.id, xp: 0, stage: 1, mood: 90, lastFedAt: Date.now() };
      } else {
        this.data.spirits[rew.id].xp += 100;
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
    const eqKey = category === "skins" ? "skin" : category === "auras" ? "aura" : category === "frames" ? "frame" : "trail";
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
      if (!this.data.spirits[p.spiritId]) {
        this.data.spirits[p.spiritId] = { id: p.spiritId, xp: 40, stage: 1, mood: 95, lastFedAt: Date.now() };
      }
      this.save();
      return { ok: true, msg: "Founder's Pack unlocked! +500 Crystals, Kael spirit & First Purchase 2x Bonus armed!" };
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
      this.save();
      return { ok: true, msg: "Eternal Forge VIP activated! No ads, 2x life regen, VIP skin & +30 daily crystals." };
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
        text: `${this.data.playerName} shattered the Obsidian Titan! +60 Crystals to all!`,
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
    const { owned, def, stageDef } = this.getActiveSpirit();
    return {
      name: this.data.playerName,
      spiritName: def.name,
      spiritIcon: stageDef.icon,
      spiritElement: def.element,
      spiritStage: owned.stage,
      power: this.getSpiritPower(owned.id),
      frame: this.data.cosmetics.equipped.frame,
      aura: this.data.cosmetics.equipped.aura,
      skin: this.data.cosmetics.equipped.skin,
      vip: this.data.shop.vipActive
    };
  }
}
