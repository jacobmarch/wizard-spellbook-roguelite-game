import { describe, expect, it } from 'vitest';
import { resolveSpell, interact, SPELLS, type Glyph } from '../src/spells';
describe('deterministic spell grammar',()=>{
  it('resolves permutations and elevated aliases to the same spell',()=>{
    const expected=resolveSpell(['water','air','fire']);
    expect(expected?.id).toBe('balance');
    expect(resolveSpell(['fire','water','air'])).toBe(expected);
    expect(resolveSpell(['balance'])).toBe(expected);
  });
  it('rejects empty, unsupported and mixed elevated inputs',()=>{
    for(const parts of [[],['water','water','water'],['earth','fire'],['balance','water']] as Glyph[][])
      expect(resolveSpell(parts)).toBeUndefined();
  });
  it('resolves repeated elements and preserves their multiplicity',()=>{
    expect(resolveSpell(['fire','fire'])?.id).toBe('fireball');
    expect(resolveSpell(['fire','fire','fire'])?.id).toBe('inferno');
    expect(resolveSpell(['water','water'])?.id).toBe('torrent');
    expect(resolveSpell(['fire'])?.id).toBe('fire');
  });
  it('has unique recipe keys and IDs',()=>{
    expect(new Set(SPELLS.map(s=>s.id)).size).toBe(SPELLS.length);
    for(const s of SPELLS) expect(resolveSpell(s.parts)).toBe(s);
  });
  it('applies traits and wet/chill interactions without changing the recipe',()=>{
    const water=resolveSpell(['water'])!, mist=resolveSpell(['water','air'])!;
    expect(interact(water,['fire'],[]).damage).toBe(29);
    expect(interact(water,['water'],[]).damage).toBe(14);
    expect(interact(mist,[],['wet'])).toMatchObject({consumeWet:true,status:'chill',duration:3.5});
    expect(resolveSpell(['air','water'])).toBe(mist);
  });
});
