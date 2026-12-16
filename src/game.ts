import * as THREE from 'three';
import { groupBriefing, type BriefingEntry } from './briefing';
import { View, PILLARS, POOLS, ARENA_RADIUS, COLORS, type EnemyKind, type Theme } from './view';
import { resolveSpell, interact, SPELLS, type Glyph, type Spell, type Status, type Element, type SpellId } from './spells';
export type Phase = 'title' | 'briefing' | 'playing' | 'between' | 'dead' | 'victory' | 'paused';
export type Upgrade = 'vitality' | 'recovery' | 'focus' | 'water' | 'fire' | 'earth';
export const UPGRADES: Record<Upgrade,{name:string; description:string}> = {
  vitality:{name:'Vitality',description:'+20 maximum health and restore 20 health.'},
  recovery:{name:'Fleetstep',description:'Dodge recovers 15% faster.'},
  focus:{name:'Deep Focus',description:'Slow-time recharge improves by 20%.'},
  water:{name:'Tidal Insight',description:'Water and cold spells deal 15% more damage.'},
  fire:{name:'Ember Insight',description:'Fire spells deal 15% more damage.'},
  earth:{name:'Stoneheart',description:'Stone Ward lasts 25% longer and heal 10 health.'}
};
const UP_KEYS=Object.keys(UPGRADES) as Upgrade[];
const THEMES:Theme[]=['frost','ember','tempest'];
export const THEME_NAMES:Record<Theme,string>={frost:'Frozen Sanctum',ember:'Ember Crucible',tempest:'Tempest Court'};
interface Enemy {
  id:number; kind:EnemyKind; trait:Element; pos:THREE.Vector3; mesh:THREE.Group;
  hp:number; maxHp:number; state:'approach'|'windup'|'attack'|'recover'; timer:number;
  direction:THREE.Vector3; statuses:Map<Status,number>; burnTick:number; warning:THREE.Mesh; hpBar:THREE.Group;
}
interface Projectile {
  pos:THREE.Vector3; dir:THREE.Vector3; mesh:THREE.Mesh; ttl:number; enemy:boolean; spell?:Spell; damage:number; speed:number;
}
interface Field {
  pos:THREE.Vector3; mesh:THREE.Mesh; ttl:number; tick:number; spell:Spell; first:boolean;
}
interface Visual { mesh:THREE.Mesh; ttl:number; max:number; scale:number }
const v=(x=0,z=0)=>new THREE.Vector3(x,0,z);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const distance=(a:THREE.Vector3,b:THREE.Vector3)=>Math.hypot(a.x-b.x,a.z-b.z);
function segmentDistance(p:THREE.Vector3,a:THREE.Vector3,b:THREE.Vector3):number {
  const dx=b.x-a.x,dz=b.z-a.z, t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
  return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);
}
export function seededRandom(seed:number):()=>number {
  let n=seed>>>0; return ()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};
}
export class Game {
  phase:Phase='title';
  private previous:Phase='title';
  readonly pos=v(0,7);
  yaw=0; pitch=-0.12; hp=100; maxHp=100; encounter=1; theme:Theme='frost';
  readonly cooldowns=new Map<SpellId,number>();
  readonly upgrades=new Map<Upgrade,number>();
  readonly enemies:Enemy[]=[];
  readonly projectiles:Projectile[]=[];
  private fields:Field[]=[]; private visuals:Visual[]=[];
  private readonly globalDelay=0.32;
  private readonly knownElevated=new Set<SpellId>();
  private readonly knownSpells=new Set<SpellId>(SPELLS.filter(s=>s.parts.length===1).map(s=>s.id));
  private readonly previousPos=v(0,7);
  private readonly previousEnemies=new Map<number,THREE.Vector3>();
  private castDelay=0; private dodgeLeft=0; private dodgeCd=0; private shield=0;
  private dodgeDir=v(); private velocity=v(); private spawnId=0;
  slowBudget=1.5; slowRecharge=0; drawing=false;
  lockId:number|null=null;
  readonly keys=new Set<string>();
  sequence:Glyph[]=[];
  choices:Upgrade[]=[]; arenas:Theme[]=[];
  elapsed=0; totalDamage=0; casts=0; seed=0;
  private random:()=>number=Math.random;
  onChange:()=>void=()=>{};
  onMessage:(message:string)=>void=()=>{};
  onCast:(spell:Spell)=>void=()=>{};
  constructor(readonly view:View) {}
  start(seed=(Math.random()*0xffffffff)>>>0):void {
    this.clearWorld(); this.seed=seed; this.random=seededRandom(seed);
    this.hp=100; this.maxHp=100; this.encounter=1; this.theme='frost'; this.upgrades.clear();
    this.elapsed=0; this.totalDamage=0; this.casts=0; this.yaw=0; this.pitch=-0.12;
    this.cooldowns.clear(); this.castDelay=0; this.dodgeCd=0; this.dodgeLeft=0; this.shield=0;
    this.phase='briefing'; this.previous='playing'; this.resetInput(); this.spawnEncounter();
    this.onChange();
  }
  learnSpell(id:SpellId):void {
    const spell=SPELLS.find(s=>s.id===id);
    if(!spell)return;
    this.knownSpells.add(id);
    if(spell.elevated)this.knownElevated.add(id);
  }
  learnElevated(id:SpellId):void {this.learnSpell(id);}
  isKnown(id:SpellId):boolean {return this.knownSpells.has(id);}
  getBriefing():BriefingEntry[] {return groupBriefing(this.enemies);}
  beginEncounter():void {
    if(this.phase!=='briefing')return;
    this.resetInput();this.phase='playing';this.onChange();
  }
  abandon():void {this.clearWorld();this.resetInput();this.phase='title';this.onChange();}
  resetInput():void { this.keys.clear(); this.drawing=false; this.sequence=[]; this.lockId=null; }
  pause():void {
    if(this.phase!=='playing') return;
    this.previous=this.phase; this.phase='paused'; this.resetInput(); this.onChange();
  }
  resume():void { if(this.phase==='paused') {this.phase=this.previous;this.resetInput();this.onChange();} }
  private clearWorld():void {
    for(const e of this.enemies) {this.view.remove(e.mesh);this.view.remove(e.warning);}
    for(const p of this.projectiles) this.view.remove(p.mesh);
    for(const f of this.fields) this.view.remove(f.mesh);
    for(const f of this.visuals) this.view.remove(f.mesh);
    this.enemies.length=0;this.projectiles.length=0;this.fields=[];this.visuals=[];
  }
  private pick<T>(list:readonly T[],count:number):T[] {
    const a=[...list]; for(let i=a.length-1;i>0;i--) {const j=Math.floor(this.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]];} return a.slice(0,count);
  }
  private spawnEncounter():void {
    this.clearWorld(); this.pos.set(0,0,7); this.previousPos.copy(this.pos);this.previousEnemies.clear();this.yaw=0;this.pitch=-0.12;
    this.slowBudget=1.5;this.slowRecharge=0;this.lockId=null;this.sequence=[];this.drawing=false;
    this.cooldowns.clear();this.castDelay=0;this.dodgeLeft=0;this.dodgeCd=0;this.shield=0;
    this.view.setTheme(this.theme);
    const rosters:EnemyKind[][]=[
      ['pursuer','pursuer'], ['pursuer','pursuer','caster'],
      ['charger','pursuer','caster'], ['pursuer','caster','charger','pursuer'], ['boss']
    ];
    const roster=rosters[this.encounter-1];
    roster.forEach((kind,i)=>{
      const angle=-0.9+i*(1.8/Math.max(1,roster.length-1));
      const p=v(Math.sin(angle)*12,-Math.cos(angle)*12);
      let trait:Element=this.theme==='frost'?'cold':this.theme==='ember'?'fire':'air';
      if(i>0 && this.random()<0.28) trait=this.pick<Element>(['water','fire','earth','air'],1)[0];
      this.spawn(kind,p,trait);
    });
  }
  private spawn(kind:EnemyKind,pos:THREE.Vector3,trait:Element):void {
    const hp={pursuer:65,caster:55,charger:90,boss:360}[kind];
    const mesh=this.view.makeEnemy(kind);
    const traitRing=this.view.addRing(0.91,COLORS[trait]);traitRing.position.y=0.04;mesh.add(traitRing);
    const warning=this.view.addRing(kind==='boss'?5:kind==='caster'?0.9:1.65,0xff6359);
    warning.visible=false;
    const hpBar=new THREE.Group();
    const bg=new THREE.Mesh(new THREE.PlaneGeometry(1.1,0.1),new THREE.MeshBasicMaterial({color:0x321e2d,side:THREE.DoubleSide}));
    const fill=new THREE.Mesh(new THREE.PlaneGeometry(1.04,0.055),new THREE.MeshBasicMaterial({color:0xff7580,side:THREE.DoubleSide}));
    fill.position.z=0.01; hpBar.add(bg,fill); hpBar.position.y=2.25; mesh.add(hpBar);
    this.enemies.push({id:++this.spawnId,kind,trait,pos,mesh,hp,maxHp:hp,state:'approach',timer:0,
      direction:v(0,1),statuses:new Map(),burnTick:0,warning,hpBar});
  }
  choose(upgrade:Upgrade,theme:Theme):void {
    if(this.phase!=='between' || !this.choices.includes(upgrade) || !this.arenas.includes(theme)) return;
    this.upgrades.set(upgrade,(this.upgrades.get(upgrade)||0)+1);
    if(upgrade==='vitality') {this.maxHp+=20;this.hp=Math.min(this.maxHp,this.hp+20);}
    if(upgrade==='earth') this.hp=Math.min(this.maxHp,this.hp+10);
    this.theme=theme;this.encounter++;this.phase='briefing';this.resetInput();this.spawnEncounter();this.onChange();
  }
  private finishEncounter():void {
    this.resetInput(); this.clearWorld();
    if(this.encounter>=5) this.phase='victory';
    else {
      this.phase='between';
      this.choices=this.pick(UP_KEYS.filter(k=>(this.upgrades.get(k)||0)<3),3);
      this.arenas=this.pick(THEMES,3);
    }
    this.onChange();
  }
  private endDeath():void {
    this.hp=0;this.phase='dead';this.resetInput();this.clearWorld();this.onChange();
  }
  addGlyph(g:Glyph):void {
    if(this.phase!=='playing') return;
    if(g==='balance') this.sequence=[g];
    else {
      if(this.sequence.includes('balance')) this.sequence=[];
      if(this.sequence.length>=3) {this.onMessage('Sequence full ? Backspace to edit');return;}
      this.sequence.push(g);
    }
    this.onChange();
  }
  cast(aim:THREE.Vector3):void {
    if(this.phase!=='playing' || this.castDelay>0 || !this.sequence.length) return;
    const spell=resolveSpell(this.sequence);
    if(!spell) {this.onMessage('No spell for this combination - edit or clear');return;}
    if(spell.elevated && this.sequence.length===1 && !this.knownElevated.has(spell.id)) {
      this.onMessage('Unknown glyph - cast its base combination first');return;
    }
    this.executeSpell(spell,aim,true);
  }
  private executeSpell(spell:Spell,aim:THREE.Vector3,clearSequence:boolean):void {
    if(this.phase!=='playing' || this.castDelay>0)return;
    const remaining=this.cooldowns.get(spell.id)||0;
    if(remaining>0) {this.onMessage(spell.name+' is cooling down');return;}
    let target=aim.clone();
    if(spell.target==='lock') {
      const e=this.enemies.find(x=>x.id===this.lockId);
      if(!e) {this.onMessage('Lock a target with Q first');return;}
      target=e.pos.clone();
    }
    this.cooldowns.set(spell.id,spell.cooldown);this.castDelay=this.globalDelay;this.casts++;
    this.learnSpell(spell.id);
    if(clearSequence)this.sequence=[];
    this.onCast(spell);this.onMessage(spell.name);
    if(spell.effect==='projectile' || spell.effect==='explosive') {
      const dir=target.clone().sub(this.pos);dir.y=0;
      if(dir.lengthSq()<0.01) dir.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
      dir.normalize();this.projectiles.push({pos:this.pos.clone(),dir,mesh:this.view.makeProjectile(spell.element),ttl:2,
        enemy:false,spell,damage:spell.damage,speed:17});
    } else if(spell.effect==='shield') {
      this.shield=(spell.id==='bulwark'?5:3)*Math.pow(1.25,this.upgrades.get('earth')||0);this.visual(this.pos,2,COLORS.earth);
    } else if(spell.effect==='field') {
      if(distance(target,this.pos)>13) target.sub(this.pos).normalize().multiplyScalar(13).add(this.pos);
      target.y=0;
      const mesh=this.view.addRing(spell.radius,COLORS[spell.element]);mesh.position.set(target.x,0.06,target.z);
      this.fields.push({pos:target,mesh,ttl:2.4,tick:0,spell,first:true});
    } else {
      this.visual(this.pos,spell.radius,COLORS[spell.element]);
      for(const e of this.enemies) if(e.hp>0 && distance(e.pos,this.pos)<=spell.radius) {
        this.hit(e,spell);
        if(spell.effect==='push' && e.kind!=='boss') {
          const d=e.pos.clone().sub(this.pos).normalize();this.moveBody(e.pos,d.multiplyScalar(2.2));
        }
      }
    }
    this.onChange();
  }
  private explode(pos:THREE.Vector3,spell:Spell):void {
    this.visual(pos,spell.radius,COLORS[spell.element]);
    for(const e of this.enemies) if(e.hp>0 && distance(e.pos,pos)<=spell.radius)this.hit(e,spell);
  }
  private hit(e:Enemy,spell:Spell,scale=1):void {
    const result=interact(spell,[e.trait],[...e.statuses.keys()],scale);
    let mult=1;
    if(spell.element==='water'||spell.element==='cold') mult=Math.pow(1.15,this.upgrades.get('water')||0);
    if(spell.element==='fire') mult=Math.pow(1.15,this.upgrades.get('fire')||0);
    if((this.theme==='frost'&&spell.element==='cold') || (this.theme==='ember'&&spell.element==='fire') || (this.theme==='tempest'&&spell.element==='air')) mult*=1.15;
    const damage=result.damage*mult;
    e.hp-=damage;this.totalDamage+=damage;
    if(result.consumeWet) e.statuses.delete('wet');
    if(spell.element==='fire') e.statuses.delete('chill');
    if(result.status && e.kind!=='boss') {
      e.statuses.set(result.status,result.duration);
      if(result.status==='burn') e.burnTick=0.75;
    }
  }
  private hurt(amount:number):void {
    if(this.dodgeLeft>0 || this.shield>0 || this.phase!=='playing') return;
    this.hp-=amount;this.onChange();
    if(this.hp<=0) this.endDeath();
  }
  private visual(pos:THREE.Vector3,radius:number,color:number):void {
    const mesh=this.view.addRing(radius,color);mesh.position.set(pos.x,0.07,pos.z);
    this.visuals.push({mesh,ttl:0.45,max:0.45,scale:1});
  }
  dodge():void {
    if(this.phase!=='playing'||this.dodgeCd>0) return;
    this.dodgeDir.copy(this.movement()).normalize();
    if(this.dodgeDir.lengthSq()<0.1) this.dodgeDir.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
    this.dodgeLeft=0.25;this.dodgeCd=1.5*Math.pow(0.85,this.upgrades.get('recovery')||0);
  }
  toggleLock():void {
    if(this.lockId!==null) {this.lockId=null;this.onChange();return;}
    const forward=v(-Math.sin(this.yaw),-Math.cos(this.yaw));
    const candidates=this.enemies.filter(e=>e.hp>0 && distance(e.pos,this.pos)<16 && this.visible(this.pos,e.pos))
      .map(e=>({e,score:e.pos.clone().sub(this.pos).normalize().dot(forward)}))
      .filter(x=>x.score>0.15).sort((a,b)=>b.score-a.score);
    if(candidates.length) this.lockId=candidates[0].e.id;
    else this.onMessage('No visible target in front');
    this.onChange();
  }
  private visible(a:THREE.Vector3,b:THREE.Vector3):boolean {
    return !PILLARS.some(p=>segmentDistance(v(p.x,p.z),a,b)<p.r);
  }
  private movement():THREE.Vector3 {
    const f=(this.keys.has('KeyW')?1:0)-(this.keys.has('KeyS')?1:0);
    const r=(this.keys.has('KeyD')?1:0)-(this.keys.has('KeyA')?1:0);
    return v(-Math.sin(this.yaw)*f+Math.cos(this.yaw)*r,-Math.cos(this.yaw)*f-Math.sin(this.yaw)*r).normalize();
  }
  private moveBody(p:THREE.Vector3,delta:THREE.Vector3):void {
    p.add(delta);
    const len=Math.hypot(p.x,p.z), limit=ARENA_RADIUS-0.65;
    if(len>limit) {p.x*=limit/len;p.z*=limit/len;}
    for(const o of PILLARS) {
      const dx=p.x-o.x,dz=p.z-o.z,d=Math.hypot(dx,dz), min=o.r+0.4;
      if(d<min) {p.x=o.x+(d>0.001?dx/d:1)*min;p.z=o.z+(d>0.001?dz/d:0)*min;}
    }
  }
  // Real-time resource accounting remains independent of simulation slowdown.
  timeScale(realDt:number):number {
    if(this.phase!=='playing') return 0;
    if(this.slowRecharge>0) {
      this.slowRecharge=Math.max(0,this.slowRecharge-realDt);
      if(this.slowRecharge===0) this.slowBudget=1.5;
      return 1;
    }
    if(this.drawing && this.slowBudget>0) {
      this.slowBudget=Math.max(0,this.slowBudget-realDt);
      if(this.slowBudget===0) this.slowRecharge=5*Math.pow(0.8,this.upgrades.get('focus')||0);
      return 0.35;
    }
    return 1;
  }
  step(dt:number):void {
    if(this.phase!=='playing') return;
    this.previousPos.copy(this.pos);
    for(const e of this.enemies) {const p=this.previousEnemies.get(e.id);if(p)p.copy(e.pos);else this.previousEnemies.set(e.id,e.pos.clone());}
    this.elapsed+=dt;
    this.castDelay=Math.max(0,this.castDelay-dt);this.dodgeCd=Math.max(0,this.dodgeCd-dt);
    this.dodgeLeft=Math.max(0,this.dodgeLeft-dt);this.shield=Math.max(0,this.shield-dt);
    for(const [id,n] of this.cooldowns) this.cooldowns.set(id,Math.max(0,n-dt));
    this.velocity.copy(this.dodgeLeft>0?this.dodgeDir:this.movement()).multiplyScalar((this.dodgeLeft>0?13:4.8)*dt);
    this.moveBody(this.pos,this.velocity);
    for(const e of this.enemies) {
      if(e.hp<=0) continue;
      for(const [s,t] of e.statuses) {if(t<=dt)e.statuses.delete(s);else e.statuses.set(s,t-dt);}
      if(e.statuses.has('burn')) {
        e.burnTick-=dt;if(e.burnTick<=0){e.hp-=4;this.totalDamage+=4;e.burnTick=0.75;}
      }
      if(e.hp<=0) continue;
      const dist=distance(e.pos,this.pos), toward=this.pos.clone().sub(e.pos).normalize();
      const speed={pursuer:2.5,caster:2,charger:2.7,boss:2.1}[e.kind]*(e.statuses.has('chill')?0.58:1);
      e.timer-=dt;
      if(e.state==='approach') {
        const range=e.kind==='caster'?9:e.kind==='charger'?8:e.kind==='boss'?6:1.8;
        if(dist<=range && this.visible(e.pos,this.pos)) {
          e.state='windup';e.timer=e.kind==='boss'?1.15:e.kind==='charger'?0.9:0.65;e.direction.copy(toward);
        } else {
          const move=toward.clone();
          if(e.kind==='caster' && dist<6) move.negate();
          this.moveBody(e.pos,move.multiplyScalar(speed*dt));
        }
      } else if(e.state==='windup' && e.timer<=0) {
        if(e.kind==='caster') {
          this.projectiles.push({pos:e.pos.clone(),dir:toward,mesh:this.view.makeProjectile('fire'),ttl:4,enemy:true,damage:12,speed:7});
          e.state='recover';e.timer=1.3;
        } else if(e.kind==='charger'||e.kind==='boss') {
          e.state='attack';e.timer=e.kind==='boss'?0.65:0.7;
          if(e.kind==='boss' && this.random()<0.5) {
            e.warning.visible=false;this.visual(e.pos,5,0xff6359);
            if(dist<5) this.hurt(22);
            e.state='recover';e.timer=1.8;
          }
        } else {
          if(dist<2.1) this.hurt(10);
          e.state='recover';e.timer=1.05;
        }
      } else if(e.state==='attack') {
        this.moveBody(e.pos,e.direction.clone().multiplyScalar(10*dt));
        if(distance(e.pos,this.pos)<1.4) {this.hurt(e.kind==='boss'?22:15);e.timer=0;}
        if(e.timer<=0) {e.state='recover';e.timer=1.5;}
      } else if(e.state==='recover' && e.timer<=0) e.state='approach';
      if(this.phase!=='playing') return;
      // Light separation keeps groups from occupying exactly the same point.
      for(const other of this.enemies) if(other.id>e.id && other.hp>0) {
        const d=distance(e.pos,other.pos);
        if(d<1.25 && d>0.001) this.moveBody(e.pos,e.pos.clone().sub(other.pos).normalize().multiplyScalar((1.25-d)*0.2));
      }
    }
    for(const p of this.projectiles) {
      const old=p.pos.clone();p.pos.addScaledVector(p.dir,p.speed*dt);p.ttl-=dt;
      if(Math.hypot(p.pos.x,p.pos.z)>ARENA_RADIUS || PILLARS.some(o=>segmentDistance(v(o.x,o.z),old,p.pos)<o.r)) p.ttl=0;
      if(p.ttl<=0) {
        if(!p.enemy && p.spell?.effect==='explosive')this.explode(old,p.spell);
        continue;
      }
      if(!p.enemy && p.spell?.element==='fire' && POOLS.some(o=>segmentDistance(v(o.x,o.z),old,p.pos)<o.r)) {
        const steam=SPELLS.find(s=>s.id==='steam')!;
        const mesh=this.view.addRing(3,0xaddfff);mesh.position.set(p.pos.x,0.07,p.pos.z);
        this.fields.push({pos:p.pos.clone(),mesh,ttl:1.7,tick:0,spell:{...steam,radius:3,damage:16,status:'wet'},first:true});
        this.onMessage('Steam reaction');p.ttl=0;continue;
      }
      if(p.enemy) {
        if(segmentDistance(this.pos,old,p.pos)<0.65) {this.hurt(p.damage);p.ttl=0;}
      } else if(p.spell) {
        for(const e of this.enemies) if(e.hp>0 && segmentDistance(e.pos,old,p.pos)<(e.kind==='boss'?1.15:0.75)) {
          if(p.spell.effect==='explosive')this.explode(p.pos,p.spell);
          else {this.hit(e,p.spell);this.visual(p.pos,1.1,COLORS[p.spell.element]);}
          p.ttl=0;break;
        }
      }
      if(this.phase!=='playing') return;
    }
    for(const f of this.fields) {
      f.ttl-=dt;f.tick-=dt;
      if(f.tick<=0) {
        for(const e of this.enemies) if(e.hp>0 && distance(e.pos,f.pos)<=f.spell.radius) this.hit(e,f.spell,f.first?1:0.35);
        f.first=false;f.tick=0.85;
      }
    }
    this.projectiles.splice(0,this.projectiles.length,...this.projectiles.filter(p=>{if(p.ttl>0)return true;this.view.remove(p.mesh);return false;}));
    this.fields=this.fields.filter(f=>{if(f.ttl>0)return true;this.view.remove(f.mesh);return false;});
    this.visuals=this.visuals.filter(f=>{f.ttl-=dt;if(f.ttl>0)return true;this.view.remove(f.mesh);return false;});
    for(let i=this.enemies.length-1;i>=0;i--) if(this.enemies[i].hp<=0) {
      const e=this.enemies[i];this.visual(e.pos,1.7,COLORS[e.trait]);this.view.remove(e.mesh);this.view.remove(e.warning);
      if(this.lockId===e.id)this.lockId=null;this.enemies.splice(i,1);
    }
    if(!this.enemies.length && this.phase==='playing') this.finishEncounter();
  }
  render(alpha=1):void {
    const renderPos=this.previousPos.clone().lerp(this.pos,clamp(alpha,0,1));
    this.view.player.position.copy(renderPos);
    this.view.player.rotation.y=this.yaw;
    for(const e of this.enemies) {
      e.mesh.position.copy(this.previousEnemies.get(e.id)||e.pos).lerp(e.pos,clamp(alpha,0,1));
      e.mesh.rotation.y=Math.atan2(this.pos.x-e.pos.x,this.pos.z-e.pos.z);
      e.hpBar.rotation.y=this.yaw-e.mesh.rotation.y;
      e.hpBar.children[1].scale.x=Math.max(0,e.hp/e.maxHp);
      e.warning.visible=e.state==='windup' || this.lockId===e.id;
      e.warning.position.set(e.pos.x,0.055,e.pos.z);
      const mat=e.warning.material as THREE.MeshBasicMaterial;
      mat.color.setHex(this.lockId===e.id?0xf8d887:0xff6359);
      if(e.state==='windup') mat.opacity=0.45+0.45*Math.abs(Math.sin(e.timer*10));
    }
    for(const p of this.projectiles) {p.mesh.position.set(p.pos.x,1.05,p.pos.z);}
    for(const f of this.visuals) {
      const s=1+(1-f.ttl/f.max)*1.5;f.mesh.scale.set(s,s,s);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity=Math.max(0,f.ttl/f.max);
    }
    this.view.cameraAt(renderPos.x,renderPos.z,this.yaw,this.pitch);this.view.render();
  }
  get shielded():boolean {return this.shield>0;}
}
