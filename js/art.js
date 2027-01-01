// Original canvas-drawn dragons, enemies, and cartoon gems.
import { ELEMENTS, DRAGONS_CATALOG, DRAGON_LOOKS } from "./dragons.js";

const cache = new Map();
function path(ctx, d) { ctx.fill(new Path2D(d)); }
function stroke(ctx, d, color, width = 2) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.stroke(new Path2D(d));
}
function oval(ctx, x, y, rx, ry, color, rot = 0) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
}
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => {
    const out = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
    return Math.max(0, Math.min(255, Math.round(out)));
  });
  return "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
}

export function dragonByName(name) {
  return DRAGONS_CATALOG.find(d => d.name === name) || DRAGONS_CATALOG[0];
}

function drawDragonProcedural(ctx, x, y, size, opts = {}) {
  const def = typeof opts.id === "string"
    ? DRAGONS_CATALOG.find(d => d.id === opts.id) || DRAGONS_CATALOG[0]
    : DRAGONS_CATALOG[0];
  const stage = opts.stage || 1;
  const t = opts.time || 0;
  const look = DRAGON_LOOKS.find(l => l.id === opts.look) || DRAGON_LOOKS[0];
  const base = look.color || ELEMENTS[def.element].color;
  const dark = shade(base, -0.55);
  const mid = shade(base, -0.25);
  const light = shade(base, 0.45);
  const accent = look.accent || ELEMENTS[def.element].color;
  const el = def.element;
  const flap = Math.sin(t * 3.2 + (opts.phase || 0));
  const stageScale = [0.82, 0.92, 1][stage - 1] || 1;

  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2.2 + (opts.phase || 0)) * size * 0.025);
  const sc = size / 100 * stageScale;
  ctx.scale(opts.flip ? -sc : sc, sc);
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;

  // Elemental halo
  const halo = ctx.createRadialGradient(0, 0, 5, 0, 0, 58);
  halo.addColorStop(0, (opts.aura || ELEMENTS[def.element].color) + "66");
  halo.addColorStop(1, "#00000000");
  ctx.fillStyle = halo; ctx.fillRect(-60, -60, 120, 120);

  function wing(back) {
    ctx.save();
    ctx.translate(back ? 3 : -5, back ? -5 : -2);
    const ws = (stage === 1 ? 0.68 : stage === 2 ? 0.88 : 1.08) * (back ? 0.85 : 1);
    ctx.scale(ws, ws);
    ctx.rotate((back ? 0.38 : -0.08) + flap * 0.16);
    const membrane = back ? dark : mid;
    ctx.shadowColor = ELEMENTS[def.element].color;
    ctx.shadowBlur = back ? 2 : 8;
    ctx.fillStyle = membrane;

    if (el === "nature") {
      const leaves = [
        "M0 3 Q-18 -42 -43 -44 Q-43 -19 -17 -3 Z",
        "M0 4 Q-36 -25 -52 -19 Q-43 1 -8 10 Z",
        "M0 5 Q-35 -5 -44 8 Q-25 21 0 12 Z",
        "M0 2 Q-5 -43 -18 -52 Q-30 -28 -6 4 Z"
      ];
      leaves.forEach((d, i) => { ctx.fillStyle = i % 2 ? shade(membrane, .16) : membrane; path(ctx, d); });
      ctx.shadowBlur = 0;
      stroke(ctx, "M0 4 L-43 -44 M0 4 L-50 -19 M0 7 L-42 8 M0 2 L-18 -49", light, 1.5);
    } else if (el === "water") {
      path(ctx, "M2 5 C-8 -30 -19 -49 -34 -43 C-49 -37 -55 -19 -49 -9 C-55 3 -44 17 -31 13 C-18 22 -7 15 2 5Z");
      ctx.shadowBlur = 0;
      stroke(ctx, "M0 5 Q-13 -25 -34 -41 M0 5 Q-27 -18 -51 -17 M0 5 Q-25 0 -47 5 M0 6 L-31 13", light, 1.6);
      oval(ctx, -30, -20, 3, 3, accent);
      oval(ctx, -37, -4, 2.3, 2.3, accent);
    } else if (el === "earth") {
      path(ctx, "M2 8 L-15 -21 L-21 -49 L-31 -30 L-48 -39 L-42 -17 L-56 -12 L-40 1 L-45 13 L-17 10 Z");
      ctx.shadowBlur = 0;
      ctx.fillStyle = shade(membrane, .22);
      path(ctx, "M-2 4 L-21 -49 L-25 -10Z M-2 5 L-48 -39 L-30 2Z");
      stroke(ctx, "M2 8 L-15 -21 L-21 -49 M-15 -21 L-48 -39 M-15 -21 L-56 -12", light, 1.8);
    } else if (el === "storm") {
      path(ctx, "M2 7 L-9 -22 L-39 -51 L-29 -29 L-55 -34 L-37 -17 L-57 -10 L-32 -2 L-43 12 L-12 8Z");
      ctx.shadowBlur = 0;
      stroke(ctx, "M2 6 L-13 -14 L-10 -22 L-39 -49 M-13 -14 L-52 -33 M-8 -5 L-53 -10", "#fffbd0", 1.7);
    } else if (el === "aether") {
      path(ctx, "M0 3 C-12 -22 -25 -53 -43 -43 C-59 -33 -43 -9 -12 2 C-43 0 -54 20 -39 28 C-24 34 -8 16 0 3Z");
      ctx.shadowBlur = 0;
      stroke(ctx, "M0 3 C-12 -22 -25 -53 -43 -43 C-59 -33 -43 -9 -12 2 C-43 0 -54 20 -39 28 C-24 34 -8 16 0 3Z", light, 1.5);
      oval(ctx, -35, -30, 5, 5, accent);
      oval(ctx, -35, -30, 2, 2, "#ffffff");
      oval(ctx, -34, 16, 3.5, 3.5, light);
    } else {
      path(ctx, "M2 8 C-8 -15 -19 -34 -45 -45 L-39 -30 C-53 -33 -51 -18 -54 -9 Q-39 -13 -35 0 Q-24 -7 -17 12 Q-7 4 2 8Z");
      ctx.shadowBlur = 0;
      stroke(ctx, "M2 8 L-20 -24 L-45 -45 M-20 -24 L-52 -10 M-20 -24 L-35 0 M-10 -8 L-17 11", light, 2);
    }
    ctx.restore();
  }

  wing(true);

  // Tail with elemental tip
  ctx.fillStyle = mid;
  path(ctx, "M-5 12 C-25 30 -43 25 -47 5 C-48 -2 -44 -7 -42 -10 C-42 9 -32 15 -12 2Z");
  ctx.fillStyle = base;
  path(ctx, el === "storm" ? "M-43 -19 L-36 -7 L-42 -6 L-38 3 L-51 -5 L-44 -7Z"
    : el === "water" ? "M-42 -7 Q-55 -12 -51 -22 Q-44 -17 -42 -13 Q-36 -22 -32 -20 Q-34 -9 -42 -7Z"
    : "M-43 -20 L-35 -8 L-43 1 L-52 -9Z");

  // Back legs and body
  oval(ctx, 8, 25, 9, 12, dark, -.2);
  oval(ctx, 13, 34, 11, 4, dark);

  const grad = ctx.createLinearGradient(-15, -30, 20, 35);
  grad.addColorStop(0, light); grad.addColorStop(.35, base); grad.addColorStop(1, mid);
  ctx.fillStyle = grad;
  path(ctx, "M-17 30 C-29 16 -22 -2 -8 -7 C4 -12 3 -27 10 -33 C22 -42 31 -31 29 -23 L39 -20 Q44 -13 34 -10 L22 -8 C17 2 22 17 16 29 Q0 39 -17 30Z");

  // Belly plates
  ctx.fillStyle = look.color ? shade(look.accent || base, .35) : shade(base, .62);
  path(ctx, "M19 -7 Q10 5 13 15 Q15 28 4 32 Q-5 29 -2 18 Q1 2 15 -13Z");
  stroke(ctx, "M1 4 L12 3 M-1 12 L13 12 M-2 20 L13 20 M-1 27 L9 27", mid, 1.2);

  // Front leg
  ctx.fillStyle = mid;
  path(ctx, "M-15 15 Q-3 9 -1 23 L-4 33 L7 34 Q11 39 3 40 L-17 39 Q-25 26 -15 15Z");
  stroke(ctx, "M0 36 L1 40 M5 35 L7 39", "#fff4d6", 1.6);

  // Front arm
  ctx.fillStyle = base;
  path(ctx, "M9 -2 Q17 -2 19 7 L27 5 Q30 10 22 14 Q10 15 5 6Z");

  // Back spikes
  ctx.fillStyle = el === "earth" ? "#f5dfaa" : accent === base ? light : accent;
  path(ctx, "M-7 -7 L-13 -19 L-1 -12 L2 -25 L8 -15 L7 -29 L13 -25 L8 -8Z");
  if (stage >= 2) path(ctx, "M-17 4 L-28 -3 L-21 12 L-32 13 L-22 23Z");
  if (el === "earth") {
    ctx.fillStyle = "#f7e2a6";
    path(ctx, "M-14 0 L-19 -15 L-10 -8 L-5 -22 L1 -7 L8 -19 L10 -3Z");
  }

  wing(false);

  // Horns / crests
  const horn = stage === 1 ? .55 : stage === 2 ? .85 : 1.15;
  ctx.save(); ctx.translate(16, -33); ctx.scale(horn, horn);
  if (el === "nature") {
    stroke(ctx, "M0 3 L-12 -14 L-10 -24 M-12 -14 L-23 -17 M0 3 L3 -17 L-2 -23", "#e9d8a6", 3.2);
    ctx.fillStyle = base; path(ctx, "M-8 -4 Q-25 -8 -23 2 Q-14 6 -8 -4Z");
  } else if (el === "water") {
    ctx.fillStyle = light;
    path(ctx, "M5 4 L-3 -17 L-6 -7 L-19 -16 L-13 -3 L-24 -1 L-8 8Z");
  } else if (el === "storm") {
    ctx.fillStyle = "#fffbd0";
    path(ctx, "M5 2 L-5 -7 L-2 -10 L-22 -20 L-13 -7 L-20 -4 L-4 7Z");
  } else if (el === "aether") {
    ctx.fillStyle = light;
    path(ctx, "M-2 5 L-12 -10 L-5 -23 L3 -9Z M7 2 L11 -15 L16 -5 L12 4Z");
  } else if (el === "earth") {
    ctx.fillStyle = "#f5dfaa";
    path(ctx, "M-8 7 L-17 -8 L-10 -19 L-2 -5 L5 1 L11 -13 L15 -3 L13 6Z");
  } else {
    ctx.fillStyle = "#ffe8b5";
    path(ctx, "M5 3 Q-3 -9 -20 -17 Q-12 -2 -8 7Z M12 0 Q12 -12 3 -21 Q5 -9 3 1Z");
  }
  ctx.restore();

  // Cheek frill
  ctx.fillStyle = dark;
  path(ctx, "M14 -24 L2 -27 L9 -19 L1 -14 L15 -13Z");

  // Eye and brow
  const blink = (t % 4.2) > 4.02;
  if (blink) stroke(ctx, "M21 -25 L30 -25", "#17111f", 1.8);
  else {
    oval(ctx, 26, -25, 4.6, stage === 1 ? 5.4 : 4.3, "#fffbe8");
    oval(ctx, 27.5, -25, 1.8, 3.2, "#120e1c");
    oval(ctx, 28, -26.5, .8, .8, "#fff");
  }
  stroke(ctx, "M20 -31 Q26 -33 31 -29", dark, 2.2);
  oval(ctx, 37, -17, 1.1, .8, dark);
  const open = opts.attack ? 1 : 0;
  if (open) {
    ctx.fillStyle = "#30101b"; path(ctx, "M25 -13 L41 -15 L36 -6 L27 -9Z");
  } else stroke(ctx, "M27 -13 Q33 -11 39 -14", dark, 1.3);
  ctx.fillStyle = "#fff4d6"; path(ctx, "M32 -13 L34 -9 L36 -13Z");

  if (stage === 3) {
    // Elder markings and crown spikes
    stroke(ctx, "M-15 21 Q-10 17 -7 23 M-13 29 L-8 29", light, 1.6);
    ctx.fillStyle = "#ffe8a3";
    path(ctx, "M12 -33 L10 -41 L16 -37 L20 -44 L23 -36 L28 -39 L26 -31Z");
  }
  if (look.crown) {
    ctx.fillStyle = "#fff1a8";
    path(ctx, "M13 -34 L11 -45 L18 -39 L23 -48 L27 -39 L33 -44 L30 -32Z");
    oval(ctx, 22, -37, 2, 2, "#a855f7");
  }
  if (def.exclusive) {
    stroke(ctx, "M-18 8 Q-8 2 0 7", "#3b2418", 3);
    oval(ctx, 1, 5, 3, 3, "#fbbf24");
  }
  ctx.restore();
}

