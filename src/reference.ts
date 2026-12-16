import { SPELLS, type SpellId, type Spell } from './spells';

export type HotSlots = [SpellId|null,SpellId|null,SpellId|null];
export const DEFAULT_HOTLIST:HotSlots=['fire','water','earth'];
export function sanitizeHotlist(value:unknown,isKnown:(id:SpellId)=>boolean):HotSlots {
  if(!Array.isArray(value))return [...DEFAULT_HOTLIST];
  const used=new Set<SpellId>();
  return [0,1,2].map(i=>{
    const id=value[i] as SpellId;
    if(!SPELLS.some(s=>s.id===id) || !isKnown(id) || used.has(id))return null;
    used.add(id);return id;
  }) as HotSlots;
}
export function pinSpell(slots:HotSlots,index:number,id:SpellId|null):HotSlots {
  if(index<0 || index>2)return [...slots];
  const next:HotSlots=[...slots];
  if(id!==null)for(let i=0;i<3;i++)if(next[i]===id)next[i]=null;
  next[index]=id;return next;
}
const DESCRIPTIONS:Record<SpellId,string> = {
  water:'Fires a bolt that applies Wet.',
  air:'Pushes nearby enemies away.',
  fire:'Fires a bolt that burns enemies.',
  earth:'Protects you from damage for a short time.',
  mist:'Creates a slowing field. Wet enemies are slowed longer.',
  steam:'Releases a damaging burst around you.',
  flame:'Fires a burning projectile at your locked target.',
  ward:'Creates a field that damages and wets enemies.',
  balance:'Creates a powerful slowing field.',
  fireball:'Explodes on impact, damaging and burning nearby enemies.',
  torrent:'Fires a stronger water projectile.',
  cyclone:'Damages and pushes enemies in a wide radius.',
  bulwark:'Protects you for a short time.',
  inferno:'Creates a large burning field.'
};
export function describeSpell(spell:Spell):string {return DESCRIPTIONS[spell.id];}
