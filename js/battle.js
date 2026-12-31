// Live battle scene: dragon team versus enemies, with animated combat.
import { ELEMENTS, DRAGONS_CATALOG, effectiveness, weaknessOf } from "./dragons.js";
import { drawDragon, drawEnemy, drawGlyph } from "./art.js";

export class BattleScene {
  constructor(canvas, getCombat, onTap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.getCombat = getCombat;
    this.onTap = onTap;
    this.fx = [];
    this.texts = [];
    this.anims = {};
    this.enemyHit = -1000;
    this.enemyAttack = -1000;
    this.banner = null;
    this.slots = [];
    this.w = 380;
    this.h = 340;
    canvas.addEventListener("pointerup", e => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      let chosen = -1, best = Infinity;
      if(y >= this.h-43 && this.slots.length) {
        const idx=Math.min(this.slots.length-1,Math.max(0,Math.floor((x-4)/((this.w-8)/this.slots.length))));
        this.onTap(idx);
        return;
      }
      this.slots.forEach((s, i) => {
        const d = Math.hypot(x - s.x, y - s.y);
        if (d < s.size * .68 && d < best) { best = d; chosen = i; }
      });
      if (chosen >= 0) this.onTap(chosen);
    });
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    const loop = () => {
      if (canvas.offsetParent !== null) this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.w = rect.width; this.h = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clear() {
    this.fx = []; this.texts = []; this.anims = {}; this.banner = null;
  }

  showBanner(text, color = "#fbbf24") {
    this.banner = { text, color, start: performance.now() };
  }

  layout(count) {
    const w=this.w,h=this.h;
    const size=Math.min(w*.37,h*.36);
    if(count===1) return [{x:w*.30,y:h*.51,size:size*1.4}];
    if(count===2) return [
      {x:w*.42,y:h*.36,size:size*1.12},
      {x:w*.23,y:h*.68,size:size*1.08}
    ];
    return [
      {x:w*.43,y:h*.355,size:size*.94},
      {x:w*.17,y:h*.55,size:size*.88},
      {x:w*.45,y:h*.715,size:size*.96}
    ].slice(0,count);
  }

  enemyPos() {
    const c=this.getCombat();
    const boss=c?.enemy?.boss;
    return {x:this.w*.79,y:this.h*.51,size:Math.min(this.w*(boss?.41:.36),this.h*(boss?.43:.37))};
  }

  attack(index, element, damage, ability=false, opts={}) {
    const now=performance.now();
    const delay=opts.delay || 0;
    this.fx.push({
      kind:"dragon", index, element, damage, ability,
      start:now+delay, duration:ability?850:560,
      ally:Boolean(opts.ally), trail:opts.trail || null, hit:false,
      label:opts.label || "", enemy:opts.enemy || null
    });
  }

  counterattack(index, element, damage, shielded=false) {
    this.enemyAttack=performance.now();
    this.fx.push({kind:"enemy",index,element,damage,start:performance.now(),duration:650,hit:false,shielded});
  }

  float(text,x,y,color) {
    this.texts.push({text,x,y,color,start:performance.now()});
  }

  heal(index,amount) {
    const s=this.slots[index];
    if(s) this.float("+"+amount,s.x,s.y-s.size*.35,"#86efac");
  }

  bar(ctx,x,y,w,h,value,color,bg="rgba(5,7,15,.85)") {
    ctx.fillStyle=bg;ctx.fillRect(x-1,y-1,w+2,h+2);
    ctx.fillStyle=color;ctx.fillRect(x,y,Math.max(0,Math.min(1,value))*w,h);
  }

  text(ctx,text,x,y,size=11,color="#fff",align="center",weight=700) {
    ctx.font=weight+" "+size+"px system-ui, sans-serif";
    ctx.textAlign=align;ctx.textBaseline="middle";
    ctx.lineWidth=3;ctx.strokeStyle="rgba(5,6,14,.9)";
    ctx.strokeText(text,x,y);
    ctx.fillStyle=color;ctx.fillText(text,x,y);
  }

  render() {
    const c=this.getCombat();
    if(!c)return;
    const ctx=this.ctx,w=this.w,h=this.h,now=performance.now(),t=now/1000;
    const enemy=c.enemy;
    const ec=(ELEMENTS[enemy?.element]||ELEMENTS.aether).color;

    // Forge arena background
    const g=ctx.createLinearGradient(0,0,w,h);
    g.addColorStop(0,"#171329");g.addColorStop(.55,"#21172b");g.addColorStop(1,c.bg||"#321b20");
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);

    ctx.fillStyle="rgba(255,255,255,.035)";
    ctx.beginPath();ctx.moveTo(0,h*.58);
    for(let i=0;i<=8;i++) ctx.lineTo(i*w/8,h*(.30+((i*37)%7)/45));
    ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.fill();

    // Ruined forge arches
    for(let i=0;i<4;i++){
      const x=w*(i+.1)/3.5;
      ctx.fillStyle="rgba(8,8,18,.42)";
      ctx.fillRect(x,h*.18,w*.055,h*.66);
      ctx.fillStyle="rgba(180,130,90,.10)";
      ctx.fillRect(x-4,h*.18,w*.055+8,7);
    }
    ctx.save();
    ctx.translate(w*.72,h*.48);
    ctx.strokeStyle=ec+"30";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,h*.38,0,Math.PI*2);ctx.stroke();
    ctx.rotate(t*.08);
    for(let i=0;i<8;i++){
      ctx.rotate(Math.PI/4);
      drawGlyph(ctx,Object.keys(ELEMENTS)[i%6],0,-h*.34,6,ec+"55");
    }
    ctx.restore();