export function dragonPortrait(id, stage = 1, size = 64, look = "look_natural", cls = "") {
  const def = DRAGONS_CATALOG.some(d => d.id === id) ? id : DRAGONS_CATALOG[0].id;
  const key = def + "|" + stage + "|" + look;
  let url = cache.get(key);
  if (!url) {
    const c = document.createElement("canvas");
    c.width = 192; c.height = 192;
    const ctx = c.getContext("2d");
    drawDragon(ctx, 101, 98, 178, { id: def, stage, look, time: .4 });
    url = c.toDataURL("image/png");
    cache.set(key, url);
  }
  return '<img class="dragon-portrait ' + cls + '" src="' + url + '" width="' + size + '" height="' + size + '" alt="Dragon" draggable="false">';
}

export function playerDragon(p, size = 40) {
  const aura = p.auraColor || "";
  const look = p.look || "look_natural";
  const id = p.dragonId || dragonByName(p.dragonName).id;
  const border = p.frameColor || "#64748b";
  return '<span class="dragon-frame" style="--frame:' + border + (aura ? ';--aura:' + aura : '') + '">' +
    dragonPortrait(id, p.dragonStage || 1, size, look) + '</span>';
}

function drawEnemyProcedural(ctx, x, y, size, enemy, t = 0, opts = {}) {
  if (!enemy) return;
  const color = opts.flash ? "#ffffff" : (ELEMENTS[enemy.element] || ELEMENTS.aether).color;
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 1.8) * 3);
  ctx.scale(size / 100, size / 100);
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  const body = opts.flash ? "#ffffff" : shade(color, -.15);
  oval(ctx, -18, 34, 15, 10, body);
  oval(ctx, 18, 34, 15, 10, body);
  oval(ctx, -28, -27, 14, 14, body);
  oval(ctx, 28, -27, 14, 14, body);
  oval(ctx, 0, 2, 38, 39, body);
  oval(ctx, 0, 16, 23, 20, "rgba(255,244,218,.7)");
  oval(ctx, -13, -9, 6, 8, "#fff");
  oval(ctx, 13, -9, 6, 8, "#fff");
  oval(ctx, -12, -8, 3, 5, "#3b2414");
  oval(ctx, 12, -8, 3, 5, "#3b2414");
  stroke(ctx, "M-10 5 Q0 15 10 5", "#3b2414", 3);
  if (enemy.boss) {
    ctx.fillStyle = "#fbbf24";
    path(ctx, "M-16 -34 L-18 -51 L-8 -43 L0 -55 L8 -43 L18 -51 L16 -34Z");
  }
  ctx.restore();
}

