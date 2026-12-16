import type { EnemyKind } from './view';
import type { Element } from './spells';

export const ENEMY_GUIDE:Record<EnemyKind,{name:string; attack:string; response:string}> = {
  pursuer:{name:'Pursuer',attack:'Closes in and strikes after a short warning.',response:'Keep moving and dodge when its ring flashes.'},
  caster:{name:'Caster',attack:'Holds its distance and fires slow projectiles.',response:'Strafe across its line of fire or close the gap.'},
  charger:{name:'Charger',attack:'Telegraphs a direction, then dashes forward.',response:'Step sideways during the windup and cast while it recovers.'},
  boss:{name:'Arena Warden',attack:'Alternates sweeping charges and large ground strikes.',response:'Leave the warning circle or dodge the charge, then use the recovery window.'}
};
export const TRAIT_NOTES:Record<Element,string> = {
  cold:'Resists cold. Fire deals extra damage.',
  fire:'Resists fire. Water deals extra damage.',
  water:'Resists water.',
  air:'Resists air.',
  earth:'Resists earth.',
  balance:'Resists balance.'
};
export interface BriefingEntry { kind:EnemyKind; trait:Element; count:number; hp:number }
export function groupBriefing(enemies:readonly {kind:EnemyKind; trait:Element; maxHp:number}[]):BriefingEntry[] {
  const groups=new Map<string,BriefingEntry>();
  for(const e of enemies) {
    const key=e.kind+':'+e.trait, existing=groups.get(key);
    if(existing)existing.count++;else groups.set(key,{kind:e.kind,trait:e.trait,count:1,hp:e.maxHp});
  }
  return [...groups.values()];
}
