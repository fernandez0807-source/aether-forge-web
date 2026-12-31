// 2-5 Player Multiplayer Engine:
// 1) Online Rooms via PeerJS (WebRTC, host-authoritative) with short room code & share link
//    + automatic BroadcastChannel local-origin fallback if public broker is unreachable
// 2) Local Pass-and-Play Fallback (2-5 players taking turns on one phone)

const AI_NAMES = [
  { name: "ValkyrieAI", dragonName: "Aurelion", dragonId: "aether_aurel", dragonIcon: "🐉", team: [{id:"aether_aurel",stage:2,power:240},{id:"fire_pyrax",stage:1,power:120},{id:"storm_volthar",stage:1,power:130}], dragonElement: "aether", dragonStage: 2, frame: "frame_astral_crest", aura: "aura_astral_ring", vip: true,  power: 240 },
  { name: "CinderBot",  dragonName: "Pyrax",     dragonId: "fire_pyrax", dragonIcon: "🐉", team: [{id:"fire_pyrax",stage:2,power:190},{id:"nature_verdanth",stage:1,power:115},{id:"water_glacira",stage:1,power:110}], dragonElement: "fire",   dragonStage: 2, frame: "frame_forge_lord",   aura: "aura_ember_halo",  vip: false, power: 190 },
  { name: "TideAI",     dragonName: "Glacira",   dragonId: "water_glacira", dragonIcon: "🐉", team: [{id:"water_glacira",stage:2,power:185},{id:"storm_volthar",stage:1,power:130},{id:"nature_verdanth",stage:1,power:115}], dragonElement: "water",  dragonStage: 2, frame: "frame_iron",         aura: "aura_tidal_mist",  vip: false, power: 185 },
  { name: "TerraBot",   dragonName: "Orynth",     dragonId: "earth_orynth", dragonIcon: "🐉", team: [{id:"earth_orynth",stage:2,power:205},{id:"fire_pyrax",stage:1,power:120},{id:"aether_luminar",stage:1,power:135}], dragonElement: "earth",  dragonStage: 2, frame: "frame_forge_lord",   aura: "aura_none",        vip: false, power: 205 }
];

function genRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export class MultiplayerManager {
  constructor(callbacks = {}) {
    this.cb = callbacks; // onUpdate(roomState), onMatchStart(payload), onMatchEnd(results), onStatus(msg)
    this.peer = null;
    this.conns = new Map(); // host: peerId -> DataConnection
    this.hostConn = null;   // guest: DataConnection to host
    this.bc = null;         // BroadcastChannel fallback for same-origin tabs
    this.myId = "p_" + Math.random().toString(36).slice(2, 9);
    this.role = null;       // "host" | "guest" | "local"
    this.transport = "";
    this.timerId = null;
    this.aiInterval = null;
    this.room = null;
  }

  getShareUrl(code) {
    const url = new URL(window.location.href);
    url.searchParams.set("room", code);
    return url.toString();
  }

  disconnect() {
    if (this.timerId) clearInterval(this.timerId);
    if (this.aiInterval) clearInterval(this.aiInterval);
    this.timerId = null;
    this.aiInterval = null;
    for (const c of this.conns.values()) {
      try { c.close(); } catch {}
    }
    this.conns.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch {}
      this.bc = null;
    }
    this.role = null;
    this.room = null;
    this.transport = "";
    this.emit();
  }

  emit() {
    this.cb.onUpdate?.(this.room ? { ...this.room, role: this.role, myId: this.myId, transport: this.transport } : null);
  }

  // ==================== ONLINE HOST ====================
  async hostOnlineRoom(profile, { maxPlayers = 4, mode = "race" } = {}) {
    this.disconnect();
    const code = genRoomCode();
    this.role = "host";
    this.transport = "Connecting PeerJS...";
    this.room = {
      code,
      mode, // "race" | "coop"
      maxPlayers: Math.max(2, Math.min(5, maxPlayers)),
      status: "lobby", // "lobby" | "playing" | "finished"
      seed: Math.floor(Math.random() * 1e9),
      timeLeft: 60,
      coopTarget: 3500,
      players: [
        {
          id: this.myId,
          isHost: true,
          isAI: false,
          score: 0,
          revived: false,
          ...profile
        }
      ]
    };
    this.emit();

    // Setup BroadcastChannel alongside PeerJS so same-origin tabs always connect instantly
    this.setupBroadcastChannel(code);

    // Setup real PeerJS WebRTC room
    if (typeof window.Peer !== "undefined") {
      const peerId = `aether-forge-room-${code}`;
      try {
        this.peer = new window.Peer(peerId, {
          debug: 0,
          config: {
            iceServers: [
              { urls: "stun:stun.l.google.com:19302" },
              { urls: "stun:stun1.l.google.com:19302" }
            ]
          }
        });
        this.peer.on("open", () => {
          this.transport = "Online P2P (PeerJS WebRTC)";
          this.cb.onStatus?.(`Room ${code} live online! Share code or link.`);
          this.emit();
        });
        this.peer.on("connection", (conn) => {
          this.conns.set(conn.peer, conn);
          conn.on("data", (msg) => this.handleHostMessage(msg, conn));
          conn.on("close", () => {
            this.conns.delete(conn.peer);
          });
        });
        this.peer.on("error", (err) => {
          this.transport = "Local Tab Sync (PeerJS offline)";
          this.cb.onStatus?.(`PeerJS broker busy (${err.type}); local tab sync & Pass-and-Play ready.`);
          this.emit();
        });
      } catch {
        this.transport = "Local Tab Sync";
        this.emit();
      }
    } else {
      this.transport = "Local Tab Sync";
      this.emit();
    }
    return code;
  }

  // ==================== ONLINE GUEST ====================
  async joinOnlineRoom(rawCode, profile) {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 4) {
      this.cb.onStatus?.("Enter a valid 5-character room code.");
      return false;
    }
    this.disconnect();
    this.role = "guest";
    this.transport = "Joining room...";
    this.room = {
      code,
      mode: "race",
      maxPlayers: 4,
      status: "connecting",
      seed: 0,
      timeLeft: 60,
      coopTarget: 3500,
      players: [{ id: this.myId, isHost: false, isAI: false, score: 0, revived: false, ...profile }]
    };
    this.emit();

    const joinPayload = {
      type: "join",
      player: { id: this.myId, isHost: false, isAI: false, score: 0, revived: false, ...profile }
    };

    // 1. Try BroadcastChannel immediately (instant if same browser/origin)
    this.setupBroadcastChannel(code);
    if (this.bc) {
      this.bc.postMessage({ from: this.myId, ...joinPayload });
    }

    // 2. Try PeerJS WebRTC to host peer
    if (typeof window.Peer !== "undefined") {
      try {
        this.peer = new window.Peer(undefined, {
          debug: 0,
          config: {
            iceServers: [
              { urls: "stun:stun.l.google.com:19302" },
              { urls: "stun:stun1.l.google.com:19302" }
            ]
          }
        });
        this.peer.on("open", () => {
          const hostPeerId = `aether-forge-room-${code}`;
          const conn = this.peer.connect(hostPeerId, { reliable: true });
          this.hostConn = conn;
          conn.on("open", () => {
            this.transport = "Online P2P (PeerJS WebRTC)";
            conn.send(joinPayload);
            this.emit();
          });
          conn.on("data", (msg) => this.handleGuestMessage(msg));
          conn.on("error", () => {
            if (this.room?.status === "connecting") {
              this.cb.onStatus?.("Could not reach host via PeerJS. Check code or use Pass-and-Play.");
            }
          });
        });
        this.peer.on("error", () => {
          if (this.room?.status === "connecting" && this.transport === "Joining room...") {
            this.transport = "Local Tab Sync";
            this.emit();
          }
        });
      } catch {}
    }
    return true;
  }

  setupBroadcastChannel(code) {
    if (typeof BroadcastChannel === "undefined") return;
    this.bc = new BroadcastChannel(`aether_forge_mp_${code}`);
    this.bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.from === this.myId) return;
      if (this.role === "host") {
        this.handleHostMessage(msg, null);
      } else if (this.role === "guest") {
        if (this.transport === "Joining room...") this.transport = "Local Tab Sync";
        this.handleGuestMessage(msg);
      }
    };
  }

  broadcastFromHost(msg) {
    for (const conn of this.conns.values()) {
      if (conn.open) {
        try { conn.send(msg); } catch {}
      }
    }
    if (this.bc) {
      try { this.bc.postMessage({ from: this.myId, ...msg }); } catch {}
    }
  }

  sendToHost(msg) {
    if (this.role === "host") {
      this.handleHostMessage(msg, null);
      return;
    }
    if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(msg); } catch {}
    }
    if (this.bc) {
      try { this.bc.postMessage({ from: this.myId, ...msg }); } catch {}
    }
  }

  handleHostMessage(msg, conn) {
    if (!this.room) return;
    if (msg.type === "join") {
      if (this.room.status !== "lobby") {
        const err = { type: "error", message: "Match already started." };
        if (conn?.open) conn.send(err);
        return;
      }
      const exists = this.room.players.find((p) => p.id === msg.player.id);
      if (!exists && this.room.players.length < this.room.maxPlayers) {
        this.room.players.push(msg.player);
      }
      this.broadcastFromHost({ type: "state", room: this.room });
      this.emit();
    } else if (msg.type === "score") {
      const p = this.room.players.find((x) => x.id === msg.playerId);
      if (p) {
        if (this.room.status !== "playing") return;
        const score = Number(msg.score);
        if (!Number.isFinite(score)) return;
        p.score = Math.max(0, Math.round(score));
        if (msg.revived) p.revived = true;
        if (!this.checkOnlineCompletion()) {
          this.broadcastFromHost({ type: "state", room: this.room });
          this.emit();
        }
      }
    } else if (msg.type === "ability") {
      const p = this.room.players.find(x => x.id === msg.playerId);
      if (p && this.room.status === "playing") {
        p.abilityCount = (p.abilityCount || 0) + 1;
        p.lastAbility = String(msg.name || "").slice(0,60);
        p.abilityDragon = msg.dragonId;
        this.broadcastFromHost({ type: "state", room: this.room });
        this.emit();
      }
    }
  }

  reportAbility(dragonId, name) {
    if (this.room && this.role !== "local") this.sendToHost({type:"ability",playerId:this.myId,dragonId,name});
  }

  checkOnlineCompletion() {
    if (!this.room || this.room.status !== "playing") return false;
    if (this.room.mode === "coop") {
      const total=this.room.players.reduce((s,p)=>s+p.score,0);
      if(total>=this.room.coopTarget){this.endOnlineMatch();return true;}
    } else {
      const winner=this.room.players.find(p=>p.score>=3000);
      if(winner){this.room.winnerId=winner.id;this.endOnlineMatch();return true;}
    }
    return false;
  }

  endOnlineMatch() {
    if(!this.room || this.room.status!=="playing")return;
    this.room.status="finished";
    if(this.timerId)clearInterval(this.timerId);
    this.timerId=null;
    this.broadcastFromHost({type:"state",room:this.room});
    this.emit();
    this.cb.onMatchEnd?.(this.buildResults());
  }

  handleGuestMessage(msg) {
    if (msg.type === "error") {
      this.cb.onStatus?.(msg.message);
      return;
    }
    if (msg.type === "state") {
      const prevStatus = this.room?.status;
      this.room = msg.room;
      this.emit();
      if (prevStatus !== "playing" && this.room.status === "playing") {
        this.cb.onMatchStart?.({
          seed: this.room.seed,
          mode: this.room.mode,
          timeLeft: this.room.timeLeft,
          coopTarget: this.room.coopTarget
        });
      }
      if (prevStatus !== "finished" && this.room.status === "finished") {
        this.cb.onMatchEnd?.(this.buildResults());
      }
    }
  }

  setHostConfig({ maxPlayers, mode }) {
    if (this.role !== "host" || !this.room || this.room.status !== "lobby") return;
    if (maxPlayers) this.room.maxPlayers = Math.max(2, Math.min(5, Number(maxPlayers)));
    if (mode) {
      this.room.mode = mode;
      this.room.coopTarget = this.room.maxPlayers * 950;
    }
    this.broadcastFromHost({ type: "state", room: this.room });
    this.emit();
  }

  fillWithAI() {
    if (this.role !== "host" || !this.room || this.room.status !== "lobby") return;
    let aiIdx = 0;
    while (this.room.players.length < this.room.maxPlayers && aiIdx < AI_NAMES.length) {
      const ai = AI_NAMES[aiIdx++];
      if (!this.room.players.some((p) => p.name === ai.name)) {
        this.room.players.push({
          id: "ai_" + aiIdx,
          isHost: false,
          isAI: true,
          score: 0,
          revived: false,
          ...ai
        });
      }
    }
    this.broadcastFromHost({ type: "state", room: this.room });
    this.emit();
  }

  startOnlineMatch() {
    if (this.role !== "host" || !this.room || this.room.status !== "lobby") return false;
    // Automatically fill empty seats with AI so 1..4 humans can start immediately
    this.fillWithAI();
    this.room.status = "playing";
    this.room.seed = Math.floor(Math.random() * 1e9);
    this.room.timeLeft = 90;
    this.room.coopTarget = this.room.players.length * 1200;
    this.room.winnerId = null;
    for (const p of this.room.players) {
      p.score = 0;
      p.revived = false;
    }
    this.broadcastFromHost({ type: "state", room: this.room });
    this.emit();
    this.cb.onMatchStart?.({
      seed: this.room.seed,
      mode: this.room.mode,
      timeLeft: this.room.timeLeft,
      coopTarget: this.room.coopTarget
    });

    // Host-authoritative countdown & AI score simulation
    this.timerId = setInterval(() => {
      if (!this.room || this.room.status !== "playing") return;
      this.room.timeLeft -= 1;
      // AI players score smoothly
      for (const p of this.room.players) {
        if (p.isAI && Math.random() < 0.55) {
          p.score += Math.round(20 + Math.random() * 35);
        }
      }
      if (this.checkOnlineCompletion()) return;
      if (this.room.timeLeft <= 0) {
        this.room.timeLeft = 0;
        this.room.status = "finished";
        clearInterval(this.timerId);
        this.timerId = null;
        this.broadcastFromHost({ type: "state", room: this.room });
        this.emit();
        this.cb.onMatchEnd?.(this.buildResults());
      } else {
        this.broadcastFromHost({ type: "state", room: this.room });
        this.emit();
      }
    }, 1000);
    return true;
  }

  reportMyScore(score, revived = false) {
    if (!this.room) return;
    if (this.role === "local") {
      const p = this.room.players[this.room.turnIndex];
      if (p) {
        p.score = score;
        if (revived) p.revived = true;
      }
      this.emit();
      return;
    }
    this.sendToHost({ type: "score", playerId: this.myId, score, revived });
  }

  buildResults() {
    if (!this.room) return null;
    const sorted = [...this.room.players].sort((a, b) => b.score - a.score);
    const totalScore = sorted.reduce((s, p) => s + p.score, 0);
    const coopWin = this.room.mode === "coop" && totalScore >= this.room.coopTarget;
    const myRank = sorted.findIndex((p) => p.id === this.myId) + 1;
    return {
      mode: this.room.mode,
      sorted,
      totalScore,
      coopTarget: this.room.coopTarget,
      coopWin,
      myRank: myRank || 1,
      isLocal: this.role === "local"
    };
  }

  // ==================== LOCAL PASS-AND-PLAY FALLBACK ====================
  startLocalPassAndPlay(names, mode = "race", hostProfile = {}) {
    this.disconnect();
    this.role = "local";
    this.transport = "Local Pass-and-Play";
    const cleanNames = names.slice(0, 5).map((n, i) => n.trim() || `Player ${i + 1}`);
    this.room = {
      code: "LOCAL",
      mode,
      maxPlayers: cleanNames.length,
      status: "handoff", // "handoff" | "playing" | "finished"
      seed: Math.floor(Math.random() * 1e9),
      turnIndex: 0,
      movesPerTurn: 10,
      coopTarget: cleanNames.length * 750,
      players: cleanNames.map((name, i) => ({
        id: i === 0 ? this.myId : `local_${i}`,
        name,
        isHost: i === 0,
        isAI: false,
        score: 0,
        revived: false,
        dragonName: i === 0 ? hostProfile.dragonName || "Pyrax" : ["Glacira", "Verdanth", "Volthar", "Luminar"][(i - 1) % 4],
        dragonId: i === 0 ? hostProfile.dragonId || "fire_pyrax" : ["water_glacira","nature_verdanth","storm_volthar","aether_luminar"][(i-1)%4],
        dragonStage: i === 0 ? hostProfile.dragonStage || 1 : 1,
        look: i === 0 ? hostProfile.look || "look_natural" : "look_natural",
        dragonIcon: "🐉",
        team: i === 0 ? hostProfile.team : undefined,
        frame: i === 0 ? hostProfile.frame || "frame_iron" : "frame_iron",
        aura: i === 0 ? hostProfile.aura || "aura_none" : "aura_none",
        vip: i === 0 ? Boolean(hostProfile.vip) : false
      }))
    };
    this.emit();
  }

  beginLocalTurn() {
    if (this.role !== "local" || !this.room) return;
    this.room.status = "playing";
    this.emit();
    this.cb.onMatchStart?.({
      seed: this.room.seed,
      mode: this.room.mode,
      movesPerTurn: this.room.movesPerTurn,
      localPlayer: this.room.players[this.room.turnIndex],
      coopTarget: this.room.coopTarget
    });
  }

  finishLocalTurn(finalScore) {
    if (this.role !== "local" || !this.room) return;
    this.room.players[this.room.turnIndex].score = finalScore;
    if (this.room.turnIndex + 1 < this.room.players.length) {
      this.room.turnIndex += 1;
      this.room.status = "handoff";
      this.emit();
    } else {
      this.room.status = "finished";
      this.emit();
      this.cb.onMatchEnd?.(this.buildResults());
    }
  }
}
