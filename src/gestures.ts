import { ALL_GLYPHS, type Glyph } from './spells';
export interface Point { x: number; y: number }
const line = (...coords: [number,number][]): Point[] => coords.map(([x,y]) => ({x,y}));
const polygon = (n: number, phase: number): Point[] => Array.from({length:n+1}, (_,i) => ({
  x: Math.cos(phase + i * Math.PI * 2 / n), y: Math.sin(phase + i * Math.PI * 2 / n)
}));
export const TEMPLATES: Record<Glyph, Point[]> = {
  water: Array.from({length:49}, (_,i) => ({x:i/48*2-1, y:Math.sin(i/48*Math.PI*2)*0.55})),
  air: polygon(48, -Math.PI/2),
  fire: polygon(3, -Math.PI/2),
  earth: polygon(4, -Math.PI/4),
  balance: line([0,-1],[0.59,0.81],[-0.95,-0.31],[0.95,-0.31],[-0.59,0.81],[0,-1])
};
export function pathLength(p: readonly Point[]): number {
  let d=0; for(let i=1;i<p.length;i++) d+=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y); return d;
}
export function resample(p: readonly Point[], count=64): Point[] {
  if(p.length<2 || pathLength(p)<1e-6) return [];
  const lengths=[0]; for(let i=1;i<p.length;i++) lengths.push(lengths[i-1]+Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y));
  const total=lengths[lengths.length-1]; const out: Point[]=[]; let j=1;
  for(let i=0;i<count;i++) {
    const d=total*i/(count-1); while(j<lengths.length-1 && lengths[j]<d) j++;
    const span=lengths[j]-lengths[j-1]; const t=span>0?(d-lengths[j-1])/span:0;
    out.push({x:p[j-1].x+(p[j].x-p[j-1].x)*t,y:p[j-1].y+(p[j].y-p[j-1].y)*t});
  } return out;
}
function normalize(p: readonly Point[]): Point[] {
  const minX=Math.min(...p.map(v=>v.x)), maxX=Math.max(...p.map(v=>v.x));
  const minY=Math.min(...p.map(v=>v.y)), maxY=Math.max(...p.map(v=>v.y));
  const size=Math.max(maxX-minX,maxY-minY)||1;
  return p.map(v=>({x:(v.x-(minX+maxX)/2)/size,y:(v.y-(minY+maxY)/2)/size}));
}
type Variant = Point[];
const variants = new Map<Glyph,Variant[]>();
for(const glyph of ALL_GLYPHS) {
  const base=TEMPLATES[glyph]; const closed=glyph!=='water'; const v: Variant[]=[];
  if(closed) {
    // Rotate the starting point around a closed path, preserving its orientation.
    const dense=resample(base,65).slice(0,64);
    for(let offset=0;offset<64;offset++) {
      const shifted=[...dense.slice(offset),...dense.slice(0,offset)];
      for(const dir of [shifted,[...shifted].reverse()]) v.push(normalize(resample([...dir,dir[0]])));
    }
  } else for(const dir of [base,[...base].reverse()]) v.push(normalize(resample(dir)));
  variants.set(glyph,v);
}
export interface Recognition { glyph: Glyph | null; distance: number; margin: number }
export function recognize(points: readonly Point[], minLength=45): Recognition {
  if(points.length<3 || pathLength(points)<minLength) return {glyph:null,distance:Infinity,margin:0};
  const p=normalize(resample(points));
  const scores=ALL_GLYPHS.map(g=>{
    let best=Infinity;
    for(const v of variants.get(g)!) {
      let sum=0; for(let i=0;i<p.length;i++) sum+=Math.hypot(p[i].x-v[i].x,p[i].y-v[i].y);
      best=Math.min(best,sum/p.length);
    } return {glyph:g,score:best};
  }).sort((a,b)=>a.score-b.score);
  const margin=scores[1].score-scores[0].score;
  const width=Math.max(...points.map(v=>v.x))-Math.min(...points.map(v=>v.x));
  const height=Math.max(...points.map(v=>v.y))-Math.min(...points.map(v=>v.y));
  const closure=Math.hypot(points[0].x-points[points.length-1].x,points[0].y-points[points.length-1].y)/(Math.max(width,height)||1);
  const shapeValid=scores[0].glyph==='water' ? height/(width||1)>0.18 : closure<0.35;
  return {glyph:shapeValid && scores[0].score<0.22 && margin>0.025 ? scores[0].glyph : null,distance:scores[0].score,margin};
}
