// Aether Forge Main App Controller
import {
  ELEMENTS,
  SPIRITS_CATALOG,
  ARTIFACTS_CATALOG,
  COSMETICS_CATALOG,
  BATTLE_PASS_TIERS,
  COLLECTION_MILESTONES,
  SHOP_PACKS,
  EXPEDITIONS,
  SIMULATED_RIVALS
} from "./data.js";
import { computeLiveEvents } from "./events.js";
import { GameState, MAX_LIVES } from "./state.js";
import { ForgeBoard } from "./board.js";
import { MultiplayerManager } from "./multiplayer.js";
import { sfx } from "./audio.js";

const state = new GameState();
let liveConfig = null;
let liveEvents = null;
let board = null;

// Active tab & sub-tab state
let currentTab = "forge";
let subTabs = { spirits: "roster", pass: "pass", shop: "shop" };

// Active match state: null (Free Forge) | { kind: "solo" | "mp_online" | "mp_local", ... }
let activeMatch = null;
let mpRoomView = null;

const mp = new MultiplayerManager({
  onUpdate(room) {
    mpRoomView = room;
    renderTrialHud();
    if (currentTab === "trials") renderTrialsTab();
    if (room?.role === "local" && room.status === "handoff") {
      showLocalHandoffModal(room);
    }
  },
  onMatchStart(payload) {
    startMultiplayerBoard(payload);
  },
  onMatchEnd(results) {
    finishMultiplayerMatch(results);
  },
  onStatus(msg) {
    showToast(msg);
  }
});

// ==================== TOAST & MODAL ====================
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function openModal(html, lockClose = false) {
  const bd = document.getElementById("modal-backdrop");
  const body = document.getElementById("modal-body");
  body.innerHTML = html;
  bd.classList.add("open");
  bd.onclick = lockClose
    ? null
    : (e) => {
        if (e.target === bd) closeModal();
      };
}

function closeModal() {
  document.getElementById("modal-backdrop").classList.remove("open");
}

// ==================== MOCK ADS & MOCK PURCHASES ====================
function showMockRewardedAd(rewardLabel, onReward) {
  let secs = 4;
  openModal(
    `<h3>🎬 Rewarded Ad (Simulated)</h3>
    <p class="sub">Prototype mock ad — no real ad network. Reward: <strong>${rewardLabel}</strong></p>
    <div class="card" style="text-align:center;background:#0c1124;">
      <div style="font-size:30px;margin-bottom:6px;">✨⚔️✨</div>
      <div style="font-weight:800;color:#fbbf24;">Aether Forge Sponsor Preview</div>
      <div id="ad-countdown" style="margin-top:8px;font-size:13px;color:#94a3b8;">Reward ready in ${secs}s...</div>
    </div>
    <button class="btn btn-gold btn-block" id="btn-claim-ad" disabled>Wait ${secs}s...</button>`,
    true
  );
  const iv = setInterval(() => {
    secs--;
    const cd = document.getElementById("ad-countdown");
    const btn = document.getElementById("btn-claim-ad");
    if (!cd || !btn) {
      clearInterval(iv);
      return;
    }
    if (secs <= 0) {
      clearInterval(iv);
      cd.textContent = "Reward unlocked!";
      btn.disabled = false;
      btn.textContent = `Claim ${rewardLabel}`;
      btn.onclick = () => {
        closeModal();
        sfx.evolve();
        onReward();
      };
    } else {
      cd.textContent = `Reward ready in ${secs}s...`;
      btn.textContent = `Wait ${secs}s...`;
    }
  }, 1000);
}

function showMockInterstitialIfNonVip(onDone) {
  if (state.data.shop.vipActive) {
    onDone?.();
    return;
  }
  let secs = 3;
  openModal(
    `<h3>📺 Short Break (Simulated Interstitial)</h3>
    <p class="sub">Non-VIP players see an occasional ad after a Trial loss. Eternal Forge VIP removes all interstitials.</p>
    <div class="card" style="text-align:center;background:#0c1124;">
      <div style="font-size:26px;">👑</div>
      <div style="font-weight:700;margin-top:4px;">Upgrade to Eternal Forge VIP for Ad-Free Play</div>
    </div>
    <button class="btn btn-ghost btn-block" id="btn-skip-inter" disabled>Skip in ${secs}s...</button>`,
    true
  );
  const iv = setInterval(() => {
    secs--;
    const btn = document.getElementById("btn-skip-inter");
    if (!btn) {
      clearInterval(iv);
      return;
    }
    if (secs <= 0) {
      clearInterval(iv);
      btn.disabled = false;
      btn.textContent = "Continue";
      btn.onclick = () => {
        closeModal();
        onDone?.();
      };
    } else {
      btn.textContent = `Skip in ${secs}s...`;
    }
  }, 1000);
}

function confirmSimulatedPurchase(packId, title, price, desc) {
  openModal(`
    <span class="badge badge-gold">PROTOTYPE — NO REAL CHARGES</span>
    <h3 style="margin-top:8px;">${title}</h3>
    <p class="sub">${desc}</p>
    <div class="card row">
      <span>Simulated Store Price</span>
      <strong style="color:#fbbf24;font-size:16px;">${price}</strong>
    </div>
    <div class="grid-2">
      <button class="btn btn-ghost" id="btn-cancel-iap">Cancel</button>
      <button class="btn btn-gold" id="btn-confirm-iap">Simulate Buy</button>
    </div>
  `);
  document.getElementById("btn-cancel-iap").onclick = closeModal;
  document.getElementById("btn-confirm-iap").onclick = () => {
    const res = state.simulatePurchase(packId, liveEvents);
    closeModal();
    if (res.ok) {
      sfx.evolve();
      showToast(res.msg);
      renderAll();
    } else {
      showToast(res.msg);
    }
  };
}

// ==================== LIVES MODAL ====================
function openLivesModal() {
  const canDaily = state.canClaimDailyLifeRefill();
  const ms = state.getNextLifeCountdownMs();
  const mm = Math.floor(ms / 60000);
  const ss = Math.floor((ms % 60000) / 1000);
  openModal(`
    <h3>❤️ Forge Lives (${state.data.lives}/${MAX_LIVES})</h3>
    <p class="sub">
      Realm Trials &amp; Multiplayer Raids cost 1 Life. Lives regenerate every
      <strong>${state.data.shop.vipActive ? "15 min (VIP 2x)" : "30 min"}</strong>.
      Free Forge mode costs 0 Lives!
    </p>
    <div class="card">
      <div class="row"><span>Daily Forge Streak</span><strong style="color:#fbbf24;">🔥 Day ${state.data.streakDays}</strong></div>
      <div class="row" style="margin-top:6px;"><span>Next Life Regen</span><strong>${state.data.lives >= MAX_LIVES ? "Full" : `${mm}m ${ss}s`}</strong></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      <button class="btn btn-gold btn-block" id="btn-daily-refill" ${canDaily ? "" : "disabled"}>
        ${canDaily ? "🎁 Claim Daily Free Full Refill + Streak Essence" : "✅ Daily Free Refill Claimed Today"}
      </button>
      <button class="btn btn-block" id="btn-ad-life">🎬 Watch Ad for +1 Free Life</button>
      <button class="btn btn-ghost btn-block" id="btn-gem-life">💎 Full Refill (40 Crystals)</button>
    </div>
  `);
  document.getElementById("btn-daily-refill").onclick = () => {
    const r = state.claimDailyLifeRefill();
    if (r) {
      sfx.evolve();
      showToast(`Full Lives! +${r.bonusEssence} Essence (Day ${r.streakDays} Streak)`);
      closeModal();
      renderAll();
    }
  };
  document.getElementById("btn-ad-life").onclick = () => {
    showMockRewardedAd("+1 Forge Life", () => {
      state.addLives(1);
      showToast("+1 Forge Life granted!");
      renderAll();
    });
  };
  document.getElementById("btn-gem-life").onclick = () => {
    if (state.refillLivesWithCrystals(40)) {
      sfx.forge();
      showToast("Lives refilled to 5/5!");
      closeModal();
      renderAll();
    } else {
      showToast("Need 40 Aether Crystals.");
    }
  };
}

