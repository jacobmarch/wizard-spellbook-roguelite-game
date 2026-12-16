import { describe, expect, it } from 'vitest';
import { DEFAULT_HOTLIST, pinSpell, sanitizeHotlist } from '../src/reference';
import { groupBriefing, ENEMY_GUIDE } from '../src/briefing';
describe('hotlist',()=>{
  it('moves spells without duplicating them',()=>{
    expect(pinSpell(DEFAULT_HOTLIST,1,'fire')).toEqual([null,'fire','earth']);
    expect(pinSpell(DEFAULT_HOTLIST,0,null)).toEqual([null,'water','earth']);
  });
  it('drops invalid, duplicate and unknown saved entries',()=>{
    expect(sanitizeHotlist(['fire','fire','fireball'],id=>id==='fire')).toEqual(['fire',null,null]);
    expect(sanitizeHotlist(null,()=>true)).toEqual(DEFAULT_HOTLIST);
  });
});
describe('enemy briefing',()=>{
  it('groups only matching types and traits',()=>{
    const result=groupBriefing([
      {kind:'pursuer',trait:'fire',maxHp:65},
      {kind:'pursuer',trait:'fire',maxHp:65},
      {kind:'pursuer',trait:'cold',maxHp:65},
      {kind:'caster',trait:'cold',maxHp:55}
    ]);
    expect(result).toHaveLength(3);expect(result[0].count).toBe(2);
    expect(ENEMY_GUIDE.caster.response.length).toBeGreaterThan(0);
  });
});