export function drawGlyph(ctx, element, x, y, r, color) {
  const img = loadGem(GEM_NAMES.includes(element) ? element : "aether");
  if (!img) loadGem(GEM_NAMES.includes(element) ? element : "aether");
  if (img) drawFitted(ctx, img, x, y, r * 2);
}

// ---- Cartoon gem pieces -------------------------------------------------
// Standalone glossy gems. Each element differs by both color and silhouette.
const GEM_NAMES = ["fire","nature","water","earth","storm","aether"];
const gemImages = new Map();
function loadGem(name) {
  if (typeof Image === "undefined") return null;
  let img = gemImages.get(name);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.onload = notifyArtReady;
    img.src = "assets/gems/gem_" + name + ".webp";
    gemImages.set(name, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}
function drawFitted(ctx, img, cx, cy, size) {
  const fit = size / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * fit, h = img.naturalHeight * fit;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}
function starPath(ctx, cx, cy, outer, inner, points = 5, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rotation + i * Math.PI / points;
    const r = i % 2 === 0 ? outer : inner;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
// Draws a gem centered at (x, y); size is the piece's longest side.
export function drawRunePiece(ctx, element, x, y, size, special = null, time = 0) {
  const base = loadGem(GEM_NAMES.includes(element) ? element : "aether");
  if (!base) return false;
  ctx.save();
  ctx.fillStyle = "rgba(40,22,10,.28)";
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.43, size * 0.32, size * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  if (special === "nova") {
    // Comic-style golden burst with small corner stars.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.lineJoin = "round";
    const g = ctx.createLinearGradient(0, -0.5, 0, 0.5);
    g.addColorStop(0, "#fff4b8"); g.addColorStop(0.5, "#ffc943"); g.addColorStop(1, "#e58a16");
    starPath(ctx, 0, 0, 0.5, 0.34, 8, -Math.PI / 2 + 0.12);
    ctx.strokeStyle = "#5a2e08"; ctx.lineWidth = 0.065; ctx.stroke();
    ctx.fillStyle = g; ctx.fill();
    starPath(ctx, 0, 0, 0.36, 0.27, 8, -Math.PI / 2 + 0.12);
    ctx.fillStyle = "rgba(255,250,220,.65)"; ctx.fill();
    ctx.restore();
    drawFitted(ctx, base, x, y, size * 0.68);
    for (const [dx, dy] of [[-0.37,-0.37],[0.38,0.36]]) {
      starPath(ctx, x + dx * size, y + dy * size, size * 0.12, size * 0.058, 5);
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#5a2e08"; ctx.lineWidth = Math.max(1, size * 0.035); ctx.stroke();
      ctx.fillStyle = "#fff8d8"; ctx.fill();
    }
  } else if (special === "lineH" || special === "lineV") {
    // A large double-headed cartoon arrow shows which way the Line Gem clears.
    ctx.save();
    ctx.translate(x, y);
    if (special === "lineV") ctx.rotate(Math.PI / 2);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(-0.5, 0);
    ctx.lineTo(-0.24, -0.3);
    ctx.lineTo(-0.24, -0.14);
    ctx.lineTo(0.24, -0.14);
    ctx.lineTo(0.24, -0.3);
    ctx.lineTo(0.5, 0);
    ctx.lineTo(0.24, 0.3);
    ctx.lineTo(0.24, 0.14);
    ctx.lineTo(-0.24, 0.14);
    ctx.lineTo(-0.24, 0.3);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#3f2714"; ctx.lineWidth = 0.075; ctx.stroke();
    const g = ctx.createLinearGradient(0, -0.3, 0, 0.3);
    g.addColorStop(0, "#fff3ad"); g.addColorStop(0.5, "#f6c343"); g.addColorStop(1, "#d38b1c");
    ctx.fillStyle = g; ctx.fill();
    ctx.restore();
    drawFitted(ctx, base, x, y, size * 0.68);
  } else {
    drawFitted(ctx, base, x, y, size);
  }
  ctx.restore();
  return true;
}
export function preloadRunes() { for (const n of GEM_NAMES) loadGem(n); }

let battleBg = null;
export function getBattleBackground() {
  if (typeof Image === "undefined") return null;
  if (!battleBg) {
    battleBg = new Image();
    battleBg.decoding = "async";
    battleBg.onload = notifyArtReady;
    battleBg.src = "assets/battle_bg.webp";
  }
  return battleBg.complete && battleBg.naturalWidth ? battleBg : null;
}

// ---- Cartoon sprite art -------------------------------------------------
// Generated cartoon character sprites (transparent WebP). Stage-specific art
// exists for the six core dragons; the other four reuse their drake art with
// stage scaling plus elder glow/crown overlays.
const SPRITE_STAGES = {
  fire_pyrax: [1, 2, 3], nature_verdanth: [1, 2, 3], water_glacira: [1, 2, 3],
  earth_orynth: [1, 2, 3], storm_volthar: [1, 2, 3], aether_luminar: [1, 2, 3],
  fire_kaeldrak: [1, 2, 3], water_thalassyn: [1, 2, 3], aether_aurel: [1, 2, 3], storm_seraphis: [1, 2, 3]
};
// Element fallback for the original fire/nature enemies.
const ENEMY_SPRITES = { fire: "enemy_ember_fox", nature: "enemy_nature" };
// Name-specific cartoon art. Bosses are mapped by name because several share an element.
const ENEMY_NAME_SPRITES = {
  "Ember Fox": "enemy_ember_fox", "Flame Fox": "enemy_ember_fox",
  "Leafy Bramble": "enemy_nature", "Thorn Beast": "enemy_nature",
  "Granite Golem": "enemy_earth_golem", "Crag Beetle": "enemy_earth_beetle",
  "Thunder Bird": "enemy_storm_harpy", "Zap Cloud": "enemy_storm_wisp",
  "Rime Crab": "enemy_water_crab", "Sea Serpent": "enemy_sea_serpent",
  "Crystal Bat": "enemy_crystal_bat", "Sky Golem": "enemy_sky_golem",
  "King Bram, the Ember King": "boss_king_bram", "Thornmother Veyra": "boss_veyra",
  "Rkorr, Mountainbreaker": "boss_rkorr", "Tempest Wyvern": "boss_tempest_wyvern",
  "Glacial Hydra": "boss_glacial_hydra", "King Barnaby, Crystal Bear": "boss_crystal_bear",
  "Lava Tortoise": "boss_lava_tortoise", "Old Oak Giant": "boss_ancient_rootbound",
  "Titan of the Deep Forge": "boss_deep_forge_titan", "Storm Emperor": "boss_storm_emperor",
  "Ocean Octopus": "boss_abyssal_kraken", "Captain Rowan, Sky Knight": "boss_captain_rowan",
  "Obsidian Moose": "boss_obsidian_moose"
};
const spriteImages = new Map();
const tintCache = new Map();
let artReadyQueued = false;

function notifyArtReady() {
  if (artReadyQueued || typeof window === "undefined") return;
  artReadyQueued = true;
  setTimeout(() => {
    artReadyQueued = false;
    cache.clear();
    window.dispatchEvent(new Event("aether-art-ready"));
  }, 30);
}

function loadSprite(name) {
  if (typeof Image === "undefined") return null;
  let img = spriteImages.get(name);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.onload = notifyArtReady;
    img.src = "assets/dragons/" + name + ".webp";
    spriteImages.set(name, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

export function preloadSprites() {
  for (const [id, stages] of Object.entries(SPRITE_STAGES)) for (const st of stages) loadSprite(id + "_" + st);
  for (const name of new Set([...Object.values(ENEMY_SPRITES), ...Object.values(ENEMY_NAME_SPRITES)])) loadSprite(name);
  preloadRunes();
  getBattleBackground();
}

function dragonSprite(id, stage) {
  const stages = SPRITE_STAGES[id];
  if (!stages) return null;
  const st = stages.includes(stage) ? stage : 2;
  return loadSprite(id + "_" + st);
}

// Cosmetic looks recolor the sprite while keeping its shading and outlines.
function tintedSprite(img, key, look) {
  if (!look || !look.color) return img;
  const ck = key + "|" + look.id;
  if (tintCache.has(ck)) return tintCache.get(ck);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "color";
  g.globalAlpha = look.id === "look_prism" ? 0.55 : 0.82;
  g.fillStyle = look.color;
  g.fillRect(0, 0, c.width, c.height);
  if (look.id === "look_obsidian") {
    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = 0.28;
    g.fillStyle = "#05040a";
    g.fillRect(0, 0, c.width, c.height);
  }
  g.globalCompositeOperation = "destination-in";
  g.globalAlpha = 1;
  g.drawImage(img, 0, 0);
  tintCache.set(ck, c);
  return c;
}

function flashSprite(src, key) {
  const ck = key + "|flash";
  if (tintCache.has(ck)) return tintCache.get(ck);
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const g = c.getContext("2d");
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.globalAlpha = 0.72;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  tintCache.set(ck, c);
  return c;
}

function drawCrown(ctx, x, y, w, color, gem) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 40, w / 40);
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(90,50,0,.7)";
  ctx.lineWidth = 1.5;
  const crown = new Path2D("M-18 6 L-20 -12 L-10 -4 L0 -16 L10 -4 L20 -12 L18 6 Z");
  ctx.fill(crown); ctx.stroke(crown);
  ctx.fillStyle = gem;
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawDragon(ctx, x, y, size, opts = {}) {
  const def = typeof opts.id === "string"
    ? DRAGONS_CATALOG.find(d => d.id === opts.id) || DRAGONS_CATALOG[0]
    : DRAGONS_CATALOG[0];
  const stage = Math.max(1, Math.min(3, opts.stage || 1));
  const img = dragonSprite(def.id, stage);
  if (!img) return drawDragonProcedural(ctx, x, y, size, opts);

  const t = opts.time || 0;
  const phase = opts.phase || 0;
  const look = DRAGON_LOOKS.find(l => l.id === opts.look) || DRAGON_LOOKS[0];
  const elementColor = ELEMENTS[def.element].color;
  const stageScale = [0.84, 0.93, 1.04][stage - 1];

  // Idle bob + breathing, wing flap via squash/stretch, attack lunge pulse.
  const bob = Math.sin(t * 2.2 + phase) * size * 0.028;
  const breath = Math.sin(t * 2.2 + phase);
  const flap = Math.sin(t * 5.2 + phase);
  let sx = 1 + flap * 0.018 + breath * 0.008;
  let sy = 1 - flap * 0.022 + breath * 0.014;
  if (opts.attack) { sx *= 1.06; sy *= 0.95; }

  const box = size * 1.22 * stageScale;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const fit = box / Math.max(iw, ih);
  const dw = iw * fit, dh = ih * fit;

  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  ctx.translate(x, y + bob);

  // Elemental halo
  const haloColor = opts.aura || elementColor;
  const halo = ctx.createRadialGradient(0, 0, size * 0.08, 0, 0, size * 0.62);
  halo.addColorStop(0, haloColor + "66");
  halo.addColorStop(1, "#00000000");
  ctx.fillStyle = halo;
  ctx.fillRect(-size * 0.7, -size * 0.7, size * 1.4, size * 1.4);

  // Small decorative sparkles
  if (stage === 3 || def.element === "aether") {
    ctx.save();
    ctx.fillStyle = "#fff6d0";
    for (let i = 0; i < 3; i++) {
      const a = t * 0.9 + i * 2.1 + phase;
      starPath(ctx, Math.cos(a) * size * 0.48, size * 0.02 + Math.sin(a) * size * 0.44, size * 0.035, size * 0.017, 5);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.scale(opts.flip ? -sx : sx, sy);
  // Anchor feet near the bottom of the slot.
  const dy = size * 0.46 - dh;
  let src = tintedSprite(img, def.id + "_" + stage, look);
  if (opts.flash) src = flashSprite(src, def.id + "_" + stage + "|" + (look.id || ""));
  ctx.shadowColor = "rgba(0,0,0,.35)";
  ctx.shadowBlur = size * 0.06;
  ctx.shadowOffsetY = size * 0.02;
  ctx.drawImage(src, -dw / 2, dy, dw, dh);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Elder crown for dragons without dedicated elder art, plus VIP look crown.
  const topY = dy + dh * 0.04;
  const headX = dw * 0.12;
  if (stage === 3 && !SPRITE_STAGES[def.id].includes(3)) {
    drawCrown(ctx, headX, topY - size * 0.02, size * 0.26, "#ffd75a", elementColor);
  }
  if (look.crown) {
    drawCrown(ctx, headX, topY - size * (stage === 3 ? 0.1 : 0.03), size * 0.24, "#fff1a8", "#a855f7");
  }
  ctx.restore();
}

export function drawEnemy(ctx, x, y, size, enemy, t = 0, opts = {}) {
  if (!enemy) return;
  const name = ENEMY_NAME_SPRITES[enemy.name] || ENEMY_SPRITES[enemy.element];
  const img = name ? loadSprite(name) : null;
  const dedicated = Boolean(ENEMY_NAME_SPRITES[enemy.name]) && name === ENEMY_NAME_SPRITES[enemy.name];
  if (!img) return drawEnemyProcedural(ctx, x, y, size, enemy, t, opts);
  const color = (ELEMENTS[enemy.element] || ELEMENTS.aether).color;
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  const bob = Math.sin(t * 1.8) * size * 0.025;
  ctx.translate(x, y + bob);
  const breath = Math.sin(t * 1.8);
  const atk = opts.attack ? 1.05 : 1;
  ctx.scale((1 + breath * 0.012) * atk, (1 - breath * 0.012) / atk);

  const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, size * 0.62);
  halo.addColorStop(0, color + "77");
  halo.addColorStop(1, color + "00");
  ctx.fillStyle = halo;
  ctx.fillRect(-size * 0.7, -size * 0.7, size * 1.4, size * 1.4);

  const box = size * (enemy.boss ? (dedicated ? 1.42 : 1.28) : 1.16);
  const fit = box / Math.max(img.naturalWidth, img.naturalHeight);
  const dw = img.naturalWidth * fit, dh = img.naturalHeight * fit;
  let src = img;
  if (opts.flash) src = flashSprite(img, name);
  ctx.drawImage(src, -dw / 2, size * 0.46 - dh, dw, dh);
  // Dedicated boss art already includes crowns and regalia.
  if (enemy.boss && !dedicated) {
    drawCrown(ctx, -dw * 0.1, size * 0.46 - dh - size * 0.02, size * 0.3, "#fbbf24", "#ef4444");
  }
  ctx.restore();
}