// ==================== FIRST-TIME TUTORIAL ====================
function showTutorial() {
  const steps = [
    {
      title: "🔥 Welcome, Forgekeeper!",
      body: "Swipe or tap two adjacent elemental runes to match 3+. Every match charges your living Spirit, builds Anvil Heat, and collects Shards to craft Artifacts."
    },
    {
      title: "⚡ Elemental Synergies & Mood",
      body: "Match two different elements back-to-back (like Fire + Air = Solar Flare) to trigger explosive Synergies! Keep your Spirit's Mood Radiant for +25% Charge."
    },
    {
      title: "👥 Solo Trials & 2–5P Multiplayer",
      body: "Spend 1 Life to enter Solo Realm Trials or 2–5 Player Online / Pass-and-Play Realm Raids, damage your Club's Obsidian Titan, and climb the Forge Season Pass!"
    }
  ];
  let idx = 0;
  const draw = () => {
    const s = steps[idx];
    openModal(
      `<span class="badge">STEP ${idx + 1} OF ${steps.length}</span>
      <h3 style="margin-top:8px;">${s.title}</h3>
      <p class="sub" style="font-size:13px;color:#e2e8f0;">${s.body}</p>
      <div class="grid-2" style="margin-top:12px;">
        <button class="btn btn-ghost" id="tut-skip">Skip</button>
        <button class="btn btn-gold" id="tut-next">${idx === steps.length - 1 ? "Start Forging!" : "Next →"}</button>
      </div>`,
      true
    );
    document.getElementById("tut-skip").onclick = () => {
      state.data.tutorialDone = true;
      state.save();
      closeModal();
    };
    document.getElementById("tut-next").onclick = () => {
      sfx.click();
      if (idx < steps.length - 1) {
        idx++;
        draw();
      } else {
        state.data.tutorialDone = true;
        state.save();
        closeModal();
      }
    };
  };
  draw();
}

// ==================== SOLO REALM TRIAL ====================
function startSoloTrial() {
  if (!state.spendLife()) {
    showToast("Out of Lives! Claim daily refill or watch an ad.");
    openLivesModal();
    return;
  }
  const rival = SIMULATED_RIVALS[Math.floor(Math.random() * SIMULATED_RIVALS.length)];
  const art = state.data.equippedArtifactId ? ARTIFACTS_CATALOG.find((a) => a.id === state.data.equippedArtifactId) : null;
  const extraMove = (art?.extraMove || 0) + (state.data.activeSpiritId === "terra_colossus" ? 1 : 0);
  const targetScore = Math.max(750, Math.round(rival.score * 0.55));

  activeMatch = {
    kind: "solo",
    rival,
    targetScore,
    movesLeft: 12 + extraMove,
    score: 0,
    revived: false
  };
  board.initBoard();
  if (state.data.activeSpiritId === "cinder_wolf") board.heat = 25;
  switchTab("forge");
  renderAll();
  showToast(`Realm Trial vs ${rival.name}'s ${rival.spirit}! Target: ${targetScore}`);
}

function finishSoloTrial(won) {
  const m = activeMatch;
  if (!won && !m.revived) {
    // Offer Rewarded Ad Revive!
    openModal(
      `<h3>⏳ Out of Moves!</h3>
      <p class="sub">Your Score: <strong>${m.score}</strong> / Target: <strong>${m.targetScore}</strong></p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
        <button class="btn btn-gold btn-block" id="btn-revive-ad">🎬 Watch Ad for +4 Moves Revive</button>
        <button class="btn btn-ghost btn-block" id="btn-end-loss">Accept Result</button>
      </div>`,
      true
    );
    document.getElementById("btn-revive-ad").onclick = () => {
      showMockRewardedAd("+4 Trial Moves", () => {
        activeMatch.movesLeft = 4;
        activeMatch.revived = true;
        renderTrialHud();
      });
    };
    document.getElementById("btn-end-loss").onclick = () => {
      closeModal();
      finalizeSoloOutcome(false);
    };
    return;
  }
  finalizeSoloOutcome(won);
}

function finalizeSoloOutcome(won) {
  const m = activeMatch;
  activeMatch = null;
  const holidayBonus = (liveEvents?.activeOverrides || []).reduce((s, o) => s + (o.bonusTrialCrystals || 0), 0);
  const raidMult = liveEvents?.weekendRaid?.active ? liveEvents.weekendRaid.clubPointMultiplier : 1;

  if (won) {
    sfx.victory();
    state.data.stats.trialsWon += 1;
    state.data.stats.bestTrialScore = Math.max(state.data.stats.bestTrialScore, m.score);
    const crystalGain = 25 + holidayBonus;
    const passXp = 55;
    const bossDmg = Math.round(m.score * 0.4);
    const clubPts = 40 * raidMult;
    state.data.crystals += crystalGain;
    state.data.essence += 45;
    state.addPassXp(passXp);
    state.dealClubBossDamage(bossDmg, clubPts);

    openModal(`
      <h3>🏆 Realm Trial Victory!</h3>
      <p class="sub">You defeated ${m.rival.name}'s ${m.rival.spirit} with <strong>${m.score}</strong> pts!</p>
      <div class="card">
        <div class="row"><span>Aether Crystals</span><strong>+${crystalGain} 💎</strong></div>
        <div class="row"><span>Season Pass XP</span><strong>+${passXp} XP</strong></div>
        <div class="row"><span>Obsidian Titan Boss Dmg</span><strong>-${bossDmg} HP</strong></div>
        <div class="row"><span>Club Points</span><strong>+${clubPts} pts</strong></div>
      </div>
      <div class="grid-2">
        <button class="btn btn-gold" id="btn-double-rew">🎬 2x Crystals</button>
        <button class="btn" id="btn-close-res">Done</button>
      </div>
    `);
    document.getElementById("btn-double-rew").onclick = () => {
      showMockRewardedAd(`+${crystalGain} Bonus Crystals`, () => {
        state.data.crystals += crystalGain;
        state.save();
        showToast(`Doubled! +${crystalGain} extra Crystals!`);
        renderAll();
      });
    };
    document.getElementById("btn-close-res").onclick = () => {
      closeModal();
      renderAll();
    };
  } else {
    sfx.defeat();
    state.data.stats.trialsLost += 1;
    state.addPassXp(15);
    state.dealClubBossDamage(Math.round(m.score * 0.15), 10 * raidMult);
    showMockInterstitialIfNonVip(() => {
      showToast(`Trial ended (${m.score} pts). +15 Season XP & Titan chip damage!`);
      renderAll();
    });
  }
}

// ==================== MULTIPLAYER MATCH FLOW ====================
function startMultiplayerBoard(payload) {
  const isLocal = mp.role === "local";
  activeMatch = {
    kind: isLocal ? "mp_local" : "mp_online",
    mode: payload.mode,
    score: 0,
    movesLeft: payload.movesPerTurn || 999,
    coopTarget: payload.coopTarget || 3000,
    localPlayer: payload.localPlayer || null,
    revived: false
  };
  board.initBoard(payload.seed);
  closeModal();
  switchTab("forge");
  renderAll();
  showToast(
    isLocal
      ? `${payload.localPlayer.name}'s Turn! 10 moves on shared board.`
      : `Multiplayer ${payload.mode === "coop" ? "Co-op Titan Raid" : "Realm Race"} started!`
  );
}

function showLocalHandoffModal(room) {
  const p = room.players[room.turnIndex];
  const prev = room.players.slice(0, room.turnIndex);
  openModal(
    `<h3>📱 Pass &amp; Play Handoff</h3>
    <p class="sub">Hand the phone to <strong>${p.name}</strong> (${p.spiritIcon} ${p.spiritName}) for their 10-move Realm Trial turn!</p>
    ${prev.length ? `<div class="card">${prev.map((x) => `<div class="row"><span>${x.name}</span><strong>${x.score} pts</strong></div>`).join("")}</div>` : ""}
    <button class="btn btn-gold btn-block" id="btn-begin-local">I'm ${p.name} — Start Turn!</button>`,
    true
  );
  document.getElementById("btn-begin-local").onclick = () => {
    sfx.forge();
    mp.beginLocalTurn();
  };
}

