import { describe, expect, it } from 'vitest';
import { ALL_GLYPHS } from '../src/spells';
import { recognize, TEMPLATES, resample } from '../src/gestures';
describe('glyph recognition',()=>{
  it.each(ALL_GLYPHS)('recognizes %s after translation and scaling',g=>{
    const pts=TEMPLATES[g].map(p=>({x:p.x*90+240,y:p.y*90+160}));
    expect(recognize(pts).glyph).toBe(g);
    expect(recognize([...pts].reverse()).glyph).toBe(g);
  });
  it('accepts a different start point on a closed shape',()=>{
    const p=resample(TEMPLATES.earth,65).slice(0,64);
    const shifted=[...p.slice(13),...p.slice(0,13)];shifted.push(shifted[0]);
    expect(recognize(shifted.map(p=>({x:p.x*100,y:p.y*100}))).glyph).toBe('earth');
  });
  it('rejects taps and a straight line',()=>{
    expect(recognize([{x:0,y:0},{x:1,y:1}]).glyph).toBeNull();
    expect(recognize(Array.from({length:30},(_,i)=>({x:i*5,y:0}))).glyph).toBeNull();
  });
});
