import { BASE_GLYPHS, SPELLS, type Glyph, type SpellId } from './spells';
import { ENEMY_GUIDE, TRAIT_NOTES, type BriefingEntry } from './briefing';
import { describeSpell, type HotSlots } from './reference';
type Icon = (g:Glyph)=>string;
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const slotNames=['I','II','III'];
export function referenceHud(icon:Icon,slots:HotSlots):string {
  return '<section class="reference-hud"><div class="eyebrow">BASE GLYPHS</div><div class="hud-glyph-list">'+
    BASE_GLYPHS.map(g=>'<div>'+icon(g)+'<span>'+cap(g)+'</span></div>').join('')+
    '</div><div class="eyebrow">HOT SPELLS · REFERENCE ONLY</div><div class="hud-hotlist">'+
    slots.map((id,i)=>{
      const spell=SPELLS.find(s=>s.id===id);
      return '<div class="hot-row"><b class="hot-index">'+slotNames[i]+'</b><span>'+(spell?.name||'Empty slot')+
        (spell?'<span class="hot-glyphs">'+spell.parts.map(icon).join('<b>+</b>')+'</span>':'')+
        '</span></div>';
    }).join('')+
    '</div><small class="book-prompt">Choose symbols between rounds. Draw them to cast.</small></section>';
}
export function spellbookPanel(icon:Icon,slots:HotSlots,known:(id:SpellId)=>boolean):string {
  const knownSpells=SPELLS.filter(s=>known(s.id));
  return '<span class="eyebrow">FIELD REFERENCE</span><h2>Spellbook</h2>'+
    '<p>Review discovered spells and their glyphs. To cast one, draw its symbols in sequence.</p>'+
    '<h3>Current hot symbols</h3><div class="book-slots">'+slots.map((id,i)=>
      '<div><b>'+slotNames[i]+'</b><strong>'+(SPELLS.find(s=>s.id===id)?.name||'Empty slot')+'</strong>'+
      (SPELLS.find(s=>s.id===id)?'<span class="recipe-glyphs">'+SPELLS.find(s=>s.id===id)!.parts.map(g=>icon(g)).join('<b>+</b>')+'</span>':'')+
      '</div>').join('')+'</div>'+
    '<h3>Known spells</h3><div class="spell-reference-list">'+knownSpells.map(s=>
      '<article class="spell-entry"><div class="spell-entry-head"><strong>'+s.name+'</strong><span>'+s.cooldown.toFixed(1)+'s · '+cap(s.target)+'</span></div>'+
      '<div class="recipe-glyphs">'+s.parts.map(g=>'<span>'+icon(g)+cap(g)+'</span>').join('<b>+</b>')+
      (s.elevated?'<b>→</b><span>'+icon(s.elevated)+cap(s.elevated)+'</span>':'')+'</div>'+
      '<p>'+describeSpell(s)+'</p></article>').join('')+'</div>';
}
export function hotlistPicker(slots:HotSlots,known:(id:SpellId)=>boolean):string {
  const knownSpells=SPELLS.filter(s=>known(s.id));
  return '<section class="hotlist-config"><h3>Hot spell symbols</h3>'+
    '<p>Choose up to three learned spells to keep visible as quick references during combat. Cast by drawing the symbols.</p>'+
    '<div class="hotlist-editor">'+slots.map((id,i)=>
      '<label>Slot '+slotNames[i]+'<select data-hot-slot="'+i+'" aria-label="Hot spell slot '+slotNames[i]+'">'+
      '<option value="">Empty</option>'+knownSpells.map(s=>'<option value="'+s.id+'" '+(id===s.id?'selected':'')+'>'+
        s.name+' · '+s.parts.map(cap).join(' + ')+'</option>').join('')+'</select></label>').join('')+'</div></section>';
}
export function briefingPanel(entries:BriefingEntry[],encounter:number,theme:string):string {
  return '<div class="panel wide briefing-panel"><span class="eyebrow">ENCOUNTER '+String(encounter).padStart(2,'0')+' / 05</span>'+
    '<h2>Enemy briefing</h2><p>'+theme+' · Review the opponents before entering combat.</p>'+
    '<div class="briefing-list">'+entries.map(e=>{
      const guide=ENEMY_GUIDE[e.kind];
      return '<article class="briefing-card"><div class="briefing-head"><strong>'+e.count+' × '+guide.name+
        '</strong><span class="trait-badge '+e.trait+'">'+cap(e.trait)+' aligned</span></div>'+
        '<p>'+guide.attack+'</p><p class="response"><b>Response</b> '+guide.response+'</p>'+
        '<small>'+e.hp+' HP each · '+TRAIT_NOTES[e.trait]+'</small></article>';
    }).join('')+'</div><button class="primary" data-action="ready">Ready · Enter combat →</button></div>';
}
