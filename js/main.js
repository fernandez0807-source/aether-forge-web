// Aether Forge Main App Controller
import {
  ELEMENTS,
  DRAGONS_CATALOG,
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
import { BattleScene } from "./battle.js";
import { dragonPortrait, playerDragon, dragonByName, preloadSprites } from "./art.js";
import { effectiveness, STRONG_AGAINST, REALM_LEVELS, REALMS, ABILITY_DAMAGE, describeAbility, weaknessOf, ELEMENT_LIST } from "./dragons.js";

const state = new GameState();
let liveConfig = null;
let liveEvents = null;
let board = null;

// Active tab & sub-tab state
let currentTab = "forge";
let subTabs = { dragons: "roster", pass: "pass", shop: "shop" };

// Active match state: null (Free Forge) | { kind: "solo" | "mp_online" | "mp_local", ... }
let activeMatch = null;
let mpRoomView = null;

const mp = new MultiplayerManager({
  onUpdate(room) {
    mpRoomView = room;
    if(room && activeMatch && (activeMatch.kind==="mp_online" || activeMatch.kind==="mp_local")) {
      syncMultiplayerCombat();
      if(activeMatch.kind==="mp_online") {
        const seen=activeMatch.seen || (activeMatch.seen={});
        room.players.forEach((p,i)=>{
          if(p.id===mp.myId)return;
          const prev=seen[p.id] || {score:0,abilities:0};
          if(p.score>prev.score || (p.abilityCount||0)>prev.abilities) {
            const ability=(p.abilityCount||0)>prev.abilities;
            const members=Array.isArray(p.team)&&p.team.length?p.team:[{id:p.dragonId}];
            const id=ability&&p.abilityDragon?p.abilityDragon:members[(Math.floor(p.score/80)+i)%members.length].id;
            const def=state.getDragonDef(id)||state.getDragonDef("fire_pyrax");
            battle?.attack(i,def.element,Math.max(0,p.score-prev.score),ability,{ally:true});
            if(ability)battle?.showBanner(p.name+": "+(p.lastAbility||def.skill.name),ELEMENTS[def.element].color);
          }
          seen[p.id]={score:p.score,abilities:p.abilityCount||0};
        });
      }
    }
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
        ${canDaily ? "🎁 Claim Daily Free Full Refill + Streak Forge Dust" : "✅ Daily Free Refill Claimed Today"}
      </button>
      <button class="btn btn-block" id="btn-ad-life">🎬 Watch Ad for +1 Free Life</button>
      <button class="btn btn-ghost btn-block" id="btn-gem-life">💎 Full Refill (40 Crystals)</button>
    </div>
  `);
  document.getElementById("btn-daily-refill").onclick = () => {
    const r = state.claimDailyLifeRefill();
    if (r) {
      sfx.evolve();
      showToast(`Full Lives! +${r.bonusEssence} Forge Dust (Day ${r.streakDays} Streak)`);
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
      title: "🐉 Lead your dragons into battle!",
      body: "Swipe or tap adjacent gems to match 3+: Fire, Leaf, Water, Rock, Lightning and Star Gems. Match 4 to make a Line Gem, or 5 to make a Star Burst. Each match makes the dragon of that element attack and charges its ability. Tap a fully charged dragon to unleash its special power."
    },
    {
      title: "⚔️ Exploit elemental weaknesses",
      body: "Fire › Nature › Earth › Storm › Water › Fire. Strong attacks deal 1.5× damage. Enemies counterattack on a turn timer. Feed dragons to improve their mood, and evolve them from Hatchling to Drake to Elder Dragon."
    },
    {
      title: "🗺️ Conquer the realms",
      body: "Realm Trials send your team of up to 3 dragons through waves of enemies and a final boss for 1 Life. Play online or pass-and-play with up to 5 Forgekeepers. Free battle practice costs no lives."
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


// ==================== DRAGON COMBAT ====================
let battle = null;
let combat = null;
let practiceCount = 0;

function makeEnemy(e) {
  return { ...e, hp: e.hp, maxHp: e.hp };
}

function createCombat(mode = "practice", levelId = 1) {
  const level = REALM_LEVELS[Math.max(0, Math.min(REALM_LEVELS.length - 1, levelId - 1))];
  let members = state.getTeam().map(({owned, def}) => ({
    id: def.id, stage: owned.stage, power: state.getDragonPower(def.id), persistent: true, charge: 0
  }));

  if (mode === "mp_local" && activeMatch?.localPlayer && mp.room?.turnIndex > 0) {
    const p = activeMatch.localPlayer;
    const lead = DRAGONS_CATALOG.find(d => d.id === p.dragonId) || DRAGONS_CATALOG[1];
    const ids = [lead.id, ...["earth_orynth","storm_volthar","aether_luminar","fire_pyrax"].filter(id => id !== lead.id)].slice(0,3);
    members = ids.map((id,i) => ({id,stage:1,power:DRAGONS_CATALOG.find(d=>d.id===id).basePower,persistent:false,charge:i===0?60:30}));
  }

  const team = members.map(m => {
    const def = state.getDragonDef(m.id);
    const maxHp = Math.round(160 + m.power * .65);
    return { ...m, name: def.name, element: def.element, shortAbility: def.skill.name, hp: maxHp, maxHp };
  });

  let waves;
  if (mode === "solo") waves = level.enemies.map(makeEnemy);
  else if (mode === "practice") {
    const el = ELEMENT_LIST[practiceCount++ % ELEMENT_LIST.length];
    const names = {fire:"Ember Fox",nature:"Leafy Bramble",earth:"Granite Golem",storm:"Thunder Bird",water:"Rime Crab",aether:"Crystal Bat"};
    waves = [makeEnemy({name:names[el],element:el,hp:260,attack:22,interval:3,boss:false})];
  } else {
    waves = [makeEnemy({name:"Obsidian Moose",element:"fire",hp:3000,attack:30,interval:3,boss:true})];
  }
  if (mode === "mp_local") for (const d of team) if (!d.persistent) d.look = "look_natural";

  combat = {
    mode, level, team, waves, wave:0, enemy:waves[0],
    counter:waves[0].interval, shield:0, frozen:0, ended:false, turn:0,
    title: mode === "practice" ? "FREE FORGE • PRACTICE" : "",
    bg: REALMS[level.realm].bg
  };
  if (battle) battle.clear();
  return combat;
}

function dragonCharge(d) {
  if (d.persistent && state.data.dragons[d.id]) return state.data.dragons[d.id].charge || 0;
  return d.charge || 0;
}
function setDragonCharge(d, value) {
  value = Math.max(0, Math.min(100, value));
  if (d.persistent && state.data.dragons[d.id]) state.data.dragons[d.id].charge = value;
  else d.charge = value;
}

const RACE_WAVES = [
  {name:"Leafy Bramble",element:"nature",limit:750},
  {name:"Granite Golem",element:"earth",limit:1650},
  {name:"King Bram, the Ember King",element:"fire",limit:3000,boss:true}
];

function deriveMultiplayerEnemy(score, mode, target) {
  if (mode === "coop") {
    const maxHp = target || 3000;
    return {name:"Obsidian Moose",element:"fire",hp:Math.max(0,maxHp-score),maxHp,attack:30,interval:3,boss:true,wave:0,waves:1};
  }
  let index = RACE_WAVES.findIndex(w => score < w.limit);
  if (index < 0) index = RACE_WAVES.length - 1;
  const w = RACE_WAVES[index];
  const previous = index === 0 ? 0 : RACE_WAVES[index-1].limit;
  const maxHp = w.limit-previous;
  return {name:w.name,element:w.element,hp:Math.max(0,w.limit-score),maxHp,attack:28,interval:3,boss:Boolean(w.boss),wave:index,waves:3};
}

function syncMultiplayerCombat() {
  if (!combat || !activeMatch || (activeMatch.kind !== "mp_online" && activeMatch.kind !== "mp_local")) return;
  const room = mp.room || mpRoomView;
  let total = activeMatch.score;
  if (activeMatch.mode === "coop" && room) {
    const mine=activeMatch.kind==="mp_local"?room.players[room.turnIndex]?.id:mp.myId;
    total=room.players.reduce((sum,p)=>sum+(p.id===mine?activeMatch.score:p.score),0);
  }
  const target = activeMatch.mode === "coop" ? (room?.coopTarget || activeMatch.coopTarget) : 3000;
  const e = deriveMultiplayerEnemy(total, activeMatch.mode, target);
  if (combat.enemy && combat.wave !== e.wave && battle) {
    battle.showBanner(e.boss ? "BOSS: " + e.name : "Wave " + (e.wave+1), ELEMENTS[e.element].color);
    combat.counter = e.interval;
  }
  combat.enemy = e;
  combat.wave = e.wave;
}

function getBattleView() {
  if (!combat) return null;
  const c = combat;
  let title = c.title;
  if (c.mode === "solo") title = "REALM " + c.level.name + " • WAVE " + (c.wave+1) + "/" + c.waves.length + " • " + (activeMatch?.movesLeft ?? 0) + " MOVES";
  else if (activeMatch && c.mode === "mp_online") title = (activeMatch.mode === "coop" ? "CO-OP BOSS" : "RACE TO 3000") + " • " + (mp.room?.timeLeft ?? 0) + "s";
  else if (activeMatch && c.mode === "mp_local") title = activeMatch.localPlayer.name + " • " + activeMatch.movesLeft + " MOVES";

  const aura = COSMETICS_CATALOG.auras.find(a => a.id === state.data.cosmetics.equipped.aura);
  const allies = activeMatch?.kind === "mp_online" && mp.room
    ? mp.room.players.filter(p => p.id !== mp.myId)
    : [];
  return {
    ...c, title, allies,
    look: state.data.cosmetics.equipped.look,
    aura: aura && aura.id !== "aura_none" ? aura.color : null,
    team: c.team.map(d => {
      const owned = d.persistent ? state.data.dragons[d.id] : null;
      return {...d, stage:owned?.stage || d.stage, charge:dragonCharge(d)};
    })
  };
}

function applyEnemyDamage(d, index, baseDamage, element, ability=false, delay=0) {
  if (!combat || !combat.enemy || combat.ended) return;
  const c=combat;
  const eff=effectiveness(element,c.enemy.element);
  let damage=Math.max(1,Math.round(baseDamage*eff));
  if(c.mode==="mp_online"||c.mode==="mp_local") {
    if(activeMatch.mode==="coop" && c.enemy.hp<=0) return;
    activeMatch.score += damage;
    battle?.attack(index,element,damage,ability,{delay,label:eff>1?"CRIT":"",trail:trailColor()});
    syncMultiplayerCombat();
    mp.reportMyScore(activeMatch.score,activeMatch.revived);
    return;
  }

  activeMatch && (activeMatch.score += damage);
  battle?.attack(index,element,damage,ability,{delay,label:eff>1?"CRIT":"",trail:trailColor()});
  let remaining=damage;
  while(remaining>0 && c.enemy) {
    if(remaining<c.enemy.hp) {
      c.enemy.hp -= remaining;
      remaining=0;
    } else {
      remaining -= c.enemy.hp;
      c.enemy.hp=0;
      if(c.mode==="practice") {
        state.data.essence += 12;
        state.addPassXp(5);
        battle?.showBanner(c.enemy.name+" defeated!","#86efac");
        const el=ELEMENT_LIST[practiceCount++ % ELEMENT_LIST.length];
        const names={fire:"Ember Fox",nature:"Leafy Bramble",earth:"Granite Golem",storm:"Thunder Bird",water:"Rime Crab",aether:"Crystal Bat"};
        c.enemy=makeEnemy({name:names[el],element:el,hp:260,attack:22,interval:3,boss:false});
        c.counter=c.enemy.interval;c.frozen=0;
        for(const m of c.team) m.hp=Math.min(m.maxHp,m.hp+40);
        remaining=0;
      } else if(c.wave < c.waves.length-1) {
        c.wave++;
        c.enemy=c.waves[c.wave];
        c.counter=c.enemy.interval;
        c.frozen=0;
        battle?.showBanner(c.enemy.boss?"BOSS: "+c.enemy.name:"Wave "+(c.wave+1)+": "+c.enemy.name,ELEMENTS[c.enemy.element].color);
        // Small reward between waves: restore some health.
        for(const m of c.team) if(m.hp>0)m.hp=Math.min(m.maxHp,m.hp+25);
      } else {
        c.ended=true;
        remaining=0;
      }
    }
  }
}

function trailColor() {
  return COSMETICS_CATALOG.trails.find(t=>t.id===state.data.cosmetics.equipped.trail)?.color || null;
}

function combatFromMatch(info, scoreMult) {
  if(!combat)createCombat();
  const c=combat;
  const frozenBonus=info.clearedCount>0 ? 1 + .3*((info.frozenCount||0)/info.clearedCount) : 1;
  let order=0;

  if(info.ability) {
    const a=info.ability;
    let index=c.team.findIndex(d=>d.id===a.dragonId);
    if(index<0)index=0;
    const d=c.team[index];
    const def=state.getDragonDef(d.id);
    const stage=a.stage;
    const powerFactor=Math.max(.8,d.power/130);
    const base=(75+info.clearedCount*8)*ABILITY_DAMAGE[stage-1]*powerFactor*scoreMult*frozenBonus;

    if(def.skill.effect==="nature") {
      c.team.forEach((m,i)=>{
        const amount=Math.round(m.maxHp*[.15,.22,.30][stage-1]);
        if(m.hp>0 || stage===3) {
          m.hp=Math.min(m.maxHp,m.hp+amount);
          battle?.heal(i,amount);
        }
      });
    } else if(def.skill.effect==="earth") {
      c.shield += [60,100,150][stage-1];
    } else if(def.skill.effect==="water") {
      const delay=stage===3?2:1;
      c.counter += delay;
      c.frozen=delay;
    }
    let final=base;
    if(def.skill.effect==="tidal" && activeMatch?.kind==="mp_online") final += stage*80;
    applyEnemyDamage(d,index,final,d.element,true);
    if(activeMatch?.kind==="mp_online") mp.reportAbility(def.id,def.skill.name);
    return;
  }

  for(const [element,count] of Object.entries(info.shardGains)) {
    if(!count)continue;
    const indices=c.team.map((d,i)=>({d,i})).filter(x=>x.d.element===element && x.d.hp>0);
    if(indices.length) {
      for(const {d} of indices) {
        if(!info.fromAbility) {
          const owned=d.persistent?state.data.dragons[d.id]:null;
          const mood=owned?state.getMoodInfo(owned.mood).mult:1;
          const art=state.data.equippedArtifactId?ARTIFACTS_CATALOG.find(a=>a.id===state.data.equippedArtifactId):null;
          const surge=liveEvents?.weeklySurge?.element===element?1.15:1;
          const gain=count*12*mood*(1+(art?.chargeMult||0))*surge*(board.doubleChargeTurns>0?2:1);
          setDragonCharge(d,dragonCharge(d)+gain);
        }
      }
    }
    const index=indices.length?indices[0].i:c.team.findIndex(d=>d.hp>0);
    if(index<0)continue;
    const d=c.team[index];
    const attackElement=indices.length?element:d.element;
    const matching=indices.length>0;
    const base=count*23*(indices.length?1:.45)*(1+.12*(info.combo-1))*(d.power/130)*scoreMult*frozenBonus*(board.overdriveTurns>0?1.25:1);
    // Ignore tiny incidental synergy shards below three unless they belong to a large clear.
    if(!matching && count<3)continue;
    sfx.dragonAttack(attackElement);
    applyEnemyDamage(d,index,base,attackElement,false,order++*100);
  }
}

function enemyTurn() {
  if(!combat||combat.ended)return;
  const c=combat;
  c.turn++;
  if(c.frozen>0)c.frozen--;
  c.counter--;
  if(c.counter>0)return;
  const living=c.team.map((d,i)=>({d,i})).filter(x=>x.d.hp>0);
  if(!living.length)return;
  // Enemy prefers a dragon weak to its element, otherwise rotates targets.
  const favored=living.filter(x=>effectiveness(c.enemy.element,x.d.element)>1);
  const target=favored.length?favored[c.turn%favored.length]:living[c.turn%living.length];
  const d=target.d;
  let damage=Math.round(c.enemy.attack*effectiveness(c.enemy.element,d.element));
  const shielded=c.shield>0;
  if(c.shield>0) {
    const absorbed=Math.min(c.shield,damage);
    c.shield-=absorbed;damage-=absorbed;
  }
  d.hp=Math.max(0,d.hp-damage);
  c.counter=c.enemy.interval;
  sfx.enemyHit();
  battle?.counterattack(target.i,c.enemy.element,damage,shielded);
  if(!c.team.some(m=>m.hp>0) && c.mode!=="solo") {
    for(const m of c.team)m.hp=Math.round(m.maxHp*.5);
    showToast("Your dragons regroup with 50% health!");
  }
}

function settleSolo() {
  if(!activeMatch||activeMatch.kind!=="solo"||!combat||activeMatch.pending)return;
  if(combat.ended) {
    finishSoloTrial(true);
  } else if(!combat.team.some(d=>d.hp>0)||activeMatch.movesLeft<=0) {
    finishSoloTrial(false);
  }
}

async function activateDragon(index) {
  sfx.unlock();
  if(!combat||!board||board.busy||board.paused)return false;
  if(document.getElementById("modal-backdrop").classList.contains("open"))return false;
  const d=combat.team[index];
  if(!d)return false;
  if(d.hp<=0){showToast(d.name+" is down!");return false;}
  const def=state.getDragonDef(d.id);
  if(dragonCharge(d)<100) {
    const owned=d.persistent?state.data.dragons[d.id]:null;
    showToast(def.name+": "+def.skill.name+" — match "+ELEMENTS[def.element].gem+"s to charge ("+Math.floor(dragonCharge(d))+"%). "+(owned?owned.stage===3?"":"":""));
    return false;
  }
  const stage=d.persistent?state.data.dragons[d.id].stage:d.stage;
  setDragonCharge(d,0);
  state.save();
  renderActiveDragonStrip();
  const ok=await board.useDragonAbility(def,stage);
  return ok;
}

function useElixir(index=null) {
  if(!combat||board.busy)return;
  const d=index!==null?combat.team[index]:
    [...combat.team].filter(x=>x.hp>0&&dragonCharge(x)<100).sort((a,b)=>dragonCharge(b)-dragonCharge(a))[0];
  if(!d){showToast("Your dragons are already fully charged!");return;}
  if((state.data.boosters.dragonElixir||0)>0) {
    state.data.boosters.dragonElixir--;
  } else if(state.data.crystals>=30) {
    openModal('<h3>Dragon Snack</h3><p class="sub">Buy a Dragon Snack for 30 Aether Crystals and fully charge '+d.name+'?</p><div class="grid-2"><button class="btn btn-ghost" id="elixir-cancel">Cancel</button><button class="btn btn-gold" id="elixir-buy">💎 30 Crystals</button></div>');
    document.getElementById("elixir-cancel").onclick=closeModal;
    document.getElementById("elixir-buy").onclick=()=>{
      if(state.data.crystals<30)return;
      state.data.crystals-=30;
      setDragonCharge(d,100);state.save();closeModal();sfx.evolve();renderAll();
    };
    return;
  } else {
    showToast("Need a Dragon Snack or 30 Aether Crystals.");
    return;
  }
  setDragonCharge(d,100);
  state.save();sfx.evolve();
  showToast(d.name+" is fully charged! Tap the dragon to unleash its ability.");
  renderAll();
}


// ==================== SOLO REALM TRIAL ====================
function startSoloTrial(levelId = null) {
  if (board.busy) { showToast("Wait for the gems to settle."); return; }
  if (activeMatch) { showToast("Finish or exit your current battle first."); return; }
  const id = Number.isInteger(levelId) ? levelId : state.data.campaign.unlocked;
  if (id > state.data.campaign.unlocked) { showToast("Defeat the previous level's boss to unlock this level."); return; }
  if (!state.spendLife()) {
    showToast("Out of Lives! Claim daily refill or watch an ad.");
    openLivesModal();
    return;
  }
  const level=REALM_LEVELS[id-1];
  const art=state.data.equippedArtifactId?ARTIFACTS_CATALOG.find(a=>a.id===state.data.equippedArtifactId):null;
  const extraMove=(art?.extraMove||0)+(state.data.team.includes("earth_orynth")?1:0);
  activeMatch={
    kind:"solo",levelId:id,rival:{name:level.enemies[2].name,dragon:level.enemies[2].name},
    targetScore:level.enemies.reduce((s,e)=>s+e.hp,0),
    movesLeft:level.moves+extraMove,score:0,revived:false,pending:false
  };
  board.initBoard();
  board.paused=false;
  board.heat=state.data.team.includes("fire_kaeldrak")?25:0;
  createCombat("solo",id);
  switchTab("forge");
  renderAll();
  battle?.showBanner("Realm "+level.name+" — "+level.title,"#fbbf24");
}

function finishSoloTrial(won) {
  const m = activeMatch;
  m.pending = true;
  board.paused = true;
  if (!won && !m.revived) {
    // Offer Rewarded Ad Rally!
    openModal(
      `<h3>🛡️ Your dragons need a second chance!</h3>
      <p class="sub">Damage dealt: <strong>${m.score}</strong> / Total enemy health: <strong>${m.targetScore}</strong></p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
        <button class="btn btn-gold btn-block" id="btn-revive-ad">🎬 Watch Ad to Rally: +4 Moves</button>
        <button class="btn btn-ghost btn-block" id="btn-end-loss">Accept Result</button>
      </div>`,
      true
    );
    document.getElementById("btn-revive-ad").onclick = () => {
      showMockRewardedAd("+4 Trial Moves", () => {
        activeMatch.movesLeft = Math.max(activeMatch.movesLeft, 0) + 4;
        activeMatch.revived = true;
        activeMatch.pending = false;
        board.paused = false;
        for (const d of combat.team) d.hp = Math.max(d.hp, Math.round(d.maxHp * .5));
        combat.counter = combat.enemy.interval;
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
  const hpRatio = combat.team.reduce((s,d)=>s+d.hp,0) / combat.team.reduce((s,d)=>s+d.maxHp,0);
  activeMatch = null;
  board.paused = false;
  createCombat("practice");
  const holidayBonus = (liveEvents?.activeOverrides || []).reduce((s, o) => s + (o.bonusTrialCrystals || 0), 0);
  const raidMult = liveEvents?.weekendRaid?.active ? liveEvents.weekendRaid.clubPointMultiplier : 1;

  if (won) {
    sfx.victory();
    state.data.stats.trialsWon += 1;
    state.data.stats.bestTrialScore = Math.max(state.data.stats.bestTrialScore, m.score);
    const level = REALM_LEVELS[m.levelId - 1];
    const stars = hpRatio >= .65 ? 3 : hpRatio >= .35 ? 2 : 1;
    const first = !state.data.campaign.stars[level.id];
    state.data.campaign.stars[level.id] = Math.max(stars, state.data.campaign.stars[level.id] || 0);
    state.data.campaign.unlocked = Math.max(state.data.campaign.unlocked, Math.min(REALM_LEVELS.length, level.id + 1));
    if (first && level.id % 4 === 0) state.data.summonTickets++;
    const crystalGain = (first ? level.crystals : Math.max(15, Math.round(level.crystals * .6))) + holidayBonus;
    const passXp = 55;
    const bossDmg = Math.round(m.score * 0.4);
    const clubPts = 40 * raidMult;
    state.data.crystals += crystalGain;
    state.data.essence += 45;
    state.addPassXp(passXp);
    state.dealClubBossDamage(bossDmg, clubPts);

    openModal(`
      <h3>🏆 Realm Trial Victory!</h3><div style="font-size:30px;text-align:center;color:#fbbf24">${stars} of 3 stars</div>
      <p class="sub">You defeated ${m.rival.name} after dealing <strong>${m.score}</strong> damage!</p>
      <div class="card">
        <div class="row"><span>Aether Crystals</span><strong>+${crystalGain} 💎</strong></div>
        <div class="row"><span>Season Pass XP</span><strong>+${passXp} XP</strong></div>
        <div class="row"><span>Obsidian Moose Boss Dmg</span><strong>-${bossDmg} HP</strong></div>
        <div class="row"><span>Club Points</span><strong>+${clubPts} pts</strong></div>
      </div>
      <div class="grid-2">
        <button class="btn btn-gold" id="btn-double-rew">🎬 2x Crystals</button>
        <button class="btn" id="btn-close-res">Realm Map</button>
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
      switchTab("trials");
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
  board.paused = false;
  board.heat = 0;
  createCombat(isLocal ? "mp_local" : "mp_online", 1);
  syncMultiplayerCombat();
  closeModal();
  switchTab("forge");
  renderAll();
  showToast(
    isLocal
      ? `${payload.localPlayer.name}'s Turn! 10 moves on shared board.`
      : `Multiplayer ${payload.mode === "coop" ? "Co-op Boss Raid" : "Realm Race"} started!`
  );
}

function showLocalHandoffModal(room) {
  const p = room.players[room.turnIndex];
  const prev = room.players.slice(0, room.turnIndex);
  openModal(
    `<h3>📱 Pass &amp; Play Handoff</h3>
    <p class="sub">Hand the phone to <strong>${escapeHtml(p.name)}</strong> ${dragonForPlayer(p,70)} (${escapeHtml(p.dragonName)}) for their 10-move Realm Trial turn!</p>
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
  board.paused = false;
  createCombat("practice");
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
        <span>#${i + 1} ${fr.badge} ${escapeHtml(p.name)} ${p.vip ? "👑" : ""} ${dragonForPlayer(p,32)}</span>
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
  const { def, moodInfo } = state.getActiveDragon();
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

  const evo = state.chargeActiveDragon(xpGain, info.elements.includes(def.element));
  if (evo.evolved) {
    sfx.evolve();
    showToast("🌟 " + def.name + " evolved into " + evo.dragonName + "! Ability upgraded.");
  }
  for (const {owned, def: teammate} of state.getTeam()) {
    if (owned.id === def.id) continue;
    const matched = (info.shardGains[teammate.element] || 0) > 0;
    owned.xp += Math.max(1, Math.round(xpGain * (matched ? .85 : .35)));
    if (matched) owned.mood = Math.min(100, owned.mood + 1);
    const before = owned.stage;
    while (owned.stage < 3 && owned.xp >= teammate.stages[owned.stage].xpReq) owned.stage++;
    if (owned.stage !== before) {
      sfx.evolve();
      showToast("🌟 " + teammate.name + " evolved into " + (owned.stage===3?"an Elder Dragon":"a Drake") + "! Ability upgraded.");
    }
  }

  if (activeMatch) {
    if (info.bonusMove && activeMatch.kind !== "mp_online") activeMatch.movesLeft += info.bonusMove;
    if (info.bonusAbilityMoves && activeMatch.kind !== "mp_online") activeMatch.movesLeft += info.bonusAbilityMoves;
  }
  combatFromMatch(info, scoreMult);
  state.save();

  renderHud();
  renderActiveDragonStrip();
  renderTrialHud();
  updateHeatUI(info.heat, info.overdriveTurns);
}

function onBoardTurnEnd(info) {
  updateHeatUI(info.heat, info.overdriveTurns);
  if (combat && !combat.ended && !(activeMatch && activeMatch.pending)) enemyTurn();
  renderTrialHud();
  if (!activeMatch) return;

  if (activeMatch.kind === "solo") {
    activeMatch.movesLeft -= 1;
    renderTrialHud();
    settleSolo();
  } else if (activeMatch.kind === "mp_local") {
    activeMatch.movesLeft -= 1;
    renderTrialHud();
    if (activeMatch.movesLeft <= 0) mp.finishLocalTurn(activeMatch.score);
    else checkLocalMultiplayerEnd();
  }
}

function onBoardAbilityEnd(info) {
  updateHeatUI(info.heat, info.overdriveTurns);
  renderAll();
  if (activeMatch?.kind === "solo") settleSolo();
  else if (activeMatch?.kind === "mp_local") checkLocalMultiplayerEnd();
}

function checkLocalMultiplayerEnd() {
  if (!activeMatch || activeMatch.kind !== "mp_local") return;
  const room=mp.room;
  if (!room || room.status !== "playing") return;
  const reached=activeMatch.mode==="race"
    ? activeMatch.score>=3000
    : room.players.reduce((s,p)=>s+p.score,0)>=room.coopTarget;
  if(reached) {
    if(activeMatch.mode==="coop") {
      room.status="finished";
      mp.emit();
      mp.cb.onMatchEnd?.(mp.buildResults());
    } else mp.finishLocalTurn(activeMatch.score);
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

  document.getElementById("cnt-boost-elixir").textContent = "x" + (state.data.boosters.dragonElixir || 0);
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

function renderActiveDragonStrip() {
  const el=document.getElementById("active-dragon-strip");
  if(!el||!combat)return;
  el.innerHTML=combat.team.map((d,i)=>{
    const def=state.getDragonDef(d.id);
    const charge=dragonCharge(d);
    const color=ELEMENTS[d.element].color;
    return '<button class="ability-chip '+(charge>=100&&d.hp>0?'ready':'')+'" data-dragon-ability="'+i+'" style="--el:'+color+'" title="'+def.skill.name+'">' +
      '<strong>'+d.name+'</strong><span>'+(d.hp<=0?"Down":charge>=100?def.skill.name:Math.floor(charge)+"%")+'</span></button>';
  }).join("") + '<button class="ability-chip feed-chip" id="btn-feed-quick" title="Feed team leader 25 Forge Dust">✨ Feed</button>';
  el.querySelectorAll("[data-dragon-ability]").forEach(b=>b.onclick=()=>activateDragon(Number(b.dataset.dragonAbility)));
  document.getElementById("btn-feed-quick").onclick=()=>{
    const {owned,def}=state.getActiveDragon();
    if(state.feedDragon(owned.id)){
      sfx.match(3);
      showToast("Fed "+def.name+"! Mood & XP boosted.");
      renderAll();
    }else showToast("Need 25 Forge Dust to feed dragon.");
  };
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function dragonForPlayer(p, size=34) {
  const safe = {...p, dragonId: DRAGONS_CATALOG.some(d=>d.id===p.dragonId) ? p.dragonId : dragonByName(p.dragonName).id};
  const fr=COSMETICS_CATALOG.frames.find(f=>f.id===p.frame)||COSMETICS_CATALOG.frames[0];
  const aura=COSMETICS_CATALOG.auras.find(a=>a.id===p.aura);
  const looks=COSMETICS_CATALOG.looks.some(l=>l.id===p.look)?p.look:"look_natural";
  safe.frameColor=fr.border;
  safe.auraColor=aura && aura.id!=="aura_none"?aura.color:"";
  safe.look=looks;
  return playerDragon(safe,size);
}

function renderTrialHud() {
  const hud=document.getElementById("trial-hud");
  const quick=document.getElementById("quick-actions");
  if(quick)quick.style.display=activeMatch?"none":"grid";
  if(!activeMatch) {
    hud.classList.remove("show");
    return;
  }
  hud.classList.add("show");
  const modeLbl=document.getElementById("trial-mode-label");
  const counterEl=document.getElementById("trial-counter");
  const scoreEl=document.getElementById("trial-score-label");
  const targetEl=document.getElementById("trial-target-label");
  const barsEl=document.getElementById("mp-live-bars");
  const reviveBtn=document.getElementById("btn-mp-revive");
  scoreEl.textContent=activeMatch.score+" dmg";
  targetEl.textContent="";
  barsEl.innerHTML="";
  reviveBtn.style.display="none";

  if(activeMatch.kind==="solo") {
    modeLbl.textContent="⚔️ "+combat.level.name+" • Wave "+(combat.wave+1)+"/3";
    counterEl.textContent=activeMatch.movesLeft+" moves";
  } else if(activeMatch.kind==="mp_online"&&mpRoomView) {
    modeLbl.textContent=mpRoomView.mode==="coop"?"🛡️ Co-op Boss":"🏁 Dragon Race";
    counterEl.textContent="⏱️ "+mpRoomView.timeLeft+"s";
    targetEl.textContent=mpRoomView.mode==="coop" ? "Team "+mpRoomView.players.reduce((s,p)=>s+p.score,0)+"/"+mpRoomView.coopTarget : "First to 3000";
    barsEl.innerHTML=[...mpRoomView.players].sort((a,b)=>b.score-a.score).map((p,idx)=>{
      const fr=COSMETICS_CATALOG.frames.find(f=>f.id===p.frame)||COSMETICS_CATALOG.frames[0];
      return '<div class="mp-live-row" style="border-color:'+fr.border+'" title="'+escapeHtml(p.name)+": "+p.score+'">'+
        dragonForPlayer(p,22)+'<span>'+escapeHtml(p.name)+'<b>'+p.score+'</b></span></div>';
    }).join("");
    const fallen=combat && combat.team.some(d=>d.hp<d.maxHp*.5);
    if(fallen&&!activeMatch.revived) {
      reviveBtn.style.display="inline-flex";
      reviveBtn.textContent="🎬 Rally";
    }
  } else if(activeMatch.kind==="mp_local"&&mpRoomView) {
    modeLbl.textContent="📱 "+activeMatch.localPlayer.name;
    counterEl.textContent=activeMatch.movesLeft+" moves";
    targetEl.textContent="Player "+(mpRoomView.turnIndex+1)+"/"+mpRoomView.players.length;
  }
}

// ==================== TAB 2: DRAGONS, SUMMON, ARTIFACTS, EXPEDITIONS ====================
function renderDragonsTab() {
  const wrap = document.getElementById("dragons-content");
  const sub = subTabs.dragons;

  if (sub === "roster") {
    const ownedList = Object.values(state.data.dragons);
    wrap.innerHTML = ownedList
      .map((s) => {
        const def = state.getDragonDef(s.id);
        const st = def.stages[s.stage - 1];
        const next = def.stages[s.stage];
        const mood = state.getMoodInfo(s.mood);
        const isActive = state.data.activeDragonId === s.id;
        const onExp = Boolean(state.data.expeditions[s.id]);
        return '<div class="list-item" style="border-color:'+ELEMENTS[def.element].color+'55">' +
          '<div class="dragon-card">' + dragonPortrait(def.id,s.stage,92,state.data.cosmetics.equipped.look) +
          '<div><strong>'+st.name+'</strong> <span class="badge">'+def.rarity+'</span>' +
          '<div style="font-size:11px;color:'+ELEMENTS[def.element].color+';margin-top:3px">'+def.title+' • '+ELEMENTS[def.element].name+' • Power ⚡'+state.getDragonPower(s.id)+'</div>' +
          '<div style="font-size:11px;color:'+mood.color+';margin-top:3px">Dragon mood: '+mood.icon+' '+mood.label+' ('+s.mood+'%)</div>' +
          '<div style="font-size:11px;color:#94a3b8;margin-top:3px">XP: '+s.xp+(next?'/'+next.xpReq:' (MAX evolution)')+' • Ability charge '+Math.floor(s.charge||0)+'%</div>' +
          '<div class="evolution-track">'+def.stages.map((x,k)=>'<span class="'+(k===s.stage-1?'current':'')+'">'+x.label+'</span>').join(' → ')+'</div></div></div>' +
          '<div class="dragon-ability"><strong style="color:'+ELEMENTS[def.element].color+'">'+def.skill.name+' — Level '+s.stage+'</strong><br>'+describeAbility(def,s.stage) +
          '<br><span style="color:#94a3b8">Charged by matching '+ELEMENTS[def.element].gem+'s. Strong against '+ELEMENTS[STRONG_AGAINST[def.element]].name+'.</span>'+
          def.skill.values.map((v,k)=>'Lv'+(k+1)+': '+v).join(' · ')+'</span>'+
          (next?'<br><span style="color:#fde68a">Next evolution: '+describeAbility(def,s.stage+1)+'</span>':'')+'</div>' +
          '<div class="row" style="margin-top:8px;flex-wrap:wrap">' +
          '<button class="btn '+(isActive?'btn-gold':'btn-ghost')+' btn-sm" data-equip-dragon="'+s.id+'" '+(onExp?'disabled':'')+'>'+(isActive?'✅ Leader':onExp?'On Expedition':'Make Leader')+'</button>' +
          '<button class="btn btn-ghost btn-sm" data-team-dragon="'+s.id+'" '+(onExp?'disabled':'')+'>'+(state.data.team.includes(s.id)?'Remove from Team':'Add to Team')+'</button>' +
          '<button class="btn btn-ghost btn-sm" data-feed-dragon="'+s.id+'">✨ Feed (25)</button>' +
          (next?'<button class="btn btn-sm" data-evolve-dragon="'+s.id+'">💎 Evolve → '+next.label+' (60)</button>':'<span class="badge badge-gold">ELDER DRAGON</span>') +
          '</div></div>';
      })
      .join("");

    wrap.insertAdjacentHTML("afterbegin", '<div class="card"><div class="card-title">🛡️ Battle Team ('+state.data.team.length+'/3)</div><div class="team-summary">'+
      state.getTeam().map(({owned,def})=>'<div>'+dragonPortrait(def.id,owned.stage,64,state.data.cosmetics.equipped.look)+'<br>'+def.name+'</div>').join("")+
      '</div><p class="sub" style="margin:6px 0 0">Bring up to 3 dragons into battle. Choose elements that counter the enemies on the Realm Map.</p></div>');
    wrap.querySelectorAll("[data-team-dragon]").forEach(b => {
      b.onclick=()=>{
        if(activeMatch||board.busy){showToast("Change your team between battles.");return;}
        const result=state.toggleTeam(b.dataset.teamDragon);
        if(!result.ok)showToast(result.reason);
        else {sfx.click();createCombat("practice");}
        renderAll();
      };
    });
    wrap.querySelectorAll("[data-equip-dragon]").forEach((b) => {
      b.onclick = () => {
        if(activeMatch||board.busy){showToast("Change your team between battles.");return;}
        state.setLeader(b.dataset.equipDragon);
        createCombat("practice");
        board.setConfig({ activeDragonElement: state.getActiveDragon().def.element });
        sfx.click();
        renderAll();
      };
    });
    wrap.querySelectorAll("[data-feed-dragon]").forEach((b) => {
      b.onclick = () => {
        if (state.feedDragon(b.dataset.feedDragon)) {
          sfx.match(3);
          showToast("Dragon fed! Mood & XP up.");
          renderAll();
        } else showToast("Need 25 Forge Dust.");
      };
    });
    wrap.querySelectorAll("[data-evolve-dragon]").forEach((b) => {
      b.onclick = () => {
        if (state.speedEvolveDragon(b.dataset.evolveDragon, 60)) {
          sfx.evolve();
          showToast("Dragon evolved!");
          renderAll();
        } else showToast("Need 60 Aether Crystals.");
      };
    });
  } else if (sub === "summon") {
    const ownedCount = Object.keys(state.data.dragons).length;
    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">🐉 Dragon Eggs <span class="badge badge-gold">🎟️ ${state.data.summonTickets} Tickets</span></div>
        <p class="sub">Hatch unique elemental Dragon Eggs. Each dragon grows from Hatchling to Drake to Elder Dragon, upgrading its ability! Duplicates grant +65 Dragon XP &amp; +50 Forge Dust.</p>
        <div class="egg-roster"><div class="dragon-egg"></div><div class="dragon-egg" style="animation-delay:.4s"></div><div class="dragon-egg" style="animation-delay:.8s"></div></div>
        <div class="grid-2">
          <button class="btn btn-gold" id="btn-summon-ticket" ${state.data.summonTickets > 0 ? "" : "disabled"}>🎟️ Hatch Dragon Egg</button>
          <button class="btn" id="btn-summon-gem">💎 Dragon Egg (80)</button>
        </div>
      </div>
      <div class="card">
        <div class="card-title">🏰 Dragon Lair (${ownedCount}/${DRAGONS_CATALOG.length})</div>
        <p class="sub">Permanent Trial Power Bonus: <strong style="color:#4ade80;">+${Math.round(state.getCollectionPowerBonus() * 100)}%</strong></p>
        ${COLLECTION_MILESTONES.map((m) => {
          const unlocked = ownedCount >= m.count;
          const claimed = state.data.collectionClaimed.includes(m.count);
          return `<div class="row" style="margin-bottom:6px;font-size:12px;">
            <span>${m.count} Dragons — ${m.label} (${m.bonusText})</span>
            <button class="btn btn-sm ${claimed ? "btn-ghost" : "btn-gold"}" data-claim-col="${m.count}" ${unlocked && !claimed ? "" : "disabled"}>
              ${claimed ? "Claimed" : `+${m.rewardCrystals} 💎`}
            </button>
          </div>`;
        }).join("")}
      </div>
      <div class="grid-2">
        ${DRAGONS_CATALOG.map((s) => {
          const has = Boolean(state.data.dragons[s.id]);
          return `<div class="list-item" style="opacity:${has ? 1 : 0.45};margin-bottom:0;">
            <div>${dragonPortrait(s.id, has ? state.data.dragons[s.id].stage : 1, 88, has ? state.data.cosmetics.equipped.look : "look_natural")}</div>
            <strong style="font-size:13px;">${s.name}</strong>
            <div style="font-size:10px;color:#94a3b8;">${s.exclusive ? "Founder's Pack exclusive" : s.rarity} • ${ELEMENTS[s.element].name}</div><div style="font-size:11px;color:${ELEMENTS[s.element].color};margin-top:3px">${s.skill.name}</div>
          </div>`;
        }).join("")}
      </div>
    `;
    const doSummon = (useTicket) => {
      const res = state.summonDragon(useTicket);
      if (!res) {
        showToast(useTicket ? "No tickets left." : "Need 80 Aether Crystals.");
        return;
      }
      sfx.evolve();
      openModal(`
        <div style="text-align:center;">
          <span class="badge badge-gold">${res.dragon.rarity.toUpperCase()}</span>
          <div style="margin:10px 0;">${dragonPortrait(res.dragon.id, 1, 160, state.data.cosmetics.equipped.look)}</div>
          <h3>${res.dragon.name} — ${res.dragon.title}</h3>
          <p class="sub">${res.isNew ? "Your Dragon Egg hatched! A new dragon joined your Dragon Lair!" : "Duplicate converted to +65 Dragon XP & +50 Forge Dust!"}</p>
          <p style="font-size:12px;color:#c084fc;">${res.dragon.skill.name}: ${describeAbility(res.dragon,1)}</p>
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
            <button class="btn btn-sm" data-craft-art="${a.id}">${lvl > 0 ? "Upgrade" : "Forge Tool"}</button>
            ${lvl > 0 ? `<button class="btn btn-sm ${eq ? "btn-gold" : "btn-ghost"}" data-equip-art="${a.id}">${eq ? "✅ Equipped" : "Equip"}</button>` : ""}
          </div>
        </div>`;
      }).join("")}
    `;
    wrap.querySelectorAll("[data-craft-art]").forEach((b) => {
      b.onclick = () => {
        if (state.craftOrUpgradeArtifact(b.dataset.craftArt)) {
          sfx.forge();
          showToast("Forge Tool crafted!");
          renderAll();
        } else showToast("Not enough Shards or Forge Dust yet—match more gems!");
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
    const idleDragons = Object.values(state.data.dragons).filter((s) => !state.data.team.includes(s.id));
    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">🧭 Offline Dragon Expeditions</div>
        <p class="sub">Send idle dragons into the Realms to gather Forge Dust, Shards &amp; XP while you're away! Speed up anytime with a rewarded ad.</p>
      </div>
      ${
        idleDragons.length === 0
          ? `<div class="card"><p class="sub">Hatch another dragon in <strong>Dragon Eggs</strong> so you have an idle dragon to send on expeditions!</p></div>`
          : idleDragons
              .map((s) => {
                const def = state.getDragonDef(s.id);
                const active = state.data.expeditions[s.id];
                if (active) {
                  const leftSec = Math.max(0, Math.ceil((active.endsAt - Date.now()) / 1000));
                  const done = leftSec <= 0;
                  return `<div class="list-item">
                    <div class="row">
                      <strong>${dragonPortrait(def.id, s.stage, 48, state.data.cosmetics.equipped.look)} ${def.name}</strong>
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
                  <strong>${dragonPortrait(def.id, s.stage, 48, state.data.cosmetics.equipped.look)} ${def.name} (Idle)</strong>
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
          showToast("Dragon departed on expedition!");
          renderAll();
        }
      };
    });
    wrap.querySelectorAll("[data-claim-exp]").forEach((b) => {
      b.onclick = () => {
        const exp = state.claimExpedition(b.dataset.claimExp, false);
        if (exp) {
          sfx.evolve();
          showToast(`Expedition complete! +${exp.essence} Forge Dust, +${exp.shards} Shards!`);
          renderAll();
        }
      };
    });
    wrap.querySelectorAll("[data-ad-exp]").forEach((b) => {
      b.onclick = () => {
        showMockRewardedAd("Instant Expedition Loot", () => {
          const exp = state.claimExpedition(b.dataset.adExp, true);
          if (exp) {
            showToast(`Instant Loot! +${exp.essence} Forge Dust, +${exp.shards} Shards!`);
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
  const typedCode = document.getElementById("inp-room-code")?.value || "";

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
                  <option value="race" ${mpRoomView.mode === "race" ? "selected" : ""}>🏁 Dragon Race</option>
                  <option value="coop" ${mpRoomView.mode === "coop" ? "selected" : ""}>🛡️ Co-op Boss Raid</option>
                </select>
              </div>`
            : `<p class="sub">Mode: <strong>${mpRoomView.mode === "coop" ? "Co-op Boss Raid" : "Dragon Race"}</strong> • Waiting for host to start...</p>`
        }
        <div style="margin-bottom:10px;">
          ${mpRoomView.players
            .map((p) => {
              const fr = COSMETICS_CATALOG.frames.find((f) => f.id === p.frame) || COSMETICS_CATALOG.frames[0];
              return `<div class="list-item row" style="border-left:3px solid ${fr.border};margin-bottom:6px;">
                <span>${fr.badge} <strong>${escapeHtml(p.name)}</strong> ${p.vip ? "👑" : ""} ${p.isHost ? "(Host)" : p.isAI ? "(AI)" : ""}</span>
                <span class="mp-player-art">${(Array.isArray(p.team)&&p.team.length?p.team:[{id:p.dragonId,stage:p.dragonStage}]).slice(0,3).map(d=>dragonForPlayer({...p,dragonId:d.id,dragonStage:d.stage},34)).join('')}</span>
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
    ${realmMapHtml()}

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
      <p class="sub">No internet or playing together in person? Pass the phone for 10-move turns on the exact same seeded gem board!</p>
      <div class="grid-2" style="margin-bottom:8px;">
        <select id="sel-local-count">
          <option value="2">2 Players</option>
          <option value="3" selected>3 Players</option>
          <option value="4">4 Players</option>
          <option value="5">5 Players</option>
        </select>
        <select id="sel-local-mode">
          <option value="race">🏁 Dragon Race</option>
          <option value="coop">🛡️ Co-op Raid</option>
        </select>
      </div>
      <button class="btn btn-ghost btn-block" id="btn-local-start">Start Pass-and-Play (1 ❤️)</button>
    </div>
  `;

  document.getElementById("btn-solo-start").onclick = () => startSoloTrial();
  wrap.querySelectorAll("[data-level]").forEach(b=>{
    b.onclick=()=>showLevelDetails(Number(b.dataset.level));
  });
  const restoredCode = document.getElementById("inp-room-code");
  if (restoredCode && typedCode) restoredCode.value = typedCode;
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
        <div style="float:right">${dragonPortrait(state.getActiveDragon().def.id,state.getActiveDragon().owned.stage,76,"look_eternal_vip")}</div><p class="sub">${vip.desc}</p><div style="clear:both"></div>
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
              <div style="float:right">${dragonPortrait("fire_kaeldrak",2,76)}</div><p class="sub">${fp.desc}</p><div style="clear:both"></div>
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
            return `<div class="row cosmetic-preview" style="margin-bottom:7px;font-size:12px;">
              <div>
                ${catKey === "looks" ? dragonPortrait(state.getActiveDragon().def.id, state.getActiveDragon().owned.stage, 62, item.id) : ""}<div><strong>${item.badge ? item.badge + " " : ""}${item.name}</strong>
                <div style="font-size:10px;color:#94a3b8;">${item.desc || "Visible in Leaderboards &amp; Multiplayer"}</div></div>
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
      renderCat("🐉 Dragon Scales & Looks", "looks", "look") +
      renderCat("⚒️ Forge Skins", "skins", "skin") +
      renderCat("✨ Dragon Sparkles", "auras", "aura") +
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
        dragon: state.getActiveDragon().def.name,
        stage: state.getActiveDragon().owned.stage,
        frame: state.data.cosmetics.equipped.frame,
        aura: state.data.cosmetics.equipped.aura,
        look: state.data.cosmetics.equipped.look,
        vip: state.data.shop.vipActive,
        score: state.data.stats.bestTrialScore
      }
    ].sort((a, b) => b.score - a.score);

    wrap.innerHTML = `
      <div class="card">
        <div class="card-title">🛡️ Club: ${state.data.club.name} <span class="badge badge-gold">${state.data.club.points} pts</span></div>
        <div style="font-size:12px;margin-bottom:4px;">Co-op Club Boss: <strong>The Obsidian Moose</strong> (${state.data.club.bossHp}/${state.data.club.bossMaxHp} HP)</div>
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
              <span style="display:flex;align-items:center;gap:5px">#${i + 1} ${fr.badge} ${dragonForPlayer({dragonName:r.dragon,dragonStage:r.stage,frame:r.frame,aura:r.aura,look:r.look},36)} <span>${escapeHtml(r.name)} ${r.vip ? "👑" : ""}<br><small style="color:#94a3b8;">${r.dragon} • ${["Hatchling","Drake","Elder Dragon"][r.stage-1]}</small></span></span>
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

function elementCycleHtml() {
  const cycle=["fire","nature","earth","storm","water","fire"];
  return cycle.map(e=>'<b style="color:'+ELEMENTS[e].color+'">'+ELEMENTS[e].name+'</b>').join('<span>›</span>');
}

function showElementHelp() {
  openModal('<h3>Elemental Advantages</h3><div class="element-help">'+elementCycleHtml()+'</div>' +
    '<p class="sub" style="margin-top:10px">Each element beats the next one: 1.5× damage. Attacking against the cycle deals only 0.7×. Aether is strong against other Aether enemies and neutral against the rest.</p>' +
    '<p class="sub">Enemies attack when their turn counter reaches zero. They prefer dragons that are weak to their element. Frost abilities delay enemy attacks, Earth abilities shield your team, and Nature abilities heal it.</p>' +
    '<p class="sub">Match a dragon’s element to charge its ability. Tap the dragon when its meter is full. Abilities do not consume a move. Select a gem first to choose where the ability lands.</p>' +
    '<p class="sub">Gems: Fire, Leaf, Water, Rock, Lightning and Star. Match 4 to make a Line Gem, which clears a row or column. Match 5 to make a Star Burst.</p><button class="btn btn-block" id="element-help-close">Got it</button>');
  document.getElementById("element-help-close").onclick=closeModal;
}

function realmMapHtml() {
  return '<div class="card"><div class="card-title">🗺️ Realm Map <span class="badge badge-fire">Each trial costs 1 ❤️</span></div>' +
    '<p class="sub">Fight through two enemy waves, then defeat the level boss. Win to unlock the next level.</p>' +
    '<div class="element-help">'+elementCycleHtml()+'</div>' +
    '<button class="btn btn-fire btn-block" id="btn-solo-start" style="margin-top:10px">Continue Realm '+REALM_LEVELS[state.data.campaign.unlocked-1].name+' (1 ❤️)</button></div>' +
    '<div class="card"><div class="card-title">🐉 Your Battle Team</div><div class="team-summary">'+
    state.getTeam().map(({owned,def})=>'<div>'+dragonPortrait(def.id,owned.stage,55,state.data.cosmetics.equipped.look)+'<br>'+def.name+'</div>').join("")+
    '</div></div>' +
    REALMS.map((realm,ri)=>'<div class="realm-map" style="--realm:'+realm.color+';--realm-bg:'+realm.bg+'"><div class="card-title" style="color:'+realm.color+'">'+realm.name+'</div><div class="realm-path">'+
      REALM_LEVELS.filter(l=>l.realm===ri).map(l=>{
        const locked=l.id>state.data.campaign.unlocked;
        const current=l.id===state.data.campaign.unlocked&&!state.data.campaign.stars[l.id];
        const stars=state.data.campaign.stars[l.id]||0;
        const boss=l.enemies[2];
        return '<button class="realm-node '+(locked?'locked ':current?'current ':'')+'" data-level="'+l.id+'" '+(locked?'disabled':'')+'>' +
          '<span class="realm-number">'+(locked?'🔒':l.name)+'</span><span class="node-text"><strong>'+l.title+'</strong><small>Boss: '+boss.name+' • <span style="color:'+ELEMENTS[boss.element].color+'">'+ELEMENTS[boss.element].name+'</span></small></span>' +
          '<span style="color:#fbbf24;font-size:12px;white-space:nowrap">'+('★'.repeat(stars)+'☆'.repeat(3-stars))+'</span></button>';
      }).join("")+'</div></div>').join("") +
    '<div id="async-dragon-duel"></div>';
}

function showLevelDetails(id) {
  const l=REALM_LEVELS[id-1];
  openModal('<span class="badge">'+REALMS[l.realm].name+' • '+l.name+'</span><h3 style="margin-top:8px">'+l.title+'</h3>'+
    '<p class="sub">Defeat 3 waves in '+l.moves+' moves. First clear: '+l.crystals+' crystals.</p>'+
    '<div class="card">'+l.enemies.map((e,i)=>'<div class="row" style="padding:7px 0"><span>'+(i+1)+'. '+(e.boss?'👑 ':'')+e.name+'<br><small style="color:'+ELEMENTS[e.element].color+'">'+ELEMENTS[e.element].name+' — use <span style="color:'+ELEMENTS[weaknessOf(e.element)].color+'">'+ELEMENTS[weaknessOf(e.element)].name+'</span></small></span><strong>'+e.hp+' HP</strong></div>').join("")+'</div>'+
    '<div class="grid-2"><button class="btn btn-ghost" id="level-cancel">Back</button><button class="btn btn-fire" id="level-start">Fight (1 ❤️)</button></div>');
  document.getElementById("level-cancel").onclick=closeModal;
  document.getElementById("level-start").onclick=()=>{closeModal();startSoloTrial(id);};
}

// ==================== NAVIGATION & BOOT ====================

function syncSubtabs() {
  for(const group of ["dragons","pass","shop"]) {
    document.querySelectorAll("#"+group+"-subtabs .subtab").forEach(x=>x.classList.toggle("active",x.dataset.sub===subTabs[group]));
  }
}

function fitBoard() {
  if(!board||currentTab!=="forge")return;
  const shell=document.getElementById("board-shell");
  const nav=document.querySelector(".bottom-nav");
  const controls=document.querySelector(".combat-controls");
  const heat=document.querySelector(".heat-row");
  shell.style.width="100%";
  const canvas=document.getElementById("forge-canvas");
  const top=shell.getBoundingClientRect().top+window.scrollY;
  const available=window.innerHeight-nav.getBoundingClientRect().height-top-controls.offsetHeight-32;
  const maxWidth=shell.parentElement.clientWidth-10;
  const height=Math.min(maxWidth*6/7,Math.max(220,available));
  canvas.style.height=height+"px";
  board.resize();
  battle?.resize();
}

function switchTab(tab) {
  currentTab = tab;
  document.documentElement.dataset.tab=tab;
  syncSubtabs();
  window.scrollTo(0,0);
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.getElementById(`tab-${tab}`).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "forge" && board) {
    setTimeout(() => fitBoard(), 20);
  }
  renderActiveTab();
}

function renderActiveTab() {
  if (currentTab === "dragons") renderDragonsTab();
  else if (currentTab === "trials") renderTrialsTab();
  else if (currentTab === "pass") renderPassTab();
  else if (currentTab === "shop") renderShopTab();
}

function renderAll() {
  renderHud();
  renderEventBanner();
  renderActiveDragonStrip();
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
    onTurnEnd: onBoardTurnEnd,
    onAbilityEnd: onBoardAbilityEnd
  });
  createCombat("practice");
  battle = new BattleScene(document.getElementById("battle-canvas"), getBattleView, activateDragon);
  document.getElementById("nav-dragon").innerHTML=dragonPortrait("fire_pyrax",2,23);
  document.getElementById("element-cycle").innerHTML=elementCycleHtml()+'<span style="margin-left:4px">ⓘ</span>';
  document.getElementById("element-cycle").onclick=showElementHelp;
  document.getElementById("btn-boost-elixir").onclick=()=>useElixir();
  document.getElementById("btn-feed-main").onclick=()=>document.getElementById("btn-feed-quick").click();
  board.setConfig({
    trailId: state.data.cosmetics.equipped.trail,
    boostedElement: liveEvents?.weeklySurge?.element || null,
    activeDragonElement: state.getActiveDragon().def.element
  });

  preloadSprites();
  window.addEventListener("aether-art-ready", () => renderAll());

  // Expose debug handle for automated verification
  window.__AETHER_FORGE__ = {
    state, board, mp, battle, getLiveEvents: () => liveEvents,
    getCombat: () => combat, getBattleView, activateDragon, startSoloTrial,
    switchTab, useElixir, enemyTurn, createCombat, renderAll
  };

  // Wire HUD & Nav
  document.getElementById("hud-lives").onclick = openLivesModal;
  document.getElementById("hud-crystals").onclick = () => {
    subTabs.shop = "shop";
    switchTab("shop");
  };
  document.getElementById("hud-essence").onclick = () => {
    subTabs.dragons = "artifacts";
    switchTab("dragons");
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
  for (const group of ["dragons", "pass", "shop"]) {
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
    } else showToast("Out of Star Burst Shuffle!");
  };

  document.getElementById("btn-quick-trial").onclick = () => switchTab("trials");
  document.getElementById("btn-quick-mp").onclick = () => switchTab("trials");
  document.getElementById("btn-leave-trial").onclick = () => {
    activeMatch = null;
    mp.disconnect();
    board.initBoard();
    board.paused=false;
    createCombat("practice");
    renderAll();
    showToast("Returned to Free Forge.");
  };
  document.getElementById("btn-mp-revive").onclick = () => {
    showMockRewardedAd("Dragon Rally + 250 Damage", () => {
      if (activeMatch) {
        for(const d of combat.team)d.hp=d.maxHp;
        activeMatch.score += 250;
        activeMatch.revived = true;
        mp.reportMyScore(activeMatch.score, true);
        syncMultiplayerCombat();
        renderTrialHud();
      }
    });
  };

  window.addEventListener("resize", fitBoard);
  document.documentElement.dataset.tab = currentTab;
  setTimeout(fitBoard,30);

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