    const floor=ctx.createLinearGradient(0,h*.65,0,h);
    floor.addColorStop(0,"#100d19");floor.addColorStop(1,"#261714");
    ctx.fillStyle=floor;
    ctx.beginPath();ctx.moveTo(0,h*.80);ctx.lineTo(w,h*.73);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.fill();
    ctx.strokeStyle="rgba(255,130,60,.22)";ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(0,h*.80);ctx.lineTo(w*.3,h*.84);ctx.lineTo(w*.48,h*.78);ctx.lineTo(w*.7,h*.83);ctx.lineTo(w,h*.76);ctx.stroke();

    for(let i=0;i<18;i++){
      const x=((i*73.1+Math.sin(t*.5+i)*12)%w+w)%w;
      const y=h-((t*(12+i%5*3)+i*47)%h);
      ctx.fillStyle=i%2?"rgba(255,170,80,.45)":"rgba(192,132,252,.35)";
      ctx.fillRect(x,y,1.8,1.8);
    }

    const team=c.team||[];
    this.slots=this.layout(team.length);
    const ep=this.enemyPos();

    // Enemy
    if(enemy){
      const hitAge=(now-this.enemyHit)/350;
      const hit=hitAge>=0&&hitAge<1;
      const atkAge=(now-this.enemyAttack)/500;
      const lunge=atkAge>=0&&atkAge<1?-Math.sin(atkAge*Math.PI)*25:0;
      const knock=hit?Math.sin(hitAge*Math.PI)*12:0;
      ctx.fillStyle="rgba(0,0,0,.4)";
      ctx.beginPath();ctx.ellipse(ep.x,ep.y+ep.size*.43,ep.size*.38,ep.size*.08,0,0,Math.PI*2);ctx.fill();
      drawEnemy(ctx,ep.x+knock+lunge,ep.y,ep.size,enemy,t,{flash:hit&&hitAge<.28});
      if(c.frozen>0){
        ctx.strokeStyle="rgba(165,230,255,.8)";ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(ep.x,ep.y,ep.size*.48,0,Math.PI*2);ctx.stroke();
        this.text(ctx,"FROZEN",ep.x,ep.y+ep.size*.48,10,"#a5f3fc");
      }
    }

    // Draw rear dragons first
    const order=team.map((_,i)=>i).sort((a,b)=>this.slots[a].y-this.slots[b].y);
    for(const i of order){
      const d=team[i],s=this.slots[i];
      let lunge=0,attacking=false;
      for(const f of this.fx){
        if(f.kind==="dragon"&&!f.ally&&f.index===i&&now>=f.start&&now<f.start+f.duration){
          const p=(now-f.start)/f.duration;
          lunge=Math.max(lunge,Math.sin(Math.min(1,p*1.5)*Math.PI)* (f.ability?28:16));
          attacking=true;
        }
      }
      const hurt=(this.anims["hurt"+i]||0);
      const hurtAge=(now-hurt)/400;
      const hurtOffset=hurt&&hurtAge<1?-Math.sin(hurtAge*Math.PI)*12:0;
      const ready=d.charge>=100&&d.hp>0;

      ctx.save();
      ctx.fillStyle="rgba(0,0,0,.38)";
      ctx.beginPath();ctx.ellipse(s.x,s.y+s.size*.40,s.size*.34,s.size*.075,0,0,Math.PI*2);ctx.fill();
      if(ready){
        ctx.strokeStyle=ELEMENTS[d.element].color;
        ctx.lineWidth=2.5;
        ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=14;
        ctx.globalAlpha=.65+.35*Math.sin(t*6);
        ctx.beginPath();ctx.ellipse(s.x,s.y+s.size*.39,s.size*.43,s.size*.12,0,0,Math.PI*2);ctx.stroke();
      }
      if(c.shield>0&&d.hp>0){
        ctx.strokeStyle="rgba(224,180,92,.55)";ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(s.x,s.y,s.size*.46,0,Math.PI*2);ctx.stroke();
      }
      ctx.restore();

      const aura=c.aura||null;
      drawDragon(ctx,s.x+lunge+hurtOffset,s.y,s.size,{
        id:d.id,stage:d.stage,look:d.look!==undefined?d.look:c.look,
        time:t,phase:i*1.3,attack:attacking,aura,alpha:d.hp>0?1:.25,
        flash:Boolean(hurt&&hurtAge<1&&hurtAge<.45)
      });
    }

