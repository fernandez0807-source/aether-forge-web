// 60fps Touch-First 7x7 Elemental Match-3 Canvas Engine
// Guaranteed zero initial matches, guaranteed valid move (auto-reshuffle),
// Elemental Synergies, Anvil Heat Overdrive, Line Runes & Aether Novas.

import { ELEMENTS, ELEMENT_LIST, getSynergy, COSMETICS_CATALOG } from "./data.js";
import { sfx } from "./audio.js";
import { drawGlyph } from "./art.js";

export const COLS = 7;
export const ROWS = 6;

// Deterministic PRNG for seeded multiplayer boards
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ForgeBoard {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cb = callbacks;
    this.grid = [];
    this.rng = Math.random;
    this.selected = null;
    this.dragStart = null;
    this.busy = false;
    this.particles = [];
    this.popups = [];
    this.shake = 0;
    this.lastMatchedElement = null;
    this.heat = 0; // 0..100 Anvil Heat Gauge
    this.overdriveTurns = 0;
    this.doubleChargeTurns = 0;
    this.trailColor = "#fbbf24";
    this.boostedElement = null;
    this.activeDragonElement = "fire";
    this.paused = false;
    this.rafId = null;

    this.resize();
    this.bindInput();
    this.initBoard();
    this.startLoop();
  }

  setConfig({ trailId, boostedElement, activeDragonElement }) {
    if (trailId) {
      const t = COSMETICS_CATALOG.trails.find((x) => x.id === trailId);
      if (t) this.trailColor = t.color;
    }
    if (boostedElement !== undefined) this.boostedElement = boostedElement;
    if (activeDragonElement) this.activeDragonElement = activeDragonElement;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width) return;
    const cssSize = rect.width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.boardPx = cssSize;
    this.boardH = cssSize * ROWS / COLS;
    const actualH = rect.height || this.boardH;
    this.canvas.width = Math.round(cssSize * dpr);
    this.canvas.height = Math.round(actualH * dpr);
    this.dpr = dpr;
    this.scaleY = actualH / this.boardH;
    this.ctx.setTransform(dpr, 0, 0, dpr * this.scaleY, 0, 0);
    this.cellPx = cssSize / COLS;
  }

  initBoard(seed = null) {
    this.generation = (this.generation || 0) + 1;
    this.frozenCols = {};
    this.effects = [];
    this.particles = [];
    this.popups = [];
    this.inAbility = false;
    this.abilityEffect = null;
    this.rng = seed != null ? mulberry32(seed) : Math.random;
    this.grid = [];
    for (let r = 0; r < ROWS; r++) {
      const row = [];
      for (let c = 0; c < COLS; c++) {
        let el;
        let tries = 0;
        do {
          el = ELEMENT_LIST[Math.floor(this.rng() * ELEMENT_LIST.length)];
          tries++;
        } while (
          true &&
          ((c >= 2 && row[c - 1].el === el && row[c - 2].el === el) ||
            (r >= 2 && this.grid[r - 1][c].el === el && this.grid[r - 2][c].el === el))
        );
        row.push(this.makeTile(el, r, c));
      }
      this.grid.push(row);
    }
    this.ensurePlayable(false);
    this.selected = null;
    this.busy = false;
    this.lastMatchedElement = null;
  }

  makeTile(el, r, c, special = null) {
    return {
      el,
      special, // null | "lineH" | "lineV" | "nova"
      r,
      c,
      x: c,
      y: r,
      scale: 1,
      alpha: 1
    };
  }

  bindInput() {
    const getCell = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const c = Math.floor((x / rect.width) * COLS);
      const r = Math.floor((y / rect.height) * ROWS);
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
      return { r, c };
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.busy || this.paused) return;
      sfx.unlock();
      const cell = getCell(e.clientX, e.clientY);
      if (!cell) return;
      this.dragStart = { ...cell, x: e.clientX, y: e.clientY };

      if (this.selected) {
        const dr = Math.abs(this.selected.r - cell.r);
        const dc = Math.abs(this.selected.c - cell.c);
        if (dr + dc === 1) {
          const a = this.selected;
          this.selected = null;
          this.dragStart = null;
          this.trySwap(a.r, a.c, cell.r, cell.c);
          return;
        } else if (dr === 0 && dc === 0) {
          this.selected = null;
          return;
        }
      }
      this.selected = cell;
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.dragStart || this.busy || this.paused) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      const threshold = Math.max(18, this.cellPx * 0.35);
      if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
        let nr = this.dragStart.r;
        let nc = this.dragStart.c;
        if (Math.abs(dx) > Math.abs(dy)) nc += dx > 0 ? 1 : -1;
        else nr += dy > 0 ? 1 : -1;
        const sr = this.dragStart.r;
        const sc = this.dragStart.c;
        this.dragStart = null;
        this.selected = null;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
          this.trySwap(sr, sc, nr, nc);
        }
      }
    });

    window.addEventListener("pointerup", () => {
      this.dragStart = null;
    });
  }

  findMatches() {
    const groups = [];
    // Horizontal
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      while (c < COLS) {
        const el = this.grid[r][c]?.el;
        let end = c + 1;
        while (end < COLS && this.grid[r][end]?.el === el) end++;
        if (end - c >= 3) {
          const cells = [];
          for (let k = c; k < end; k++) cells.push({ r, c: k });
          groups.push({ el, cells, dir: "h" });
        }
        c = end;
      }
    }
    // Vertical
    for (let c = 0; c < COLS; c++) {
      let r = 0;
      while (r < ROWS) {
        const el = this.grid[r][c]?.el;
        let end = r + 1;
        while (end < ROWS && this.grid[end][c]?.el === el) end++;
        if (end - r >= 3) {
          const cells = [];
          for (let k = r; k < end; k++) cells.push({ r: k, c });
          groups.push({ el, cells, dir: "v" });
        }
        r = end;
      }
    }
    return groups;
  }

  hasValidMove() {
    const testSwap = (r1, c1, r2, c2) => {
      const a = this.grid[r1][c1];
      const b = this.grid[r2][c2];
      if (!a || !b) return false;
      if (a.special === "nova" || b.special === "nova") return true;
      this.grid[r1][c1] = b;
      this.grid[r2][c2] = a;
      const ok = this.findMatches().length > 0;
      this.grid[r1][c1] = a;
      this.grid[r2][c2] = b;
      return ok;
    };

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (c + 1 < COLS && testSwap(r, c, r, c + 1)) return { r1: r, c1: c, r2: r, c2: c + 1 };
        if (r + 1 < ROWS && testSwap(r, c, r + 1, c)) return { r1: r, c1: c, r2: r + 1, c2: c };
      }
    }
    return null;
  }

  generateStable() {
    // Construct a board with no existing matches and at least one valid move.
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        let el;
        do {
          el = ELEMENT_LIST[Math.floor(this.rng() * ELEMENT_LIST.length)];
        } while (
          (c >= 2 && this.grid[r][c - 1].el === el && this.grid[r][c - 2].el === el) ||
          (r >= 2 && this.grid[r - 1][c].el === el && this.grid[r - 2][c].el === el)
        );
        this.grid[r][c] = this.makeTile(el, r, c);
      }
      if (!this.hasValidMove() && r === ROWS - 1) {
        this.grid[ROWS - 1][COLS - 1].special = "nova";
      }
    }
    if (this.findMatches().length || !this.hasValidMove()) {
      this.grid[ROWS - 1][COLS - 1].special = "nova";
    }
  }

  ensurePlayable(showToast = true) {
    if (!this.findMatches().length && this.hasValidMove()) return;
    this.generateStable();
    if (showToast) this.addPopup(COLS / 2, ROWS / 2, "Aether Reshuffle!", "#c084fc");
  }

  async trySwap(r1, c1, r2, c2) {
    if (this.busy || this.paused) return false;
    this.busy = true;
    sfx.swap();

    const a = this.grid[r1][c1];
    const b = this.grid[r2][c2];
    this.grid[r1][c1] = b;
    this.grid[r2][c2] = a;
    b.r = r1; b.c = c1;
    a.r = r2; a.c = c2;
    await this.wait(130);

    // Special Aether Nova swap!
    if (a.special === "nova" || b.special === "nova") {
      const targetEl = a.special === "nova" ? b.el : a.el;
      const novaCells = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (this.grid[r][c].el === targetEl || (r === r1 && c === c1) || (r === r2 && c === c2)) {
            novaCells.push({ r, c });
          }
        }
      }
      await this.resolveClear([{ el: targetEl, cells: novaCells, dir: "nova" }], 1, true);
      this.finishTurn();
      return true;
    }

    const matches = this.findMatches();
    if (matches.length === 0) {
      // Revert invalid swap
      sfx.invalid();
      this.grid[r1][c1] = a;
      this.grid[r2][c2] = b;
      a.r = r1; a.c = c1;
      b.r = r2; b.c = c2;
      await this.wait(130);
      this.busy = false;
      return false;
    }

    await this.resolveMatchesLoop(matches);
    this.finishTurn();
    return true;
  }

  finishTurn() {
    if (this.frozenCols) {
      for (const c of Object.keys(this.frozenCols)) {
        this.frozenCols[c]--;
        if (this.frozenCols[c] <= 0) delete this.frozenCols[c];
      }
    }
    if (this.overdriveTurns > 0) this.overdriveTurns--;
    if (this.doubleChargeTurns > 0) this.doubleChargeTurns--;
    this.ensurePlayable(true);
    this.busy = false;
    this.cb.onTurnEnd?.({
      heat: this.heat,
      overdriveTurns: this.overdriveTurns,
      doubleChargeTurns: this.doubleChargeTurns
    });
  }

  async resolveMatchesLoop(initialMatches) {
    let matches = initialMatches;
    let combo = 1;
    while (matches.length > 0) {
      await this.resolveClear(matches, combo, false);
      matches = this.findMatches();
      combo++;
    }
  }

  async resolveClear(matches, combo, isNova) {
    sfx.match(combo);
    const toClear = new Map();
    const spawnSpecials = [];
    const matchedElements = new Set();

    for (const g of matches) {
      matchedElements.add(g.el);
      if (!isNova && g.cells.length >= 4) {
        const anchor = g.cells[Math.floor(g.cells.length / 2)];
        spawnSpecials.push({
          r: anchor.r,
          c: anchor.c,
          el: g.el,
          special: g.cells.length >= 5 ? "nova" : g.dir === "h" ? "lineH" : "lineV"
        });
      }
      for (const cell of g.cells) {
        toClear.set(`${cell.r},${cell.c}`, cell);
      }
    }

    // Trigger any line specials inside cleared cells
    const extra = [];
    for (const { r, c } of toClear.values()) {
      const tile = this.grid[r][c];
      if (tile?.special === "lineH") {
        for (let k = 0; k < COLS; k++) extra.push({ r, c: k });
      } else if (tile?.special === "lineV") {
        for (let k = 0; k < ROWS; k++) extra.push({ r: k, c });
      }
    }
    for (const cell of extra) toClear.set(`${cell.r},${cell.c}`, cell);

    // Check Elemental Synergy (Original Mechanic #1)
    let synergy = null;
    const abilityEffect = this.abilityEffect;
    const elArr = [...matchedElements];
    if (abilityEffect) {
      synergy = null;
    } else if (elArr.length >= 2) {
      synergy = getSynergy(elArr[0], elArr[1]);
    } else if (elArr.length === 1 && this.lastMatchedElement && this.lastMatchedElement !== elArr[0]) {
      synergy = getSynergy(this.lastMatchedElement, elArr[0]);
    }
    // Cascades add damage but do not repeatedly trigger synergies.
    if (combo > 1 || this.inAbility) synergy = null;
    if (!abilityEffect) this.lastMatchedElement = elArr[0] || this.lastMatchedElement;

    let bonusMove = 0;
    if (synergy) {
      sfx.synergy();
      this.shake = 7;
      const firstCell = [...toClear.values()][0] || { r: 3, c: 3 };
      this.addPopup(firstCell.c + 0.5, firstCell.r, `⚡ ${synergy.name}!`, "#fbbf24");

      if (synergy.effect === "cross") {
        for (let d = -2; d <= 2; d++) {
          if (firstCell.r + d >= 0 && firstCell.r + d < ROWS) toClear.set(`${firstCell.r + d},${firstCell.c}`, { r: firstCell.r + d, c: firstCell.c });
          if (firstCell.c + d >= 0 && firstCell.c + d < COLS) toClear.set(`${firstCell.r},${firstCell.c + d}`, { r: firstCell.r, c: firstCell.c + d });
        }
      } else if (synergy.effect === "blast3x3") {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = firstCell.r + dr;
            const nc = firstCell.c + dc;
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) toClear.set(`${nr},${nc}`, { r: nr, c: nc });
          }
        }
      } else if (synergy.effect === "move_and_aether") {
        bonusMove = 1;
        spawnSpecials.push({ r: firstCell.r, c: firstCell.c, el: "aether", special: null });
      } else if (synergy.effect === "convert") {
        for (let i = 0; i < 2; i++) {
          const rr = Math.floor(this.rng() * ROWS);
          const cc = Math.floor(this.rng() * COLS);
          if (this.grid[rr][cc]) this.grid[rr][cc].el = this.activeDragonElement;
        }
      }
    }

    // Spawn juicy particles
    const clearedList = [...toClear.values()];
    const shardGains = {};
    for (const { r, c } of clearedList) {
      const tile = this.grid[r][c];
      if (!tile) continue;
      shardGains[tile.el] = (shardGains[tile.el] || 0) + 1;
      this.spawnParticles(c + 0.5, r + 0.5, ELEMENTS[tile.el].color, 7);
      this.grid[r][c] = null;
    }

    // Place specials
    for (const sp of spawnSpecials) {
      this.grid[sp.r][sp.c] = this.makeTile(sp.el, sp.r, sp.c, sp.special);
    }

    // Compute Score, Charge & Anvil Heat
    const surgeHit = this.boostedElement && matchedElements.has(this.boostedElement);
    let baseScore = clearedList.length * 30 * combo;
    if (surgeHit) baseScore = Math.round(baseScore * 1.35);
    if (this.overdriveTurns > 0) baseScore *= 2;
    if (synergy) baseScore += synergy.bonusScore;

    let charge = clearedList.length * 4 + (combo - 1) * 5 + (synergy ? synergy.chargeBonus : 0);
    if (this.doubleChargeTurns > 0 || synergy?.effect === "overdrive") charge *= 2;

    // Anvil Heat Gauge (Original Mechanic #3)
    this.heat = Math.min(100, this.heat + clearedList.length * 4 + (combo > 1 ? 8 : 0));
    let triggeredOverdrive = false;
    if (this.heat >= 100 && this.overdriveTurns === 0) {
      this.heat = 0;
      this.overdriveTurns = 3;
      triggeredOverdrive = true;
      sfx.forge();
      this.shake = 9;
      this.addPopup(COLS / 2, 2.2, "🔥 FORGE OVERDRIVE! 2x", "#ff5a2f");
    }

    const mid = clearedList[Math.floor(clearedList.length / 2)] || { r: 3, c: 3 };
    this.addPopup(
      mid.c + 0.5,
      mid.r + 0.4,
      `+${baseScore}${combo > 1 ? ` (${combo}x)` : ""}`,
      surgeHit ? "#fbbf24" : "#ffffff"
    );

    this.cb.onMatch?.({
      score: baseScore,
      charge,
      combo,
      clearedCount: clearedList.length,
      elements: [...matchedElements],
      shardGains,
      synergy,
      bonusMove,
      heat: this.heat,
      overdriveTurns: this.overdriveTurns,
      triggeredOverdrive,
      ability: this.abilityEffect || null,
      fromAbility: Boolean(this.inAbility),
      frozenCount: clearedList.filter(x => this.frozenCols && this.frozenCols[x.c]).length,
      bonusAbilityMoves: this.abilityEffect && this.abilityEffect.type === "tidal" ? this.abilityEffect.stage : 0
    });

    await this.wait(150);

    // Gravity & refill
    for (let c = 0; c < COLS; c++) {
      let writeR = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (this.grid[r][c]) {
          const t = this.grid[r][c];
          this.grid[writeR][c] = t;
          if (writeR !== r) this.grid[r][c] = null;
          t.r = writeR;
          t.c = c;
          writeR--;
        }
      }
      for (let r = writeR; r >= 0; r--) {
        const el =
          this.overdriveTurns > 0 && this.rng() < 0.3
            ? "aether"
            : ELEMENT_LIST[Math.floor(this.rng() * ELEMENT_LIST.length)];
        const t = this.makeTile(el, r, c);
        t.y = r - (writeR + 1);
        this.grid[r][c] = t;
      }
    }

    await this.wait(190);
  }


  abilityCells(def, stage, center) {
    const level = Math.max(1, Math.min(3, stage));
    const n = def.skill.values[level - 1];
    const effect = def.skill.effect;
    const { r: cr, c: cc } = center;
    const cells = [];
    const seen = new Set();
    const add = (r, c) => {
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
      const k = r + "," + c;
      if (!seen.has(k)) { seen.add(k); cells.push({ r, c }); }
    };
    const all = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) all.push({ r, c });
    const columns = [];
    const nearest = (list) => list.sort((a, b) =>
      (Math.abs(a.r - cr) + Math.abs(a.c - cc)) - (Math.abs(b.r - cr) + Math.abs(b.c - cc)) ||
      a.r - b.r || a.c - b.c);

    if (effect === "fire") {
      const start = Math.max(0, Math.min(ROWS - n, cr - Math.floor((n - 1) / 2)));
      for (let r = start; r < start + n; r++) for (let c = 0; c < COLS; c++) add(r, c);
    } else if (effect === "water") {
      const start = Math.max(0, Math.min(COLS - n, cc - Math.floor((n - 1) / 2)));
      for (let c = start; c < start + n; c++) {
        columns.push(c);
        for (let r = 0; r < ROWS; r++) if ((r + c) % 3 !== 1 || r === cr) add(r, c);
        // Ensure every frozen column loses most of its runes.
        for (let r = 0; r < ROWS && cells.filter(x => x.c === c).length < 5; r++) add(r, c);
      }
    } else if (effect === "earth") {
      const lower = all.filter(x => x.r >= Math.floor(ROWS / 3));
      for (let i = lower.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [lower[i], lower[j]] = [lower[j], lower[i]];
      }
      lower.slice(0, n).forEach(x => add(x.r, x.c));
    } else if (effect === "nature") {
      const cross = [{r:cr,c:cc},{r:cr-1,c:cc},{r:cr+1,c:cc},{r:cr,c:cc-1},{r:cr,c:cc+1},
        {r:cr-2,c:cc-1},{r:cr+2,c:cc+1},{r:cr-1,c:cc+2},{r:cr+1,c:cc-2},
        {r:cr-2,c:cc+1},{r:cr+2,c:cc-1},{r:cr,c:cc-3},{r:cr,c:cc+3},{r:cr-2,c:cc},{r:cr+2,c:cc}];
      for (const x of [...cross, ...nearest([...all])]) {
        if (cells.length >= n) break;
        add(x.r, x.c);
      }
    } else if (effect === "storm") {
      const preferred = [
        ...nearest(all.filter(x => this.grid[x.r][x.c].el === def.element)),
        ...nearest(all.filter(x => this.grid[x.r][x.c].el !== def.element))
      ];
      preferred.slice(0, n).forEach(x => add(x.r, x.c));
      // Order chain as a continuous jump.
      const ordered = [cells.shift()];
      while (cells.length) {
        const last = ordered[ordered.length - 1];
        let best = 0, dist = Infinity;
        cells.forEach((x, i) => {
          const d = Math.abs(x.r-last.r)+Math.abs(x.c-last.c);
          if (d < dist) { dist=d; best=i; }
        });
        ordered.push(cells.splice(best,1)[0]);
      }
      return { cells: ordered, columns };
    } else if (effect === "aether") {
      add(cr, cc);
      for (let d = 1; d <= n; d++) {
        add(cr-d,cc-d); add(cr-d,cc+d); add(cr+d,cc-d); add(cr+d,cc+d);
      }
      const wanted = 1 + 4 * n;
      for (const x of nearest([...all])) {
        if (cells.length >= wanted) break;
        add(x.r,x.c);
      }
    } else if (effect === "meteor") {
      nearest([...all]).slice(0,n).forEach(x => add(x.r,x.c));
    } else if (effect === "tidal") {
      const wave = [...all].sort((a,b) => {
        const da = Math.abs(a.r - (2.5 + 1.5*Math.sin(a.c*.9)));
        const db = Math.abs(b.r - (2.5 + 1.5*Math.sin(b.c*.9)));
        return da-db || a.c-b.c;
      });
      wave.slice(0,n).sort((a,b)=>a.c-b.c).forEach(x=>add(x.r,x.c));
    } else if (effect === "solar") {
      add(cr,cc);
      for (let d=1; d<COLS && cells.length<n; d++) {
        for (const [dr,dc] of [[0,-d],[0,d],[-d,0],[d,0]]) {
          if (cells.length<n) add(cr+dr,cc+dc);
        }
      }
      for (const x of nearest([...all])) { if(cells.length>=n) break; add(x.r,x.c); }
    } else if (effect === "cyclone") {
      nearest([...all]).sort((a,b) => {
        const ra=Math.max(Math.abs(a.r-cr),Math.abs(a.c-cc));
        const rb=Math.max(Math.abs(b.r-cr),Math.abs(b.c-cc));
        return ra-rb || Math.atan2(a.r-cr,a.c-cc)-Math.atan2(b.r-cr,b.c-cc);
      }).slice(0,n).forEach(x=>add(x.r,x.c));
    }
    return { cells, columns };
  }

  async useDragonAbility(def, stage = 1) {
    if (this.busy || this.paused) return false;
    this.busy = true;
    const generation = this.generation;
    const center = this.selected ? { ...this.selected } : { r: 2, c: 3 };
    this.selected = null;
    const { cells, columns } = this.abilityCells(def, stage, center);
    const color = ELEMENTS[def.element].color;
    this.lastAbility = { id: def.id, stage, effect: def.skill.effect, cells: cells.map(x=>({...x})), columns: [...columns] };
    this.effects.push({ type: def.skill.effect, cells, columns, center, color, start: performance.now(), duration: 850 });
    for (const c of columns) this.frozenCols[c] = 3;
    sfx.dragonAbility(def.element);
    this.shake = def.element === "earth" ? 12 : 6;
    this.addPopup(COLS/2, 1, def.skill.name + "!", color);
    await this.wait(380);
    if (generation !== this.generation) return false;

    this.inAbility = true;
    this.abilityEffect = { type: def.skill.effect, dragonId: def.id, stage, element: def.element, center };
    await this.resolveClear([{ el: def.element, cells, dir: "ability" }], 1, true);
    if (generation !== this.generation) return false;
    this.abilityEffect = null;

    if (def.skill.effect === "earth") {
      this.generateStable();
      this.addPopup(COLS/2, ROWS/2, "Earthquake! Board reshuffled", color);
      await this.wait(180);
    } else if (def.skill.effect === "solar") {
      this.grid[center.r][center.c].special = "nova";
    }

    if (generation !== this.generation) return false;
    const matches = this.findMatches();
    if (matches.length) await this.resolveMatchesLoop(matches);
    if (generation !== this.generation) return false;
    this.ensurePlayable(true);
    this.inAbility = false;
    this.busy = false;
    this.cb.onAbilityEnd?.({ heat: this.heat, overdriveTurns: this.overdriveTurns });
    return true;
  }

  drawAbilityEffects(ctx) {
    const C = this.cellPx;
    const now = performance.now();
    for (const cc of Object.keys(this.frozenCols || {})) {
      const c = Number(cc);
      ctx.save();
      ctx.fillStyle = "rgba(100,210,255,0.18)";
      ctx.fillRect(c*C,0,C,this.boardH);
      ctx.strokeStyle="rgba(190,240,255,0.65)"; ctx.lineWidth=1.5;
      ctx.strokeRect(c*C+1,1,C-2,this.boardH-2);
      for(let r=0;r<ROWS;r++){
        const x=c*C+5,y=r*C+5;
        ctx.beginPath();ctx.moveTo(x,y+7);ctx.lineTo(x+6,y+1);ctx.lineTo(x+11,y+7);ctx.stroke();
      }
      ctx.restore();
    }
    this.effects = (this.effects || []).filter(e => now-e.start < e.duration);
    for (const e of this.effects) {
      const p=(now-e.start)/e.duration;
      const alpha=Math.max(0,1-p);
      ctx.save();
      ctx.globalAlpha=alpha;
      ctx.shadowColor=e.color;ctx.shadowBlur=16;
      ctx.strokeStyle=e.color;ctx.fillStyle=e.color;ctx.lineWidth=3;
      for(const cell of e.cells){
        ctx.globalAlpha=alpha*.45;
        ctx.fillRect(cell.c*C+2,cell.r*C+2,C-4,C-4);
      }
      ctx.globalAlpha=alpha;
      ctx.lineCap="round";ctx.lineJoin="round";
      if(e.type==="storm"){
        ctx.beginPath();
        e.cells.forEach((cell,i)=>{
          const x=(cell.c+.5)*C,y=(cell.r+.5)*C;
          if(i===0)ctx.moveTo(x,y);
          else{
            const prev=e.cells[i-1];
            const px=(prev.c+.5)*C,py=(prev.r+.5)*C;
            ctx.lineTo((px+x)/2+8,(py+y)/2-9);
            ctx.lineTo(x,y);
          }
        });
        ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle="#fff";ctx.lineWidth=1.5;ctx.stroke();
      } else if(e.type==="fire"){
        const rows=[...new Set(e.cells.map(c=>c.r))];
        for(const r of rows){
          const y=(r+.5)*C;
          const end=Math.min(1,p*3)*this.boardPx;
          ctx.strokeStyle="rgba(255,100,30,.65)";ctx.lineWidth=C*.75;
          ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(end,y);ctx.stroke();
          ctx.strokeStyle="#ffe5a0";ctx.lineWidth=C*.2;ctx.stroke();
        }
      } else {
        const x=(e.center.c+.5)*C,y=(e.center.r+.5)*C;
        for(let i=0;i<3;i++){
          ctx.beginPath();
          ctx.arc(x,y,15+p*C*5+i*12,0,Math.PI*2);
          ctx.lineWidth=4-i;ctx.stroke();
        }
        for(const cell of e.cells){
          const cx=(cell.c+.5)*C,cy=(cell.r+.5)*C;
          ctx.beginPath();
          if(e.type==="earth"){
            ctx.moveTo(cx-C*.4,cy-C*.3);ctx.lineTo(cx-5,cy);ctx.lineTo(cx+4,cy-5);ctx.lineTo(cx+C*.4,cy+C*.4);
          }else if(e.type==="cyclone"||e.type==="aether"||e.type==="tidal"){
            ctx.arc(cx,cy,C*(.2+p*.35),p*8,p*8+Math.PI*1.4);
          }else{
            ctx.moveTo(cx-C*.25,cy);ctx.lineTo(cx+C*.25,cy);
            ctx.moveTo(cx,cy-C*.25);ctx.lineTo(cx,cy+C*.25);
          }
          ctx.lineWidth=2;ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // Boosters
  activateDoubleCharge() {
    this.doubleChargeTurns = 3;
    sfx.synergy();
    this.addPopup(COLS / 2, ROWS / 2, "2x DRAGON CHARGE (3t)", "#c084fc");
  }

  async activateRowCleave() {
    if (this.busy) return false;
    this.busy = true;
    const rowIdx = Math.floor(ROWS / 2);
    const cells = [];
    for (let c = 0; c < COLS; c++) cells.push({ r: rowIdx, c });
    sfx.forge();
    this.shake = 7;
    await this.resolveClear([{ el: this.activeDragonElement, cells, dir: "h" }], 2, true);
    const m = this.findMatches();
    if (m.length > 0) await this.resolveMatchesLoop(m);
    this.finishTurn();
    return true;
  }

  activateAetherShuffle() {
    if (this.busy) return false;
    this.initBoard();
    const r = Math.floor(ROWS / 2);
    const c = Math.floor(COLS / 2);
    this.grid[r][c] = this.makeTile("aether", r, c, "nova");
    this.ensurePlayable(false);
    sfx.synergy();
    this.addPopup(COLS / 2, ROWS / 2, "✨ Aether Nova Spawned!", "#c084fc");
    return true;
  }

  spawnParticles(gx, gy, color, count = 6) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.8;
      this.particles.push({
        x: gx * this.cellPx,
        y: gy * this.cellPx,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        color: i % 2 === 0 ? color : this.trailColor,
        size: 2.5 + Math.random() * 3.5
      });
    }
  }

  addPopup(gx, gy, text, color = "#fff") {
    if(this.popups.length>=2)this.popups.splice(0,this.popups.length-1);
    this.popups.push({
      x: Math.max(48, Math.min(this.boardPx - 48, gx * this.cellPx)),
      y: Math.max(26, gy * this.cellPx),
      text,
      color,
      life: 1
    });
  }

  wait(ms) {
    const generation = this.generation;
    return new Promise((res) => setTimeout(() => {
      if (generation === this.generation) res();
    }, ms));
  }

  startLoop() {
    const loop = () => {
      if (this.canvas.offsetParent !== null) this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  render() {
    const ctx = this.ctx;
    const S = this.boardPx;
    const C = this.cellPx;
    ctx.clearRect(0, 0, S, this.boardH);

    ctx.save();
    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.85;
    }

    // Subtle grid cells
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.015)";
        ctx.fillRect(c * C + 2, r * C + 2, C - 4, C - 4);
      }
    }

    // Tiles
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r]?.[c];
        if (!t) continue;
        t.x += (t.c - t.x) * 0.32;
        t.y += (t.r - t.y) * 0.32;

        const el = ELEMENTS[t.el];
        const px = t.x * C + C / 2;
        const py = t.y * C + C / 2;
        const rad = C * 0.38;

        ctx.save();
        // Forged iron rune plate with an engraved elemental glyph
        const w = C * 0.43;
        ctx.shadowColor = el.glow;
        ctx.shadowBlur = t.special ? 13 : 5;
        ctx.beginPath();
        ctx.moveTo(px - w + 5, py - w);
        ctx.lineTo(px + w - 5, py - w);
        ctx.lineTo(px + w, py - w + 5);
        ctx.lineTo(px + w, py + w - 5);
        ctx.lineTo(px + w - 5, py + w);
        ctx.lineTo(px - w + 5, py + w);
        ctx.lineTo(px - w, py + w - 5);
        ctx.lineTo(px - w, py - w + 5);
        ctx.closePath();
        const grad = ctx.createLinearGradient(px, py - w, px, py + w);
        grad.addColorStop(0, "#4a4547");
        grad.addColorStop(.22, el.bg);
        grad.addColorStop(1, "#17151b");
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.shadowBlur=0;
        ctx.strokeStyle = t.special ? "#fff1c1" : "#82705a";
        ctx.lineWidth = t.special ? 2.3 : 1.5;
        ctx.stroke();

        ctx.strokeStyle = "rgba(255,255,255,.09)";
        ctx.lineWidth=1;
        ctx.strokeRect(px-w+4,py-w+4,w*2-8,w*2-8);
        ctx.fillStyle="#a58b68";
        for (const [dx,dy] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
          ctx.fillRect(px+dx*(w-4)-1,py+dy*(w-4)-1,2,2);
        }

        ctx.shadowColor=el.color;
        ctx.shadowBlur=9;
        drawGlyph(ctx,t.el,px,py,C*.27,el.color);
        ctx.shadowBlur=0;
        drawGlyph(ctx,t.el,px,py,C*.27,el.color);

        if (this.boostedElement === t.el) {
          ctx.fillStyle="#fbbf24";
          ctx.fillRect(px-C*.13,py+w-3,C*.26,2);
        }
        if (t.special) {
          ctx.strokeStyle="#fff5d6";ctx.fillStyle="#fff5d6";ctx.lineWidth=1.6;
          ctx.beginPath();
          if(t.special==="nova"){
            ctx.arc(px,py,w-3,0,Math.PI*2);
          }else if(t.special==="lineH"){
            ctx.moveTo(px-w+3,py+w-7);ctx.lineTo(px+w-3,py+w-7);
          }else{
            ctx.moveTo(px+w-6,py-w+3);ctx.lineTo(px+w-6,py+w-3);
          }
          ctx.stroke();
        }

        // Selection ring
        if (this.selected && this.selected.r === r && this.selected.c === c) {
          ctx.strokeStyle = "#fbbf24";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(px - rad - 3, py - rad - 3, rad * 2 + 6, rad * 2 + 6, rad * 0.5);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    this.drawAbilityEffects(ctx);

    // Popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 0.9;
      pop.life -= 0.022;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, pop.life * 1.4);
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#000000aa";
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }
}
