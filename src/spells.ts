export type Glyph = 'water' | 'air' | 'fire' | 'earth' | 'balance';
export type Element = 'water' | 'air' | 'fire' | 'earth' | 'cold' | 'balance';
export type SpellId = 'water' | 'air' | 'fire' | 'earth' | 'mist' | 'steam' | 'flame' | 'ward' | 'balance' | 'fireball' | 'torrent' | 'cyclone' | 'bulwark' | 'inferno';
export type TargetMode = 'reticle' | 'self' | 'ground' | 'lock';
export interface Spell {
  id: SpellId; name: string; parts: Glyph[]; element: Element; target: TargetMode;
  cooldown: number; damage: number; radius: number; effect: 'projectile' | 'explosive' | 'push' | 'shield' | 'field' | 'burst';
  status?: 'wet' | 'chill' | 'burn'; elevated?: Glyph;
}
export const SPELLS: Spell[] = [
  {id:'water', name:'Water Bolt', parts:['water'], element:'water', target:'reticle', cooldown:1, damage:22, radius:0.3, effect:'projectile', status:'wet'},
  {id:'air', name:'Gust', parts:['air'], element:'air', target:'self', cooldown:2, damage:12, radius:4, effect:'push'},
  {id:'fire', name:'Fire Bolt', parts:['fire'], element:'fire', target:'reticle', cooldown:1.4, damage:30, radius:0.3, effect:'projectile', status:'burn'},
  {id:'earth', name:'Stone Ward', parts:['earth'], element:'earth', target:'self', cooldown:5, damage:0, radius:2, effect:'shield'},
  {id:'mist', name:'Chilling Mist', parts:['water','air'], element:'cold', target:'ground', cooldown:4, damage:22, radius:4, effect:'field', status:'chill'},
  {id:'steam', name:'Steam Burst', parts:['water','fire'], element:'water', target:'self', cooldown:3, damage:38, radius:5, effect:'burst'},
  {id:'flame', name:'Traveling Flame', parts:['fire','air'], element:'fire', target:'lock', cooldown:3.5, damage:42, radius:0.5, effect:'projectile', status:'burn'},
  {id:'ward', name:'Tidal Ward', parts:['water','earth'], element:'earth', target:'ground', cooldown:6, damage:16, radius:4, effect:'field', status:'wet'},
  {id:'fireball', name:'Fireball', parts:['fire','fire'], element:'fire', target:'reticle', cooldown:3.2, damage:48, radius:3, effect:'explosive', status:'burn'},
  {id:'torrent', name:'Torrent', parts:['water','water'], element:'water', target:'reticle', cooldown:2.5, damage:36, radius:0.5, effect:'projectile', status:'wet'},
  {id:'cyclone', name:'Cyclone', parts:['air','air'], element:'air', target:'self', cooldown:4, damage:24, radius:6, effect:'push'},
  {id:'bulwark', name:'Bulwark', parts:['earth','earth'], element:'earth', target:'self', cooldown:8, damage:0, radius:3, effect:'shield'},
  {id:'inferno', name:'Inferno', parts:['fire','fire','fire'], element:'fire', target:'ground', cooldown:9, damage:52, radius:5, effect:'field', status:'burn'},
  {id:'balance', name:'Balance', parts:['water','air','fire'], element:'balance', target:'ground', cooldown:7, damage:55, radius:5, effect:'field', status:'chill', elevated:'balance'}
];
export const BASE_GLYPHS: Glyph[] = ['water','air','fire','earth'];
export const ALL_GLYPHS: Glyph[] = [...BASE_GLYPHS,'balance'];
export function recipeKey(parts: readonly Glyph[]): string { return [...parts].sort().join('+'); }
const recipes = new Map(SPELLS.map(s => [recipeKey(s.parts), s]));
const elevated = new Map(SPELLS.filter(s => s.elevated).map(s => [s.elevated!, s]));
export function resolveSpell(parts: readonly Glyph[]): Spell | undefined {
  if (parts.length === 1 && elevated.has(parts[0])) return elevated.get(parts[0]);
  if (!parts.length || parts.length > 3 || parts.includes('balance')) return undefined;
  return recipes.get(recipeKey(parts));
}
export type Status = 'wet' | 'chill' | 'burn';
export interface Interaction { damage: number; status?: Status; consumeWet: boolean; duration: number }
export function interact(spell: Spell, traits: readonly Element[], statuses: readonly Status[], multiplier = 1): Interaction {
  let damage = spell.damage * multiplier;
  if (traits.includes(spell.element)) damage *= 0.65;
  if ((spell.element === 'water' && traits.includes('fire')) || (spell.element === 'fire' && traits.includes('cold'))) damage *= 1.3;
  const consumeWet = spell.element === 'cold' && statuses.includes('wet');
  return {damage: Math.round(damage), status: spell.status, consumeWet, duration: consumeWet ? 3.5 : 2};
}