function finishMultiplayerMatch(results) {
  activeMatch = null;
  if (!results) return;
  const raidMult = liveEvents?.weekendRaid?.active ? liveEvents.weekendRaid.clubPointMultiplier : 1;
  const won = results.mode === "coop" ? results.coopWin : results.myRank === 1;
  const crystalRew = won ? 35 : 15;
  const clubPts = (won ? 60 : 25) * raidMult;
  const bossDmg = Math.round(results.totalScore * 0.35);

  state.data.stats.mpGamesPlayed += 1;
  if (won) state.data.stats.mpWins += 1;
  state.data.crystals += crystalRew;
  state.addPassXp(won ? 65 : 30);
  state.dealClubBossDamage(bossDmg, clubPts);

  if (won) sfx.victory();
  else sfx.defeat();

  const podiumHtml = results.sorted
    .map((p, i) => {
      const fr = COSMETICS_CATALOG.frames.find((f) => f.id === p.frame) || COSMETICS_CATALOG.frames[0];
      return `<div class="row" style="padding:6px 8px;border-radius:8px;margin-bottom:4px;background:rgba(255,255,255,0.04);border-left:3px solid ${fr.border};">
        <span>#${i + 1} ${fr.badge} ${p.name} ${p.vip ? "👑" : ""} <small style="color:#94a3b8;">(${p.spiritIcon} ${p.spiritName})</small></span>
        <strong>${p.score}</strong>
      </div>`;
    })
    .join("");

  openModal(`
    <h3>${results.mode === "coop" ? (results.coopWin ? "🏆 Co-op Raid Cleared!" : "⚔️ Co-op Raid Ended") : `🏆 Realm Race — Rank #${results.myRank}`}</h3>
    ${results.mode === "coop" ? `<p class="sub">Team Score: <strong>${results.totalScore}</strong> / Target ${results.coopTarget}</p>` : ""}
    <div class="card">${podiumHtml}</div>
    <div class="card">
      <div class="row"><span>Aether Crystals</span><strong>+${crystalRew} 💎</strong></div>
      <div class="row"><span>Club Points &amp; Titan Dmg</span><strong>+${clubPts} pts / -${bossDmg} HP</strong></div>
    </div>
    <button class="btn btn-gold btn-block" id="btn-mp-done">Back to Lobby</button>
  `);
  document.getElementById("btn-mp-done").onclick = () => {
    closeModal();
    mp.disconnect();
    renderAll();
  };
}

// ==================== BOARD CALLBACKS ====================
function onBoardMatch(info) {
  const { def, moodInfo } = state.getActiveSpirit();
  const art = state.data.equippedArtifactId ? ARTIFACTS_CATALOG.find((a) => a.id === state.data.equippedArtifactId) : null;
  const holidayXp = (liveEvents?.activeOverrides || []).reduce((m, o) => m * (o.xpMultiplier || 1), 1);

  const scoreMult = (1 + (art?.scoreMult || 0)) * (1 + state.getCollectionPowerBonus());
  const finalScore = Math.round(info.score * scoreMult);
  const chargeMult = moodInfo.mult * (1 + (art?.chargeMult || 0)) * holidayXp;
  const xpGain = Math.max(2, Math.round(info.charge * 0.25 * chargeMult));

  state.data.stats.matchesTotal += 1;
  if (info.synergy) state.data.stats.synergiesTriggered += 1;
  state.data.essence += Math.max(2, Math.round(info.clearedCount * 1.5));

  for (const [el, cnt] of Object.entries(info.shardGains)) {
    if (cnt >= 3) state.data.shards[el] = (state.data.shards[el] || 0) + 1;
  }

  // Weekly Elemental Surge score tracking
  if (liveEvents?.weeklySurge && info.elements.includes(liveEvents.weeklySurge.element)) {
    state.data.stats.weeklySurgeScore += finalScore;
  }

  const evo = state.chargeActiveSpirit(xpGain, info.elements.includes(def.element));
  if (evo.evolved) {
    sfx.evolve();
    showToast(`🌟 ${def.name} evolved into ${evo.spiritName}!`);
  }

  if (activeMatch) {
    activeMatch.score += finalScore;
    if (info.bonusMove && activeMatch.kind !== "mp_online") {
      activeMatch.movesLeft += info.bonusMove;
    }
    if (activeMatch.kind === "mp_online" || activeMatch.kind === "mp_local") {
      mp.reportMyScore(activeMatch.score, activeMatch.revived);
    }
  }

  renderHud();
  renderActiveSpiritStrip();
  renderTrialHud();
  updateHeatUI(info.heat, info.overdriveTurns);
}

function onBoardTurnEnd(info) {
  updateHeatUI(info.heat, info.overdriveTurns);
  if (!activeMatch) return;

  if (activeMatch.kind === "solo") {
    activeMatch.movesLeft -= 1;
    renderTrialHud();
    if (activeMatch.score >= activeMatch.targetScore) {
      finishSoloTrial(true);
    } else if (activeMatch.movesLeft <= 0) {
      finishSoloTrial(false);
    }
  } else if (activeMatch.kind === "mp_local") {
    activeMatch.movesLeft -= 1;
    renderTrialHud();
    if (activeMatch.movesLeft <= 0) {
      mp.finishLocalTurn(activeMatch.score);
    }
  }
}

function updateHeatUI(heat, overdriveTurns) {
  const lbl = document.getElementById("heat-label");
  const fill = document.getElementById("heat-fill");
  if (overdriveTurns > 0) {
    lbl.textContent = `🔥 OVERDRIVE 2x (${overdriveTurns}t)`;
    fill.style.width = "100%";
  } else {
    lbl.textContent = `🔥 Anvil Heat: ${Math.round(heat)}%`;
    fill.style.width = `${Math.min(100, heat)}%`;
  }
}

// ==================== RENDERERS ====================
function renderHud() {
  state.tick();
  document.getElementById("val-lives").textContent = `${state.data.lives}/${MAX_LIVES}`;
  const ms = state.getNextLifeCountdownMs();
  document.getElementById("val-life-timer").textContent =
    ms > 0 ? `${Math.floor(ms / 60000)}m` : state.canClaimDailyLifeRefill() ? "🎁" : "";
  document.getElementById("val-crystals").textContent = state.data.crystals;
  document.getElementById("val-essence").textContent = state.data.essence;
  document.getElementById("btn-mute").textContent = state.data.muted ? "🔇" : "🔊";

  document.getElementById("cnt-boost-charge").textContent = `x${state.data.boosters.doubleCharge}`;
  document.getElementById("cnt-boost-row").textContent = `x${state.data.boosters.rowCleave}`;
  document.getElementById("cnt-boost-shuffle").textContent = `x${state.data.boosters.aetherShuffle}`;

  // Apply Forge Skin
  const skin = COSMETICS_CATALOG.skins.find((s) => s.id === state.data.cosmetics.equipped.skin) || COSMETICS_CATALOG.skins[0];
  const shell = document.getElementById("board-shell");
  shell.className = `board-shell ${skin.cssClass}`;
}

function renderEventBanner() {
  if (!liveEvents) return;
  const ov = liveEvents.activeOverrides[0];
  const titleEl = document.getElementById("banner-title");
  const subEl = document.getElementById("banner-sub");
  const timerEl = document.getElementById("banner-timer");

  if (ov) {
    titleEl.textContent = `🎉 ${ov.name}`;
    subEl.textContent = `${liveEvents.weeklySurge.name} (+35% ${ELEMENTS[liveEvents.weeklySurge.element].name}) • Season ${liveEvents.season.number}`;
    timerEl.textContent = ov.endsIn;
  } else if (liveEvents.weekendRaid.active) {
    titleEl.textContent = `⚔️ ${liveEvents.weekendRaid.name} (2x Club Pts)`;
    subEl.textContent = `${liveEvents.weeklySurge.name} active • Ends in ${liveEvents.weekendRaid.endsIn}`;
    timerEl.textContent = liveEvents.weekendRaid.endsIn;
  } else {
    titleEl.textContent = `⚡ ${liveEvents.weeklySurge.name} (+35% ${ELEMENTS[liveEvents.weeklySurge.element].symbol})`;
    subEl.textContent = liveEvents.flashOffer.active
      ? `🔥 48h Flash Offer LIVE! (${liveEvents.flashOffer.endsIn} left)`
      : `Season ${liveEvents.season.number} Day ${liveEvents.season.day}/${liveEvents.season.totalDays}`;
    timerEl.textContent = liveEvents.weeklySurge.endsIn;
  }
}

function renderActiveSpiritStrip() {
  const { owned, def, stageDef, moodInfo } = state.getActiveSpirit();
  const nextStage = def.stages[owned.stage];
  const xpPct = nextStage ? Math.min(100, Math.round((owned.xp / nextStage.xpReq) * 100)) : 100;
  const aura = COSMETICS_CATALOG.auras.find((a) => a.id === state.data.cosmetics.equipped.aura) || COSMETICS_CATALOG.auras[0];
  const power = state.getSpiritPower(owned.id);

  document.getElementById("active-spirit-strip").innerHTML = `
    <div class="spirit-avatar" style="border-color:${aura.color};box-shadow:0 0 14px ${aura.color}88;">
      ${stageDef.icon}
    </div>
    <div class="spirit-meta">
      <div class="spirit-meta-top">
        <span>${stageDef.name} <small style="color:#94a3b8;">(⚡${power})</small></span>
        <span style="font-size:11px;color:${moodInfo.color};">${moodInfo.icon} ${moodInfo.label}</span>
      </div>
      <div style="font-size:11px;color:#94a3b8;margin-top:1px;">
        ${ELEMENTS[def.element].symbol} ${def.ability}
      </div>
      <div class="bar-wrap">
        <div class="bar-fill" style="width:${xpPct}%;background:${ELEMENTS[def.element].color};"></div>
      </div>
    </div>
    <button class="btn btn-ghost btn-sm" id="btn-feed-quick">✨ Feed</button>
  `;
  document.getElementById("btn-feed-quick").onclick = () => {
    if (state.feedSpirit(owned.id)) {
      sfx.match(3);
      showToast(`Fed ${def.name}! Mood &amp; XP boosted.`);
      renderAll();
    } else {
      showToast("Need 25 Essence to feed spirit.");
    }
  };
}

function renderTrialHud() {
  const hud = document.getElementById("trial-hud");
  if (!activeMatch) {
    hud.classList.remove("show");
    return;
  }
  hud.classList.add("show");
  const modeLbl = document.getElementById("trial-mode-label");
  const counterEl = document.getElementById("trial-counter");
  const scoreEl = document.getElementById("trial-score-label");
  const targetEl = document.getElementById("trial-target-label");
  const barsEl = document.getElementById("mp-live-bars");
  const reviveBtn = document.getElementById("btn-mp-revive");

  if (activeMatch.kind === "solo") {
    modeLbl.textContent = `⚔️ Solo Trial vs ${activeMatch.rival.name}`;
    counterEl.textContent = `${activeMatch.movesLeft} moves`;
    scoreEl.textContent = `Score: ${activeMatch.score}`;
    targetEl.textContent = `Target: ${activeMatch.targetScore}`;
    barsEl.innerHTML = "";
    reviveBtn.style.display = "none";
  } else if (activeMatch.kind === "mp_online" && mpRoomView) {
    modeLbl.textContent = mpRoomView.mode === "coop" ? "🛡️ Co-op Titan Raid" : `🏁 Realm Race (${mpRoomView.code})`;
    counterEl.textContent = `⏱️ ${mpRoomView.timeLeft}s`;
    const total = mpRoomView.players.reduce((s, p) => s + p.score, 0);
    scoreEl.textContent = `You: ${activeMatch.score}`;
    targetEl.textContent = mpRoomView.mode === "coop" ? `Team: ${total}/${mpRoomView.coopTarget}` : `${mpRoomView.players.length} Players`;
    const sorted = [...mpRoomView.players].sort((a, b) => b.score - a.score);
    barsEl.innerHTML = sorted
      .map((p, idx) => {
        const fr = COSMETICS_CATALOG.frames.find((f) => f.id === p.frame) || COSMETICS_CATALOG.frames[0];
        return `<div class="mp-live-row" style="border-left:3px solid ${fr.border};">
          <span>#${idx + 1} ${fr.badge} ${p.name} ${p.vip ? "👑" : ""} ${p.spiritIcon}</span>
          <strong>${p.score}</strong>
        </div>`;
      })
      .join("");
    reviveBtn.style.display = activeMatch.revived ? "none" : "inline-flex";
  } else if (activeMatch.kind === "mp_local" && mpRoomView) {
    modeLbl.textContent = `📱 Pass & Play: ${activeMatch.localPlayer.name}`;
    counterEl.textContent = `${activeMatch.movesLeft} moves`;
    scoreEl.textContent = `Score: ${activeMatch.score}`;
    targetEl.textContent = `Turn ${mpRoomView.turnIndex + 1}/${mpRoomView.players.length}`;
    barsEl.innerHTML = "";
    reviveBtn.style.display = "none";
  }
}

// ==================== TAB 2: SPIRITS, SUMMON, ARTIFACTS, EXPEDITIONS ====================
function renderSpiritsTab() {
  const wrap = document.getElementById("spirits-content");
  const sub = subTabs.spirits;

  if (sub === "roster") {
    const ownedList = Object.values(state.data.spirits);
    wrap.innerHTML = ownedList
      .map((s) => {
        const def = state.getSpiritDef(s.id);
        const st = def.stages[s.stage - 1];
        const next = def.stages[s.stage];
        const mood = state.getMoodInfo(s.mood);
        const isActive = state.data.activeSpiritId === s.id;
        const onExp = Boolean(state.data.expeditions[s.id]);
        return `<div class="list-item">
          <div class="row">
            <div>
              <strong>${st.icon} ${st.name}</strong>
              <span class="badge">${def.rarity}</span>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;">
                ${ELEMENTS[def.element].symbol} ${def.ability} • Power ⚡${state.getSpiritPower(s.id)}
              </div>
              <div style="font-size:11px;color:${mood.color};margin-top:2px;">
                Mood: ${mood.icon} ${mood.label} (${s.mood}%) • XP: ${s.xp}${next ? `/${next.xpReq}` : " (MAX)"}
              </div>
            </div>
          </div>
          <div class="row" style="margin-top:8px;">
            <button class="btn ${isActive ? "btn-gold" : "btn-ghost"} btn-sm" data-equip-spirit="${s.id}" ${onExp ? "disabled" : ""}>
              ${isActive ? "✅ Equipped" : onExp ? "On Expedition" : "Equip"}
            </button>
            <button class="btn btn-ghost btn-sm" data-feed-spirit="${s.id}">✨ Feed (25)</button>
            ${next ? `<button class="btn btn-sm" data-evolve-spirit="${s.id}">💎 Speed Evolve (60)</button>` : `<span class="badge badge-gold">ASCENDANT</span>`}
          </div>
        </div>`;
      })
      .join("");

    wrap.querySelectorAll("[data-equip-spirit]").forEach((b) => {
      b.onclick = () => {
        state.data.activeSpiritId = b.dataset.equipSpirit;
        state.save();
        board.setConfig({ activeSpiritElement: state.getActiveSpirit().def.element });
        sfx.click();
        renderAll();
      };
    });
    wrap.querySelectorAll("[data-feed-spirit]").forEach((b) => {
      b.onclick = () => {
        if (state.feedSpirit(b.dataset.feedSpirit)) {
          sfx.match(3);
          showToast("Spirit fed! Mood & XP up.");
          renderAll();
        } else showToast("Need 25 Essence.");
      };
    });
    wrap.querySelectorAll("[data-evolve-spirit]").forEach((b) => {
      b.onclick = () => {
        if (state.speedEvolveSpirit(b.dataset.evolveSpirit, 60)) {
          sfx.evolve();
          showToast("Spirit evolved!");
          renderAll();
        } else showToast("Need 60 Aether Crystals.");
      };
    });
  } else if (sub === "summon") {
    const ownedCount = Object.keys(state.data.spirits).length;
    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">🥚 Spirit Summon <span class="badge badge-gold">🎟️ ${state.data.summonTickets} Tickets</span></div>
        <p class="sub">Hatch unique elemental spirit eggs and evolve them through gameplay! Duplicates grant +65 Spirit XP &amp; +50 Essence.</p>
        <div class="grid-2">
          <button class="btn btn-gold" id="btn-summon-ticket" ${state.data.summonTickets > 0 ? "" : "disabled"}>🎟️ Hatch (1 Ticket)</button>
          <button class="btn" id="btn-summon-gem">💎 Hatch (80 Crystals)</button>
        </div>
      </div>
      <div class="card">
        <div class="card-title">📖 Collection Album (${ownedCount}/${SPIRITS_CATALOG.length})</div>
        <p class="sub">Permanent Trial Power Bonus: <strong style="color:#4ade80;">+${Math.round(state.getCollectionPowerBonus() * 100)}%</strong></p>
        ${COLLECTION_MILESTONES.map((m) => {
          const unlocked = ownedCount >= m.count;
          const claimed = state.data.collectionClaimed.includes(m.count);
          return `<div class="row" style="margin-bottom:6px;font-size:12px;">
            <span>${m.count} Spirits — ${m.label} (${m.bonusText})</span>
            <button class="btn btn-sm ${claimed ? "btn-ghost" : "btn-gold"}" data-claim-col="${m.count}" ${unlocked && !claimed ? "" : "disabled"}>
              ${claimed ? "Claimed" : `+${m.rewardCrystals} 💎`}
            </button>
          </div>`;
        }).join("")}
      </div>
      <div class="grid-2">
        ${SPIRITS_CATALOG.map((s) => {
          const has = Boolean(state.data.spirits[s.id]);
          return `<div class="list-item" style="opacity:${has ? 1 : 0.45};margin-bottom:0;">
            <div style="font-size:22px;">${s.stages[0].icon}</div>
            <strong style="font-size:13px;">${s.name}</strong>
            <div style="font-size:10px;color:#94a3b8;">${s.rarity} • ${ELEMENTS[s.element].symbol} ${ELEMENTS[s.element].name}</div>
          </div>`;
        }).join("")}
      </div>
    `;
    const doSummon = (useTicket) => {
      const res = state.summonSpirit(useTicket);
      if (!res) {
        showToast(useTicket ? "No tickets left." : "Need 80 Aether Crystals.");
        return;
      }
      sfx.evolve();
      openModal(`
        <div style="text-align:center;">
          <span class="badge badge-gold">${res.spirit.rarity.toUpperCase()}</span>
          <div style="font-size:56px;margin:10px 0;">${res.spirit.stages[0].icon}</div>
          <h3>${res.spirit.name} — ${res.spirit.title}</h3>
          <p class="sub">${res.isNew ? "NEW Spirit joined your Forge!" : "Duplicate converted to +65 Spirit XP & +50 Essence!"}</p>
          <p style="font-size:12px;color:#c084fc;">${res.spirit.ability}</p>
          <button class="btn btn-gold btn-block" id="btn-close-hatch">Awesome!</button>
        </div>
      `);
      document.getElementById("btn-close-hatch").onclick = () => {
        closeModal();
        renderAll();
      };
    };
    document.getElementById("btn-summon-ticket").onclick = () => doSummon(true);
    document.getElementById("btn-summon-gem").onclick = () => doSummon(false);
    wrap.querySelectorAll("[data-claim-col]").forEach((b) => {
      b.onclick = () => {
        if (state.claimCollectionMilestone(Number(b.dataset.claimCol))) {
          sfx.evolve();
          showToast("Collection Milestone Crystals claimed!");
          renderAll();
        }
      };
    });
  } else if (sub === "artifacts") {
    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">⚒️ Elemental Shards</div>
        <div class="row" style="font-size:12px;">
          ${Object.values(ELEMENTS).map((e) => `<span>${e.symbol} ${state.data.shards[e.id] || 0}</span>`).join("")}
        </div>
      </div>
      ${ARTIFACTS_CATALOG.map((a) => {
        const owned = state.data.artifacts[a.id];
        const lvl = owned?.level || 0;
        const mult = lvl + 1;
        const eq = state.data.equippedArtifactId === a.id;
        return `<div class="list-item">
          <div class="row">
            <div>
              <strong>${a.icon} ${a.name} ${lvl > 0 ? `Lv.${lvl}` : ""}</strong>
              <div style="font-size:11px;color:#94a3b8;">${a.bonus}</div>
              <div style="font-size:11px;color:#fbbf24;margin-top:2px;">
                Cost: ${a.costShards * mult} ${ELEMENTS[a.element].symbol} + ${a.costEssence * mult} ✨
              </div>
            </div>
          </div>
          <div class="row" style="margin-top:8px;">
            <button class="btn btn-sm" data-craft-art="${a.id}">${lvl > 0 ? "Upgrade" : "Forge Artifact"}</button>
            ${lvl > 0 ? `<button class="btn btn-sm ${eq ? "btn-gold" : "btn-ghost"}" data-equip-art="${a.id}">${eq ? "✅ Equipped" : "Equip"}</button>` : ""}
          </div>
        </div>`;
      }).join("")}
    `;
    wrap.querySelectorAll("[data-craft-art]").forEach((b) => {
      b.onclick = () => {
        if (state.craftOrUpgradeArtifact(b.dataset.craftArt)) {
          sfx.forge();
          showToast("Artifact forged!");
          renderAll();
        } else showToast("Not enough Shards or Essence yet—match more runes!");
      };
    });
    wrap.querySelectorAll("[data-equip-art]").forEach((b) => {
      b.onclick = () => {
        state.data.equippedArtifactId = b.dataset.equipArt;
        state.save();
        sfx.click();
        renderAll();
      };
    });
  } else if (sub === "expeditions") {
    const idleSpirits = Object.values(state.data.spirits).filter((s) => s.id !== state.data.activeSpiritId);
    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">🧭 Offline Spirit Expeditions</div>
        <p class="sub">Send idle spirits into the Realms to gather Essence, Shards &amp; XP while you're away! Speed up anytime with a rewarded ad.</p>
      </div>
      ${
        idleSpirits.length === 0
          ? `<div class="card"><p class="sub">Hatch a second spirit in <strong>Summon</strong> so you have an idle spirit to send on expeditions!</p></div>`
          : idleSpirits
              .map((s) => {
                const def = state.getSpiritDef(s.id);
                const active = state.data.expeditions[s.id];
                if (active) {
                  const leftSec = Math.max(0, Math.ceil((active.endsAt - Date.now()) / 1000));
                  const done = leftSec <= 0;
                  return `<div class="list-item">
                    <div class="row">
                      <strong>${def.stages[s.stage - 1].icon} ${def.name}</strong>
                      <span class="badge ${done ? "badge-green" : "badge-gold"}">${done ? "READY!" : `${leftSec}s left`}</span>
                    </div>
                    <div class="row" style="margin-top:8px;">
                      ${
                        done
                          ? `<button class="btn btn-gold btn-sm btn-block" data-claim-exp="${s.id}">🎁 Claim Loot</button>`
                          : `<button class="btn btn-sm btn-block" data-ad-exp="${s.id}">🎬 Ad Instant Finish</button>`
                      }
                    </div>
                  </div>`;
                }
                return `<div class="list-item">
                  <strong>${def.stages[s.stage - 1].icon} ${def.name} (Idle)</strong>
                  <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
                    ${EXPEDITIONS.map((e) => `<button class="btn btn-ghost btn-sm" data-start-exp="${s.id}:${e.id}">${e.name} (${Math.round(e.durationSec / 60) || "1.5"}m)</button>`).join("")}
                  </div>
                </div>`;
              })
              .join("")
      }
    `;
    wrap.querySelectorAll("[data-start-exp]").forEach((b) => {
      b.onclick = () => {
        const [sid, eid] = b.dataset.startExp.split(":");
        const r = state.startExpedition(sid, eid);
        if (r.ok) {
          sfx.click();
          showToast("Spirit departed on expedition!");
          renderAll();
        }
      };
    });
    wrap.querySelectorAll("[data-claim-exp]").forEach((b) => {
      b.onclick = () => {
        const exp = state.claimExpedition(b.dataset.claimExp, false);
        if (exp) {
          sfx.evolve();
          showToast(`Expedition complete! +${exp.essence} Essence, +${exp.shards} Shards!`);
          renderAll();
        }
      };
    });
    wrap.querySelectorAll("[data-ad-exp]").forEach((b) => {
      b.onclick = () => {
        showMockRewardedAd("Instant Expedition Loot", () => {
          const exp = state.claimExpedition(b.dataset.adExp, true);
          if (exp) {
            showToast(`Instant Loot! +${exp.essence} Essence, +${exp.shards} Shards!`);
            renderAll();
          }
        });
      };
    });
  }
}