    // Combat effects
    for(const f of this.fx){
      if(now<f.start)continue;
      const p=Math.min(1,(now-f.start)/f.duration);
      const color=ELEMENTS[f.element]?.color||"#fff";
      const s=f.ally?{x:w*.08,y:h*.15+(f.index%5)*12,size:30}:(this.slots[f.index]||{x:w*.3,y:h*.5,size:80});
      let sx,sy,tx,ty;
      if(f.kind==="dragon"){
        sx=s.x+s.size*.38;sy=s.y-s.size*.15;tx=ep.x-8;ty=ep.y;
      }else{
        sx=ep.x-ep.size*.2;sy=ep.y;tx=s.x;ty=s.y;
      }
      const travel=Math.min(1,p/.55);
      ctx.save();
      ctx.shadowColor=color;ctx.shadowBlur=15;
      if(p<.8){
        ctx.globalAlpha=p<.55?1:Math.max(0,1-(p-.55)/.25);
        const x=sx+(tx-sx)*travel,y=sy+(ty-sy)*travel;
        if(f.element==="storm"){
          ctx.strokeStyle=color;ctx.lineWidth=f.ability?5:2.5;
          ctx.beginPath();ctx.moveTo(sx,sy);
          for(let k=1;k<=6;k++){
            const q=k/6*travel;
            ctx.lineTo(sx+(tx-sx)*q,sy+(ty-sy)*q+(k<6?Math.sin(k*8+now*.04)*9:0));
          }
          ctx.stroke();
          ctx.strokeStyle="#fff";ctx.lineWidth=1;ctx.stroke();
        }else if(f.element==="fire"||f.element==="water"||f.ability){
          const count=f.ability?16:10;
          for(let k=0;k<count;k++){
            const q=Math.max(0,travel-k*.035);
            const px=sx+(tx-sx)*q;
            const py=sy+(ty-sy)*q+Math.sin(k*2.4+now*.015)*(2+k*.45);
            ctx.fillStyle=k%3===0?(f.trail||"#fff4dc"):color;
            ctx.beginPath();ctx.arc(px,py,(f.ability?10:6)*(1-k/(count+3)),0,Math.PI*2);ctx.fill();
          }
        }else{
          ctx.fillStyle=color;
          ctx.beginPath();ctx.arc(x,y-Math.sin(travel*Math.PI)*18,f.kind==="enemy"?10:7,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle=color;ctx.globalAlpha*=.5;ctx.lineWidth=3;
          ctx.beginPath();ctx.moveTo(x-(tx-sx)*.15,y-(ty-sy)*.15-Math.sin(travel*Math.PI)*18);
          ctx.lineTo(x,y-Math.sin(travel*Math.PI)*18);ctx.stroke();
        }
      }
      if(p>=.5&&!f.hit){
        f.hit=true;
        if(f.kind==="dragon"){
          this.enemyHit=now;
          const jitter=((this.texts.length%3)-1)*10;
          this.float((f.label?f.label+" ":"")+f.damage,ep.x+jitter,Math.max(100,ep.y-ep.size*.12-(this.texts.length%4)*30),f.ability?"#fde68a":"#fff");
        }else{
          this.anims["hurt"+f.index]=now;
          this.float((f.shielded?"Shield ":"")+"-"+f.damage,s.x,s.y-s.size*.3,"#fda4af");
        }
      }
      if(p>=.5){
        const q=(p-.5)/.5;
        ctx.globalAlpha=Math.max(0,1-q);
        ctx.strokeStyle=color;ctx.lineWidth=f.ability?5:2.5;
        ctx.beginPath();ctx.arc(tx,ty,8+q*(f.ability?75:35),0,Math.PI*2);ctx.stroke();
        for(let k=0;k<(f.ability?12:6);k++){
          const a=k*2.399;
          ctx.fillStyle=color;
          ctx.fillRect(tx+Math.cos(a)*q*(f.ability?80:40),ty+Math.sin(a)*q*(f.ability?80:40),3,3);
        }
      }
      ctx.restore();
    }
    this.fx=this.fx.filter(f=>now<f.start+f.duration);

    // Dedicated team status strip keeps health and charge readable.
    ctx.fillStyle="rgba(9,8,20,.94)";
    ctx.fillRect(0,h-43,w,43);
    ctx.fillStyle="rgba(214,170,110,.35)";
    ctx.fillRect(0,h-43,w,1);
    team.forEach((d,i)=>{
      const gap=4;
      const bw=(w-8-gap*(team.length-1))/Math.max(1,team.length);
      const bx=4+i*(bw+gap);
      const by=h-40;
      const col=ELEMENTS[d.element].color;
      const ready=d.charge>=100&&d.hp>0;
      ctx.fillStyle=ready?"rgba(92,66,24,.95)":"rgba(28,25,45,.95)";
      ctx.fillRect(bx,by,bw,37);
      ctx.strokeStyle=ready?"#fde68a":d.hp<=0?"#475569":col+"88";
      ctx.lineWidth=1;
      ctx.strokeRect(bx+.5,by+.5,bw-1,36);
      const mult=enemy?effectiveness(d.element,enemy.element):1;
      this.text(ctx,d.name,bx+5,by+10,10,d.hp<=0?"#94a3b8":"#f8fafc","left",800);
      if(d.hp<=0)this.text(ctx,"DOWN",bx+bw-5,by+10,9,"#fda4af","right",800);
      else if(mult!==1)this.text(ctx,mult>1?"1.5×":"0.7×",bx+bw-5,by+10,10,mult>1?"#86efac":"#fda4af","right",800);

      this.bar(ctx,bx+6,by+19,bw-12,5,d.hp/d.maxHp,d.hp/d.maxHp<.3?"#fb7185":"#4ade80","#403743");
      this.bar(ctx,bx+6,by+28,bw-43,5,d.charge/100,ready?"#fff1a8":col,"#403743");
      this.text(ctx,ready?"TAP!":Math.floor(d.charge)+"%",bx+bw-5,by+30,8,ready?"#fff1a8":"#e2e8f0","right",800);
      if(d.hp<=0){
        const slot=this.slots[i];
        this.text(ctx,"DOWN",slot.x,slot.y,11,"#fda4af");
      }
    });

    // Unified header across the top of the arena.
    ctx.fillStyle="rgba(9,8,20,.96)";
    ctx.fillRect(0,0,w,enemy?64:24);
    this.text(ctx,c.title||"",9,11,10,"#e9d5ff","left",700);
    if(enemy){
      const weak=weaknessOf(enemy.element);
      this.text(ctx,(enemy.boss?"BOSS • ":"")+enemy.name,9,27,12,enemy.boss?"#fde68a":"#fff","left",800);
      this.text(ctx,Math.ceil(enemy.hp)+" / "+enemy.maxHp+" HP",w-9,27,10,"#f1f5f9","right",700);
      this.bar(ctx,10,36,w-20,8,enemy.hp/enemy.maxHp,enemy.boss?"#ef4444":"#f97316","#493540");
      const label=c.counter===1?"Enemy strikes next turn!":"Enemy strikes in "+c.counter+" turns";
      this.text(ctx,label,9,55,10,c.counter===1?"#fb7185":"#fcd9a8","left",800);
      this.text(ctx,ELEMENTS[enemy.element].name+" • weak to "+ELEMENTS[weak].name,w-9,55,10,ec,"right",800);
    }

    for(const tx of this.texts){
      const p=(now-tx.start)/950;
      if(p>=1)continue;
      ctx.save();ctx.globalAlpha=1-p*p;
      ctx.font="900 22px system-ui, sans-serif";
      const half=ctx.measureText(tx.text).width/2+5;
      this.text(ctx,tx.text,Math.max(half,Math.min(w-half,tx.x)),tx.y-p*28,p<.15?22:17,tx.color,"center",900);
      ctx.restore();
    }
    this.texts=this.texts.filter(tx=>now-tx.start<950);

    if(this.banner){
      const p=(now-this.banner.start)/1300;
      if(p>=1)this.banner=null;
      else{
        ctx.save();ctx.globalAlpha=Math.min(1,(1-p)*2);
        ctx.fillStyle="rgba(8,7,16,.65)";ctx.fillRect(0,h*.45-18,w,36);
        this.text(ctx,this.banner.text,w/2,h*.45,18,this.banner.color,"center",900);
        ctx.restore();
      }
    }
  }
}
