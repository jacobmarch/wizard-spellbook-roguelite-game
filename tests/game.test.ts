import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game';
import type { View } from '../src/view';
function makeGame():Game {
  const view={
    setTheme:vi.fn(),remove:vi.fn(),makeEnemy:()=>new THREE.Group(),
    addRing:()=>new THREE.Mesh(new THREE.RingGeometry(1,1.1),new THREE.MeshBasicMaterial()),
    makeProjectile:()=>new THREE.Mesh(new THREE.SphereGeometry(),new THREE.MeshBasicMaterial())
  } as unknown as View;
  return new Game(view);
}
describe('run rules',()=>{
  it('shares cooldowns between base and elevated forms',()=>{
    const g=makeGame();g.start(42);g.beginEncounter();
    for(const glyph of ['water','air','fire'] as const) g.addGlyph(glyph);
    const onCast=vi.fn();g.onCast=onCast;g.cast(new THREE.Vector3(0,0,-5));
    expect(g.cooldowns.get('balance')).toBe(7);
    g.step(0.4);g.addGlyph('balance');g.cast(new THREE.Vector3(0,0,-5));
    expect(onCast).toHaveBeenCalledTimes(1);
  });
  it('does not refresh slow time by starting another stroke',()=>{
    const g=makeGame();g.start(42);g.beginEncounter();g.drawing=true;
    expect(g.timeScale(1)).toBe(0.35);g.drawing=false;g.drawing=true;
    g.timeScale(0.6);expect(g.slowRecharge).toBeGreaterThan(0);
    expect(g.timeScale(0.1)).toBe(1);
    g.timeScale(6);expect(g.slowBudget).toBe(1.5);
  });
  it('advances, applies choices and resets on a new run',()=>{
    const g=makeGame();g.start(42);g.beginEncounter();g.enemies.forEach(e=>e.hp=0);g.step(1/120);
    expect(g.phase).toBe('between');
    const upgrade=g.choices[0],theme=g.arenas[0];g.choose(upgrade,theme);g.beginEncounter();
    expect(g.encounter).toBe(2);expect(g.upgrades.get(upgrade)).toBe(1);
    g.start(43);g.beginEncounter();expect(g.encounter).toBe(1);expect(g.upgrades.size).toBe(0);expect(g.hp).toBe(100);
  });
  it('requires casting the base form before revealing an elevated glyph',()=>{
    const g=makeGame();g.start(9);g.beginEncounter();const onCast=vi.fn();g.onCast=onCast;
    g.addGlyph('balance');g.cast(new THREE.Vector3(0,0,0));expect(onCast).not.toHaveBeenCalled();
    g.resetInput();for(const part of ['water','air','fire'] as const) g.addGlyph(part);
    g.cast(new THREE.Vector3(0,0,0));expect(onCast).toHaveBeenCalledTimes(1);
    g.start(10);g.beginEncounter();g.addGlyph('balance');g.cast(new THREE.Vector3(0,0,0));expect(onCast).toHaveBeenCalledTimes(2);
  });
  it('completes all five encounters and clears run state on restart',()=>{
    const g=makeGame();g.start(11);g.beginEncounter();
    for(let i=1;i<=5;i++) {
      g.enemies.forEach(e=>e.hp=0);g.step(1/120);
      if(i<5) {expect(g.phase).toBe('between');g.choose(g.choices[0],g.arenas[0]);g.beginEncounter();}
    }
    expect(g.phase).toBe('victory');g.start(12);g.beginEncounter();expect(g.phase).toBe('playing');expect(g.encounter).toBe(1);
  });
  it('ends the run when health is exhausted',()=>{
    const g=makeGame();g.start(13);g.beginEncounter();
    g.projectiles.push({pos:g.pos.clone(),dir:new THREE.Vector3(0,0,0),mesh:new THREE.Mesh(),ttl:1,enemy:true,damage:150,speed:0});
    g.step(1/120);expect(g.phase).toBe('dead');expect(g.hp).toBe(0);expect(g.enemies).toHaveLength(0);
  });
  it('briefs actual opponents and waits for readiness each round',()=>{
    const g=makeGame();g.start(20);
    expect(g.phase).toBe('briefing');
    expect(g.getBriefing().reduce((sum,e)=>sum+e.count,0)).toBe(g.enemies.length);
    g.step(1);expect(g.elapsed).toBe(0);g.beginEncounter();
    g.enemies.forEach(e=>e.hp=0);g.step(1/120);g.choose(g.choices[0],g.arenas[0]);
    expect(g.phase).toBe('briefing');expect(g.getBriefing().some(e=>e.kind==='caster')).toBe(true);
  });
  it('splashes nearby enemies when a fireball impacts',()=>{
    const g=makeGame();g.start(23);g.beginEncounter();
    const [first,second]=g.enemies;
    first.pos.set(0,0,2);second.pos.set(1.8,0,2);
    for(const e of g.enemies){e.state='recover';e.timer=100;}
    g.addGlyph('fire');g.addGlyph('fire');g.cast(new THREE.Vector3(0,0,2));
    for(let i=0;i<45;i++)g.step(1/120);
    expect(first.hp).toBeLessThan(first.maxHp);
    expect(second.hp).toBeLessThan(second.maxHp);
  });
  it('pauses and resumes without advancing simulation',()=>{
    const g=makeGame();g.start(7);g.beginEncounter();g.pause();g.step(1);expect(g.elapsed).toBe(0);
    g.resume();g.step(0.1);expect(g.elapsed).toBeCloseTo(0.1);
  });
});