// ==================== TAB 3: TRIALS & 2-5P MULTIPLAYER ====================
function renderTrialsTab() {
  const wrap = document.getElementById("trials-content");

  if (mpRoomView && mpRoomView.role !== "local") {
    // Active Online Lobby View
    const isHost = mpRoomView.role === "host";
    const shareUrl = mp.getShareUrl(mpRoomView.code);
    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">
          <span>🌐 Online Room: <strong style="color:#fbbf24;">${mpRoomView.code}</strong></span>
          <span class="badge badge-green">${mpRoomView.transport || "Online"}</span>
        </div>
        <p class="sub">Share this code or link with 1–4 friends. Empty seats auto-fill with AI Forgekeepers when you start!</p>
        <div class="grid-2" style="margin-bottom:10px;">
          <button class="btn btn-ghost btn-sm" id="btn-copy-code">📋 Copy Code</button>
          <button class="btn btn-ghost btn-sm" id="btn-copy-link">🔗 Copy Share Link</button>
        </div>
        ${
          isHost
            ? `<div class="grid-2" style="margin-bottom:10px;">
                <select id="sel-mp-seats">
                  ${[2, 3, 4, 5].map((n) => `<option value="${n}" ${mpRoomView.maxPlayers === n ? "selected" : ""}>${n} Players</option>`).join("")}
                </select>
                <select id="sel-mp-mode">
                  <option value="race" ${mpRoomView.mode === "race" ? "selected" : ""}>🏁 Competitive Race</option>
                  <option value="coop" ${mpRoomView.mode === "coop" ? "selected" : ""}>🛡️ Co-op Titan Raid</option>
                </select>
              </div>`
            : `<p class="sub">Mode: <strong>${mpRoomView.mode === "coop" ? "Co-op Titan Raid" : "Competitive Race"}</strong> • Waiting for host to start...</p>`
        }
        <div style="margin-bottom:10px;">
          ${mpRoomView.players
            .map((p) => {
              const fr = COSMETICS_CATALOG.frames.find((f) => f.id === p.frame) || COSMETICS_CATALOG.frames[0];
              return `<div class="list-item row" style="border-left:3px solid ${fr.border};margin-bottom:6px;">
                <span>${fr.badge} <strong>${p.name}</strong> ${p.vip ? "👑" : ""} ${p.isHost ? "(Host)" : p.isAI ? "(AI)" : ""}</span>
                <span>${p.spiritIcon} ${p.spiritName}</span>
              </div>`;
            })
            .join("")}
        </div>
        ${
          isHost
            ? `<div class="grid-2">
                <button class="btn btn-ghost" id="btn-fill-ai">🤖 Fill AI Seats</button>
                <button class="btn btn-gold" id="btn-start-mp">🚀 Start Match</button>
              </div>`
            : ""
        }
        <button class="btn btn-ghost btn-block btn-sm" id="btn-leave-room" style="margin-top:8px;">Leave Room</button>
      </div>
    `;
    document.getElementById("btn-copy-code").onclick = () => {
      navigator.clipboard?.writeText(mpRoomView.code).catch(() => {});
      showToast(`Copied code: ${mpRoomView.code}`);
    };
    document.getElementById("btn-copy-link").onclick = () => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      showToast("Share link copied!");
    };
    document.getElementById("btn-leave-room").onclick = () => {
      mp.disconnect();
      renderTrialsTab();
    };
    if (isHost) {
      document.getElementById("sel-mp-seats").onchange = (e) => mp.setHostConfig({ maxPlayers: Number(e.target.value) });
      document.getElementById("sel-mp-mode").onchange = (e) => mp.setHostConfig({ mode: e.target.value });
      document.getElementById("btn-fill-ai").onclick = () => mp.fillWithAI();
      document.getElementById("btn-start-mp").onclick = () => {
        sfx.forge();
        mp.startOnlineMatch();
      };
    }
    return;
  }

  wrap.innerHTML = `
    <div class="card">
      <div class="card-title">⚔️ Solo Realm Trial <span class="badge badge-fire">Costs 1 ❤️</span></div>
      <p class="sub">12-move battle against an async Forgekeeper's evolved spirit. Win Crystals, Season XP, Club Points &amp; Titan Boss damage!</p>
      <button class="btn btn-fire btn-block" id="btn-solo-start">Start Solo Realm Trial (1 ❤️)</button>
    </div>

    <div class="card">
      <div class="card-title">🌐 Online Multiplayer (2–5 Players) <span class="badge badge-gold">Costs 1 ❤️</span></div>
      <p class="sub">Host a live WebRTC room with a short code &amp; share link, or join a friend's room. Cosmetics &amp; VIP crowns show live! Empty seats auto-fill with AI.</p>
      <div class="grid-2" style="margin-bottom:8px;">
        <button class="btn btn-gold" id="btn-host-room">🏠 Host Room (1 ❤️)</button>
        <button class="btn" id="btn-join-room">🔑 Join Room (1 ❤️)</button>
      </div>
      <input type="text" id="inp-room-code" placeholder="Enter 5-letter Room Code (e.g. AF7K2)" maxlength="8" style="text-transform:uppercase;" />
    </div>

    <div class="card">
      <div class="card-title">📱 Local Pass-and-Play (2–5 Players) <span class="badge">Offline Fallback</span></div>
      <p class="sub">No internet or playing together in person? Pass the phone for 10-move turns on the exact same seeded rune board!</p>
      <div class="grid-2" style="margin-bottom:8px;">
        <select id="sel-local-count">
          <option value="2">2 Players</option>
          <option value="3" selected>3 Players</option>
          <option value="4">4 Players</option>
          <option value="5">5 Players</option>
        </select>
        <select id="sel-local-mode">
          <option value="race">🏁 Competitive Race</option>
          <option value="coop">🛡️ Co-op Raid</option>
        </select>
      </div>
      <button class="btn btn-ghost btn-block" id="btn-local-start">Start Pass-and-Play (1 ❤️)</button>
    </div>
  `;

  document.getElementById("btn-solo-start").onclick = startSoloTrial;
  document.getElementById("btn-host-room").onclick = () => {
    if (!state.spendLife()) {
      openLivesModal();
      return;
    }
    sfx.click();
    mp.hostOnlineRoom(state.getPublicProfile(), { maxPlayers: 4, mode: "race" });
  };
  document.getElementById("btn-join-room").onclick = () => {
    const code = document.getElementById("inp-room-code").value.trim();
    if (!code) {
      showToast("Enter a room code first!");
      return;
    }
    if (!state.spendLife()) {
      openLivesModal();
      return;
    }
    sfx.click();
    mp.joinOnlineRoom(code, state.getPublicProfile());
  };
  document.getElementById("btn-local-start").onclick = () => {
    if (!state.spendLife()) {
      openLivesModal();
      return;
    }
    const cnt = Number(document.getElementById("sel-local-count").value);
    const mode = document.getElementById("sel-local-mode").value;
    const names = [state.data.playerName];
    for (let i = 2; i <= cnt; i++) names.push(`Player ${i}`);
    mp.startLocalPassAndPlay(names, mode, state.getPublicProfile());
  };
}

// ==================== TAB 4: SEASON PASS & LIVE EVENTS ====================
function renderPassTab() {
  const wrap = document.getElementById("pass-content");
  const sub = subTabs.pass;

  if (sub === "pass") {
    const curTier = Math.min(15, Math.floor(state.data.pass.xp / 100));
    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">
          <span>🎟️ Season ${liveEvents?.season.number || 1}: ${liveEvents?.season.name || "Forge Season"}</span>
          <span class="badge badge-gold">Tier ${curTier}/15</span>
        </div>
        <p class="sub">Season XP: <strong>${state.data.pass.xp}</strong> • Ends in ${liveEvents?.season.endsIn || "28d"}</p>
        ${
          state.data.pass.premium
            ? `<span class="badge badge-green">✅ PREMIUM TRACK UNLOCKED</span>`
            : `<button class="btn btn-gold btn-block btn-sm" id="btn-buy-pass">Unlock Premium Track ($7.99 simulated)</button>`
        }
      </div>
      ${BATTLE_PASS_TIERS.map((t) => {
        const unlocked = state.data.pass.xp >= t.xpRequired;
        const fClaimed = state.data.pass.claimedFree.includes(t.tier);
        const pClaimed = state.data.pass.claimedPremium.includes(t.tier);
        return `<div class="pass-tier">
          <div style="text-align:center;font-weight:800;color:${unlocked ? "#fbbf24" : "#64748b"};">T${t.tier}</div>
          <div>
            <div style="color:#94a3b8;font-size:10px;">FREE</div>
            <div>${t.free.label}</div>
            <button class="btn btn-sm ${fClaimed ? "btn-ghost" : "btn-gold"}" style="margin-top:4px;width:100%;" data-pass-claim="${t.tier}:free" ${unlocked && !fClaimed ? "" : "disabled"}>
              ${fClaimed ? "Claimed" : unlocked ? "Claim" : `${t.xpRequired} XP`}
            </button>
          </div>
          <div>
            <div style="color:#c084fc;font-size:10px;">PREMIUM</div>
            <div>${t.premium.label}</div>
            <button class="btn btn-sm ${pClaimed ? "btn-ghost" : ""}" style="margin-top:4px;width:100%;" data-pass-claim="${t.tier}:premium" ${unlocked && state.data.pass.premium && !pClaimed ? "" : "disabled"}>
              ${pClaimed ? "Claimed" : !state.data.pass.premium ? "🔒 Locked" : unlocked ? "Claim" : `${t.xpRequired} XP`}
            </button>
          </div>
        </div>`;
      }).join("")}
    `;
    const bp = document.getElementById("btn-buy-pass");
    if (bp) {
      bp.onclick = () =>
        confirmSimulatedPurchase(
          SHOP_PACKS.premiumPass.id,
          SHOP_PACKS.premiumPass.name,
          SHOP_PACKS.premiumPass.price,
          SHOP_PACKS.premiumPass.desc
        );
    }
    wrap.querySelectorAll("[data-pass-claim]").forEach((b) => {
      b.onclick = () => {
        const [tier, track] = b.dataset.passClaim.split(":");
        const rew = state.claimPassReward(Number(tier), track);
        if (rew) {
          sfx.evolve();
          showToast(`Claimed ${rew.label}!`);
          renderAll();
        }
      };
    });
  } else {
    // Data-driven Live Events Schedule
    const ev = liveEvents;
    const surgeDone = state.data.stats.weeklySurgeScore >= ev.weeklySurge.challengeTarget;
    const surgeClaimed = state.data.stats.weeklySurgeClaimedWeek === ev.weeklySurge.weekNumber;

    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">🕒 Live Clock (America/New_York)</div>
        <p class="sub">All events are driven by <code>data/live-events.json</code> in Eastern Time: <strong>${ev.et.dateKey} ${String(ev.et.hour).padStart(2, "0")}:${String(ev.et.minute).padStart(2, "0")} ET</strong></p>
      </div>

      ${ev.activeOverrides.map((ov) => `<div class="card" style="border-color:#fbbf24;">
        <div class="card-title">🎉 ${ov.name} <span class="badge badge-gold">OVERRIDE LIVE</span></div>
        <p class="sub">${ov.description} • Ends in ${ov.endsIn}</p>
      </div>`).join("")}

      <div class="card">
        <div class="card-title">⚡ Weekly ${ev.weeklySurge.name} <span class="badge badge-green">LIVE</span></div>
        <p class="sub">Resets Mon 10:00 AM ET • +35% ${ELEMENTS[ev.weeklySurge.element].symbol} ${ELEMENTS[ev.weeklySurge.element].name} score • Ends in ${ev.weeklySurge.endsIn}</p>
        <div class="row" style="font-size:12px;">
          <span>Weekly Challenge: ${state.data.stats.weeklySurgeScore}/${ev.weeklySurge.challengeTarget}</span>
          <button class="btn btn-gold btn-sm" id="btn-claim-surge" ${surgeDone && !surgeClaimed ? "" : "disabled"}>
            ${surgeClaimed ? "Claimed" : `+${ev.weeklySurge.challengeReward} 💎`}
          </button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">🔥 Mid-Week 48h Flash Offer <span class="badge ${ev.flashOffer.active ? "badge-fire" : ""}">${ev.flashOffer.active ? "LIVE" : `In ${ev.flashOffer.startsIn}`}</span></div>
        <p class="sub">Starts Wed 6:00 PM ET (48h): <strong>${ev.flashOffer.offer.title}</strong> — ${ev.flashOffer.offer.description}</p>
        ${ev.flashOffer.active ? `<button class="btn btn-fire btn-sm btn-block" id="btn-buy-flash-ev">Claim Flash Offer (${ev.flashOffer.offer.salePrice} sim)</button>` : ""}
      </div>

      <div class="card">
        <div class="card-title">⚔️ Weekend Realm Raid <span class="badge ${ev.weekendRaid.active ? "badge-green" : ""}">${ev.weekendRaid.active ? "LIVE" : `In ${ev.weekendRaid.startsIn}`}</span></div>
        <p class="sub">Fri 5:00 PM – Sun 11:59 PM ET • 2x Club Points &amp; bonus crystals on every Realm Trial &amp; Multiplayer Raid!</p>
      </div>

      <div class="card">
        <div class="card-title">🛠️ Monthly Patch &amp; Rotation (1st Saturday)</div>
        <p class="sub"><strong>v${ev.monthlyRotation.patchVersion}:</strong> ${ev.monthlyRotation.patchNote}</p>
      </div>
    `;
    const cs = document.getElementById("btn-claim-surge");
    if (cs) {
      cs.onclick = () => {
        state.data.stats.weeklySurgeClaimedWeek = ev.weeklySurge.weekNumber;
        state.data.crystals += ev.weeklySurge.challengeReward;
        state.save();
        sfx.evolve();
        showToast(`Weekly Surge Challenge complete! +${ev.weeklySurge.challengeReward} Crystals!`);
        renderAll();
      };
    }
    const bf = document.getElementById("btn-buy-flash-ev");
    if (bf) {
      bf.onclick = () =>
        confirmSimulatedPurchase("flash_offer", ev.flashOffer.offer.title, ev.flashOffer.offer.salePrice, ev.flashOffer.offer.description);
    }
  }
}

// ==================== TAB 5: SHOP, COSMETICS & CLUB/SOCIAL ====================
function renderShopTab() {
  const wrap = document.getElementById("shop-content");
  const sub = subTabs.shop;

  if (sub === "shop") {
    const fp = SHOP_PACKS.foundersPack;
    const vip = SHOP_PACKS.eternalVip;
    const flash = liveEvents?.flashOffer;
    wrap.innerHTML = `
      <div class="card" style="border-color:#fbbf24;background:linear-gradient(145deg,#2b1c0b,#14182e);">
        <div class="card-title">👑 Eternal Forge VIP <span class="badge badge-gold">${state.data.shop.vipActive ? "ACTIVE" : vip.price}</span></div>
        <p class="sub">${vip.desc}</p>
        ${
          state.data.shop.vipActive
            ? `<button class="btn btn-gold btn-block btn-sm" id="btn-vip-daily" ${state.canClaimVipDaily() ? "" : "disabled"}>
                ${state.canClaimVipDaily() ? "🎁 Claim Daily +30 VIP Crystals" : "✅ Daily VIP Crystals Claimed"}
              </button>`
            : `<button class="btn btn-gold btn-block" id="btn-buy-vip">Activate VIP (${vip.price} simulated)</button>`
        }
      </div>

      ${
        !state.data.shop.foundersBought
          ? `<div class="card" style="border-color:#ff5a2f;">
              <div class="card-title">🎁 ${fp.name} <span class="badge badge-fire">${fp.tag}</span></div>
              <p class="sub">${fp.desc}</p>
              <button class="btn btn-fire btn-block" id="btn-buy-founder">Buy ${fp.price} <s style="opacity:0.7;">${fp.originalPrice}</s> (Simulated)</button>
            </div>`
          : ""
      }

      ${
        flash?.active && state.data.shop.flashBoughtWeek !== liveEvents.weeklySurge.weekNumber
          ? `<div class="card" style="border-color:#c084fc;">
              <div class="card-title">⚡ ${flash.offer.title} <span class="badge badge-gold">${flash.offer.discountLabel} • ${flash.endsIn}</span></div>
              <p class="sub">${flash.offer.description}</p>
              <button class="btn btn-block" id="btn-buy-flash">Buy ${flash.offer.salePrice} (Simulated)</button>
            </div>`
          : ""
      }

      <div class="card">
        <div class="card-title">
          <span>💎 Aether Crystal Packs</span>
          ${state.data.shop.firstPurchaseReady && !state.data.shop.firstPurchaseBonusUsed ? `<span class="badge badge-green">2x NEXT PACK ACTIVE!</span>` : ""}
        </div>
        <div class="grid-2">
          ${SHOP_PACKS.crystalPacks
            .map(
              (p) => `<div class="list-item" style="margin-bottom:0;text-align:center;">
                ${p.tag ? `<span class="badge badge-gold">${p.tag}</span>` : ""}
                <div style="font-size:18px;font-weight:800;margin:4px 0;">💎 ${p.crystals}</div>
                <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${p.name}</div>
                <button class="btn btn-sm btn-block" data-buy-crystals="${p.id}">${p.price}</button>
              </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-title">🎬 Free Rewarded Ad Booth</div>
        <div class="grid-2">
          <button class="btn btn-ghost btn-sm" id="btn-ad-booster">🎬 Free Booster</button>
          <button class="btn btn-ghost btn-sm" id="btn-ad-crystals">🎬 +20 Crystals</button>
        </div>
      </div>
    `;

    const bv = document.getElementById("btn-buy-vip");
    if (bv) bv.onclick = () => confirmSimulatedPurchase(vip.id, vip.name, vip.price, vip.desc);
    const vd = document.getElementById("btn-vip-daily");
    if (vd) {
      vd.onclick = () => {
        if (state.claimVipDaily()) {
          sfx.evolve();
          showToast("+30 Daily VIP Crystals claimed!");
          renderAll();
        }
      };
    }
    const bf = document.getElementById("btn-buy-founder");
    if (bf) bf.onclick = () => confirmSimulatedPurchase(fp.id, fp.name, fp.price, fp.desc);
    const bfl = document.getElementById("btn-buy-flash");
    if (bfl) bfl.onclick = () => confirmSimulatedPurchase("flash_offer", flash.offer.title, flash.offer.salePrice, flash.offer.description);

    wrap.querySelectorAll("[data-buy-crystals]").forEach((b) => {
      b.onclick = () => {
        const p = SHOP_PACKS.crystalPacks.find((x) => x.id === b.dataset.buyCrystals);
        confirmSimulatedPurchase(p.id, p.name, p.price, `${p.crystals} Aether Crystals (simulated).`);
      };
    });

    document.getElementById("btn-ad-booster").onclick = () => {
      showMockRewardedAd("1x Row Cleave Booster", () => {
        state.data.boosters.rowCleave += 1;
        state.save();
        showToast("+1 Row Cleave Booster!");
        renderAll();
      });
    };
    document.getElementById("btn-ad-crystals").onclick = () => {
      showMockRewardedAd("+20 Aether Crystals", () => {
        state.data.crystals += 20;
        state.save();
        showToast("+20 Aether Crystals!");
        renderAll();
      });
    };
  } else if (sub === "cosmetics") {
    const renderCat = (title, catKey, eqKey) => `
      <div class="card">
        <div class="card-title">${title}</div>
        ${COSMETICS_CATALOG[catKey]
          .map((item) => {
            const owned = state.data.cosmetics.owned[catKey].includes(item.id);
            const eq = state.data.cosmetics.equipped[eqKey] === item.id;
            return `<div class="row" style="margin-bottom:7px;font-size:12px;">
              <div>
                <strong>${item.badge ? item.badge + " " : ""}${item.name}</strong>
                <div style="font-size:10px;color:#94a3b8;">${item.desc || "Visible in Leaderboards &amp; Multiplayer"}</div>
              </div>
              <button class="btn btn-sm ${eq ? "btn-gold" : "btn-ghost"}" data-cos="${catKey}:${item.id}">
                ${eq ? "✅ Equipped" : owned ? "Equip" : item.vipOnly ? "👑 VIP" : `💎 ${item.price}`}
              </button>
            </div>`;
          })
          .join("")}
      </div>
    `;
    wrap.innerHTML =
      renderCat("⚒️ Forge Skins", "skins", "skin") +
      renderCat("✨ Spirit Auras", "auras", "aura") +
      renderCat("🛡️ Title Frames", "frames", "frame") +
      renderCat("💫 Match Trails", "trails", "trail");

    wrap.querySelectorAll("[data-cos]").forEach((b) => {
      b.onclick = () => {
        const [cat, id] = b.dataset.cos.split(":");
        const r = state.buyOrEquipCosmetic(cat, id);
        if (r.ok) {
          sfx.click();
          board.setConfig({ trailId: state.data.cosmetics.equipped.trail });
          showToast("Cosmetic equipped!");
          renderAll();
        } else showToast(r.reason);
      };
    });
  } else {
    // Social: Club Boss, Chat & Leaderboard
    const hpPct = Math.round((state.data.club.bossHp / state.data.club.bossMaxHp) * 100);
    const lb = [
      ...SIMULATED_RIVALS,
      {
        name: state.data.playerName + " (You)",
        spirit: state.getActiveSpirit().def.name,
        stage: state.getActiveSpirit().owned.stage,
        frame: state.data.cosmetics.equipped.frame,
        vip: state.data.shop.vipActive,
        score: state.data.stats.bestTrialScore
      }
    ].sort((a, b) => b.score - a.score);

    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">🛡️ Club: ${state.data.club.name} <span class="badge badge-gold">${state.data.club.points} pts</span></div>
        <div style="font-size:12px;margin-bottom:4px;">Co-op Club Boss: <strong>The Obsidian Titan</strong> (${state.data.club.bossHp}/${state.data.club.bossMaxHp} HP)</div>
        <div class="bar-wrap" style="height:10px;margin-bottom:8px;">
          <div class="bar-fill" style="width:${hpPct}%;background:linear-gradient(90deg,#ef4444,#f97316);"></div>
        </div>
        <p class="sub">Every Solo Trial &amp; 2–5P Multiplayer Raid deals damage to the Titan. Shatter it for +60 Crystals!</p>
        <div style="max-height:110px;overflow-y:auto;margin-bottom:8px;">
          ${state.data.club.chat
            .map((m) => `<div style="font-size:11px;margin-bottom:4px;"><strong>${m.author}:</strong> ${m.text} <span style="color:#64748b;">${m.time}</span></div>`)
            .join("")}
        </div>
        <div class="row">
          <input type="text" id="inp-club-chat" placeholder="Message your Forge club..." />
          <button class="btn btn-sm" id="btn-send-chat">Send</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">🏆 Realm Trial Leaderboard</div>
        ${lb
          .map((r, i) => {
            const fr = COSMETICS_CATALOG.frames.find((f) => f.id === r.frame) || COSMETICS_CATALOG.frames[0];
            return `<div class="row" style="padding:6px 8px;margin-bottom:4px;border-radius:8px;background:rgba(255,255,255,0.03);border-left:3px solid ${fr.border};font-size:12px;">
              <span>#${i + 1} ${fr.badge} ${r.name} ${r.vip ? "👑" : ""} <small style="color:#94a3b8;">(${r.spirit} S${r.stage})</small></span>
              <strong>${r.score}</strong>
            </div>`;
          })
          .join("")}
      </div>

      <div class="card">
        <div class="card-title">⚙️ Forgekeeper Name</div>
        <div class="row">
          <input type="text" id="inp-player-name" value="${state.data.playerName}" maxlength="18" />
          <button class="btn btn-sm" id="btn-save-name">Save</button>
        </div>
      </div>
    `;
    document.getElementById("btn-send-chat").onclick = () => {
      const inp = document.getElementById("inp-club-chat");
      state.postClubChat(inp.value);
      inp.value = "";
      renderShopTab();
    };
    document.getElementById("btn-save-name").onclick = () => {
      const val = document.getElementById("inp-player-name").value.trim();
      if (val) {
        state.data.playerName = val.slice(0, 18);
        state.save();
        showToast(`Name updated to ${state.data.playerName}`);
        renderShopTab();
      }
    };
  }
}

// ==================== NAVIGATION & BOOT ====================
function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.getElementById(`tab-${tab}`).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "forge" && board) {
    setTimeout(() => board.resize(), 20);
  }
  renderActiveTab();
}

function renderActiveTab() {
  if (currentTab === "spirits") renderSpiritsTab();
  else if (currentTab === "trials") renderTrialsTab();
  else if (currentTab === "pass") renderPassTab();
  else if (currentTab === "shop") renderShopTab();
}

function renderAll() {
  renderHud();
  renderEventBanner();
  renderActiveSpiritStrip();
  renderTrialHud();
  renderActiveTab();
}

async function boot() {
  try {
    const res = await fetch("data/live-events.json");
    liveConfig = await res.json();
    liveEvents = computeLiveEvents(liveConfig);
  } catch (e) {
    console.error("Failed to load live-events.json", e);
  }

  sfx.setMuted(state.data.muted);

  board = new ForgeBoard(document.getElementById("forge-canvas"), {
    onMatch: onBoardMatch,
    onTurnEnd: onBoardTurnEnd
  });
  board.setConfig({
    trailId: state.data.cosmetics.equipped.trail,
    boostedElement: liveEvents?.weeklySurge?.element || null,
    activeSpiritElement: state.getActiveSpirit().def.element
  });

  // Expose debug handle for automated verification
  window.__AETHER_FORGE__ = { state, board, mp, getLiveEvents: () => liveEvents };

  // Wire HUD & Nav
  document.getElementById("hud-lives").onclick = openLivesModal;
  document.getElementById("hud-crystals").onclick = () => {
    subTabs.shop = "shop";
    switchTab("shop");
  };
  document.getElementById("hud-essence").onclick = () => {
    subTabs.spirits = "artifacts";
    switchTab("spirits");
  };
  document.getElementById("event-banner").onclick = () => {
    subTabs.pass = "events";
    switchTab("pass");
  };
  document.getElementById("btn-mute").onclick = () => {
    state.data.muted = !state.data.muted;
    sfx.setMuted(state.data.muted);
    state.save();
    renderHud();
  };

  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.onclick = () => {
      sfx.click();
      switchTab(b.dataset.tab);
    };
  });

  // Wire Subtabs
  for (const group of ["spirits", "pass", "shop"]) {
    document.querySelectorAll(`#${group}-subtabs .subtab`).forEach((btn) => {
      btn.onclick = () => {
        sfx.click();
        subTabs[group] = btn.dataset.sub;
        document.querySelectorAll(`#${group}-subtabs .subtab`).forEach((x) => x.classList.toggle("active", x === btn));
        renderActiveTab();
      };
    });
  }

  // Wire Boosters
  document.getElementById("btn-boost-charge").onclick = () => {
    if (state.data.boosters.doubleCharge > 0) {
      state.data.boosters.doubleCharge -= 1;
      state.save();
      board.activateDoubleCharge();
      renderHud();
    } else showToast("Out of 2x Charge! Get free boosters in Shop.");
  };
  document.getElementById("btn-boost-row").onclick = () => {
    if (state.data.boosters.rowCleave > 0) {
      state.data.boosters.rowCleave -= 1;
      state.save();
      board.activateRowCleave();
      renderHud();
    } else showToast("Out of Row Cleave! Watch a rewarded ad in Shop.");
  };
  document.getElementById("btn-boost-shuffle").onclick = () => {
    if (state.data.boosters.aetherShuffle > 0) {
      state.data.boosters.aetherShuffle -= 1;
      state.save();
      board.activateAetherShuffle();
      renderHud();
    } else showToast("Out of Nova Shuffle!");
  };

  document.getElementById("btn-quick-trial").onclick = startSoloTrial;
  document.getElementById("btn-quick-mp").onclick = () => switchTab("trials");
  document.getElementById("btn-leave-trial").onclick = () => {
    activeMatch = null;
    mp.disconnect();
    renderTrialHud();
    showToast("Returned to Free Forge.");
  };
  document.getElementById("btn-mp-revive").onclick = () => {
    showMockRewardedAd("+250 Raid Surge Score", () => {
      if (activeMatch) {
        activeMatch.score += 250;
        activeMatch.revived = true;
        mp.reportMyScore(activeMatch.score, true);
        renderTrialHud();
      }
    });
  };

  window.addEventListener("resize", () => board.resize());

  // Tick lives & live events every 15s
  setInterval(() => {
    state.tick();
    if (liveConfig) liveEvents = computeLiveEvents(liveConfig);
    renderHud();
    renderEventBanner();
  }, 15000);

  renderAll();

  // Check URL ?room=CODE for direct multiplayer invite link
  const params = new URLSearchParams(window.location.search);
  const inviteCode = params.get("room");
  if (inviteCode) {
    state.data.tutorialDone = true;
    state.save();
    switchTab("trials");
    const inp = document.getElementById("inp-room-code");
    if (inp) inp.value = inviteCode.toUpperCase();
    showToast(`Invite detected for room ${inviteCode.toUpperCase()}! Tap Join Room.`);
  } else if (!state.data.tutorialDone) {
    showTutorial();
  }
}

boot();
