import './style.css';
import { Game, UPGRADES, THEME_NAMES, type Upgrade } from './game';
import { View, type Theme } from './view';
import { BASE_GLYPHS, SPELLS, resolveSpell, type Glyph, type SpellId } from './spells';
import { TEMPLATES, recognize, type Point } from './gestures';
import { DEFAULT_HOTLIST, sanitizeHotlist, pinSpell, describeSpell, type HotSlots } from './reference';
import { referenceHud, spellbookPanel, hotlistPicker, briefingPanel } from './panels';

const app=document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML=`
  <div id="world" aria-label="3D arena"></div>
  <div id="vignette"></div>
  <div id="hud" class="hidden">
    <header class="hud-top"><div class="brand"><span class="brand-mark">&#10023;</span><span>GLYPHBOUND <small>ARENA OF ECHOES</small></span></div>
      <div class="encounter"><span class="eyebrow">ENCOUNTER</span><strong id="wave">01 / 05</strong><small id="theme"></small></div></header>
    <div id="reticle"><i></i><i></i></div>
    <aside id="reference-hud"></aside>
    <div id="notice" role="status"></div>
    <div id="draw-layer"><canvas id="stroke"></canvas><div>DRAW GLYPH</div></div>
    <footer class="hud-bottom">
      <section class="vitals"><span class="eyebrow">VITALITY</span><strong id="hp"></strong><div class="meter"><i id="health-bar"></i></div></section>
      <section class="sequence"><span class="eyebrow">CASTING SEQUENCE</span><div id="glyphs"></div><small id="sequence-hint"></small></section>
      <section class="focus"><span class="eyebrow">FOCUS</span><strong id="focus-text"></strong><div class="meter"><i id="focus-bar"></i></div></section>
    </footer>
    <div class="controls-strip">WASD <span>Move</span> · RMB <span>Draw</span> · LMB <span>Cast</span> · SPACE <span>Dodge</span> · Q <span>Lock</span> · <span>Hot symbols in upper left</span> · ESC <span>Pause</span></div>
  </div>
  <div id="reveal" class="reveal-popup hidden" role="status"></div>
  <div id="screen" class="screen"></div>
  <div id="modal" class="modal hidden" role="dialog" aria-modal="true"></div>
`;
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const screen=$('screen'), modal=$('modal'), hud=$('hud'), drawLayer=$('draw-layer');
let view:View;
try {view=new View($('world'));} catch {
  screen.innerHTML='<div class="panel"><h1>WebGL unavailable</h1><p>Enable hardware acceleration and use a desktop browser with WebGL support, then reload.</p><button onclick="location.reload()">Reload</button></div>';
  throw new Error('WebGL initialization failed');
}
const game=new Game(view);
interface Settings { sensitivity:number; volume:number; low:boolean }
const defaults:Settings={sensitivity:1,volume:0.35,low:false};
function readStore<T>(key:string,fallback:T):T {
  try {const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback;} catch {return fallback;}
}
function writeStore(key:string,value:unknown):void {try{localStorage.setItem(key,JSON.stringify(value));}catch{/* storage is optional */}}
const saved=readStore<Partial<Settings>>('glyphbound-settings-v1',{})||{};
const settings:Settings={
  sensitivity:typeof saved.sensitivity==='number'?Math.min(2,Math.max(0.3,saved.sensitivity)):defaults.sensitivity,
  volume:typeof saved.volume==='number'?Math.min(1,Math.max(0,saved.volume)):defaults.volume,
  low:saved.low===true
};
const storedJournal=readStore<SpellId[]>('glyphbound-journal-v1',[]);
const journal=new Set<SpellId>((Array.isArray(storedJournal)?storedJournal:[]).filter(id=>SPELLS.some(s=>s.id===id)));
for(const id of journal) game.learnSpell(id);
let hotlist:HotSlots=sanitizeHotlist(readStore<unknown>('glyphbound-hotlist-v1',DEFAULT_HOTLIST),id=>game.isKnown(id));
view.quality(settings.low);
let audio:AudioContext|undefined;
function sound(freq:number,duration=0.12):void {
  if(!settings.volume)return;
  try {
    audio??=new AudioContext(); if(audio.state==='suspended')void audio.resume();
    const osc=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime;
    osc.type='sine';osc.frequency.setValueAtTime(freq,now);osc.frequency.exponentialRampToValueAtTime(freq*0.7,now+duration);
    gain.gain.setValueAtTime(0.0001,now);gain.gain.exponentialRampToValueAtTime(settings.volume*0.16,now+0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+duration);osc.connect(gain);gain.connect(audio.destination);
    osc.start(now);osc.stop(now+duration);
  } catch {/* audio is optional */}
}
const glyphIcon=(g:Glyph):string=>{
  const pts=TEMPLATES[g], max=Math.max(...pts.map(p=>Math.max(Math.abs(p.x),Math.abs(p.y))))||1;
  const d=pts.map((p,i)=>`${i?'L':'M'}${(16+p.x/max*11).toFixed(1)} ${(16+p.y/max*11).toFixed(1)}`).join(' ');
  return `<svg class="glyph-icon" viewBox="0 0 32 32" aria-label="${g}"><path d="${d}"/></svg>`;
};
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
let messageTimer=0;
let revealTimer=0;
function toast(message:string):void {
  const el=$('notice');el.textContent=message;el.classList.add('visible');
  clearTimeout(messageTimer);messageTimer=window.setTimeout(()=>el.classList.remove('visible'),2400);
}
game.onMessage=toast;
game.onCast=spell=>{
  sound({water:440,air:620,fire:240,earth:180,cold:510,balance:740}[spell.element],0.18);
  if(!journal.has(spell.id)) {
    journal.add(spell.id);writeStore('glyphbound-journal-v1',[...journal]);
    const reveal=$('reveal');
    const glyphs=spell.parts.map(g=>'<span>'+glyphIcon(g)+cap(g)+'</span>').join('<b>+</b>');
    const elevated=spell.elevated?'<small>New symbol · draw it alone next time</small>':'';
    reveal.innerHTML='<span class="eyebrow">NEW SPELL DISCOVERED</span><strong>'+spell.name+'</strong>'+
      '<div class="reveal-glyphs">'+glyphs+(spell.elevated?'<b>→</b><span>'+glyphIcon(spell.elevated)+cap(spell.elevated)+'</span>':'')+'</div>'+
      '<p>'+describeSpell(spell)+'</p><small>'+spell.cooldown.toFixed(1)+' second cooldown · '+cap(spell.target)+' aim</small>'+elevated;
    reveal.classList.remove('hidden');clearTimeout(revealTimer);
    revealTimer=window.setTimeout(()=>reveal.classList.add('hidden'),5000);
  }
};
let lastPhase='';
let selectedUpgrade:Upgrade|null=null, selectedTheme:Theme|null=null;
let modalKind='';
function closeModal():void {modal.classList.add('hidden');modalKind='';modal.innerHTML='';}
function renderReferenceHud():void {
  $('reference-hud').innerHTML=referenceHud(glyphIcon,hotlist);
}
function saveHotlist():void {
  writeStore('glyphbound-hotlist-v1',hotlist);renderReferenceHud();
}
function showModal(kind:string):void {
  modalKind=kind;modal.classList.remove('hidden');
  let body='';
  if(kind==='reference') body=spellbookPanel(glyphIcon,hotlist,id=>game.isKnown(id));
  if(kind==='help') body=`<span class="eyebrow">FIELD GUIDE</span><h2>Learn to cast</h2>
    <p>Hold the right mouse button and move the mouse to trace one glyph. Release to add it to your sequence. Click left to cast. Combine up to three glyphs, including repeats, to discover spells.</p>
    <div class="guide-glyphs">${BASE_GLYPHS.map(g=>`<div>${glyphIcon(g)}<span>${cap(g)}</span></div>`).join('')}</div>
    <p>Use WASD to move, Space to dodge and Q to lock a visible enemy for targeted spells. Backspace removes the last glyph. Drawing spends focus and briefly slows combat.</p>
    <p>Try combining elements. Water followed by cold can strengthen a slow. Fire can turn water pools into steam.</p>
    <p>Between rounds, select up to three known spells to display as symbol references. Draw their glyphs to cast them.</p>
    <p class="muted">Keyboard alternative · 1-4 add base glyphs. Enter casts. After learning Balance, press 5 to add its glyph.</p>`;
  if(kind==='journal') {
    const found=SPELLS.filter(s=>journal.has(s.id));
    body=`<span class="eyebrow">PERSONAL RECORD</span><h2>Spell journal</h2>
      <p>Discoveries are saved on this browser for reference. Any glyph you remember works in a new run.</p>
      <div class="journal-list">${found.length?found.map(s=>`<div><strong>${s.name}</strong><span>${s.parts.map(g=>`<span class="mini">${glyphIcon(g)} ${cap(g)}</span>`).join(' + ')}${s.elevated?` &rarr; <span class="mini">${glyphIcon(s.elevated)} ${cap(s.elevated)}</span>`:''}</span></div>`).join(''):'<p>No spells recorded yet. Cast a spell to record it here.</p>'}</div>`;
  }
  if(kind==='settings') body=`<span class="eyebrow">PREFERENCES</span><h2>Settings</h2>
    <label>Mouse sensitivity <output id="sens-value">${settings.sensitivity.toFixed(1)}</output><input id="sensitivity" type="range" min="0.3" max="2" step="0.1" value="${settings.sensitivity}"></label>
    <label>Volume <output id="vol-value">${Math.round(settings.volume*100)}%</output><input id="volume" type="range" min="0" max="1" step="0.05" value="${settings.volume}"></label>
    <label class="check"><input id="quality" type="checkbox" ${settings.low?'checked':''}> Low graphics quality</label>`;
  modal.innerHTML=`<div class="modal-panel"><button class="close" data-action="close" aria-label="Close">x</button>${body}<button class="secondary" data-action="close">Done</button></div>`;
  modal.querySelectorAll<HTMLElement>('input').forEach(el=>el.addEventListener('input',()=>{
    settings.sensitivity=Number(($('sensitivity') as HTMLInputElement)?.value||settings.sensitivity);
    settings.volume=Number(($('volume') as HTMLInputElement)?.value||0);
    settings.low=($('quality') as HTMLInputElement)?.checked||false;
    $('sens-value').textContent=settings.sensitivity.toFixed(1);$('vol-value').textContent=Math.round(settings.volume*100)+'%';
    view.quality(settings.low);writeStore('glyphbound-settings-v1',settings);
  }));
}
function releaseLock():void {if(document.pointerLockElement)document.exitPointerLock();}
function requestLock():void {
  const canvas=view.renderer.domElement;
  if(!canvas.requestPointerLock) {toast('Drag middle mouse to look');return;}
  try {
    const result=canvas.requestPointerLock();
    if(result && typeof result.catch==='function') void result.catch(()=>toast('Pointer lock unavailable · drag middle mouse to look'));
  } catch {toast('Pointer lock unavailable · drag middle mouse to look');}
}
function start():void {closeModal();game.start();sound(360);}
function renderScreen():void {
  const phase=game.phase;
  hud.classList.toggle('hidden',phase!=='playing');
  screen.classList.toggle('hidden',phase==='playing');
  if(phase!==lastPhase) {
    selectedUpgrade=null;selectedTheme=null;lastPhase=phase;
    if(phase!=='playing') releaseLock();
  }
  if(phase==='playing') return;
  if(phase==='briefing') {screen.innerHTML=briefingPanel(game.getBriefing(),game.encounter,THEME_NAMES[game.theme]);return;}
  if(phase==='title') {
    screen.innerHTML=`<div class="title-layout"><div class="title-panel">
      <div class="kicker"><span>&#10023;</span> ARCANE COMBAT STUDY</div>
      <h1>Glyphbound</h1><div class="subtitle">Arena of Echoes</div>
      <p>Draw the elements. Discover their combinations. Survive an arena that changes with every choice.</p>
      <button class="primary" data-action="start">Enter arena <span>&rarr;</span></button>
      <div class="menu-links"><button class="secondary" data-action="help">Field guide</button><button class="secondary" data-action="book">Spellbook</button><button class="secondary" data-action="journal">Journal</button><button class="secondary" data-action="settings">Settings</button></div>
      <div class="title-foot">DESKTOP BROWSER <span>&bull;</span> SINGLE PLAYER</div>
    </div></div>`;return;
  }
  if(phase==='paused') {
    screen.innerHTML=`<div class="panel"><span class="eyebrow">COMBAT PAUSED</span><h2>Take a breath</h2>
      <button class="primary" data-action="resume">Resume</button><div class="menu-links">
      <button class="secondary" data-action="help">Field guide</button><button class="secondary" data-action="book">Spellbook</button><button class="secondary" data-action="journal">Journal</button><button class="secondary" data-action="settings">Settings</button></div>
      <button class="text-button" data-action="title">End run</button></div>`;return;
  }
  if(phase==='between') {
    screen.innerHTML=`<div class="panel wide"><span class="eyebrow">ENCOUNTER ${String(game.encounter).padStart(2,'0')} CLEARED</span><h2>Prepare for the next trial</h2>
      <p>Choose one character upgrade and the arena for encounter ${game.encounter+1}.</p>
      <h3>Character upgrade</h3><div class="cards">${game.choices.map(k=>`<button class="card ${selectedUpgrade===k?'selected':''}" data-upgrade="${k}"><strong>${UPGRADES[k].name}</strong><small>${UPGRADES[k].description}</small></button>`).join('')}</div>
      ${hotlistPicker(hotlist,id=>game.isKnown(id))}
      <h3>Next arena</h3><div class="cards">${game.arenas.map(k=>`<button class="card ${selectedTheme===k?'selected':''}" data-theme="${k}"><strong>${THEME_NAMES[k]}</strong><small>${{frost:'Cold enemies and +15% cold damage',ember:'Fire enemies and +15% fire damage',tempest:'Air enemies and +15% air damage'}[k]}</small></button>`).join('')}</div>
      <button class="primary" data-action="next" ${selectedUpgrade&&selectedTheme?'':'disabled'}>Enter next encounter &rarr;</button></div>`;return;
  }
  const victory=phase==='victory';
  screen.innerHTML=`<div class="panel"><span class="eyebrow">${victory?'RUN COMPLETE':'RUN ENDED'}</span>
    <h2>${victory?'Arena conquered':'Fallen in the arena'}</h2>
    <p>Encounter ${game.encounter} / 5 · ${game.casts} spells cast · ${Math.round(game.totalDamage)} damage dealt</p>
    <button class="primary" data-action="start">Start new run &rarr;</button><div class="menu-links">
    <button class="secondary" data-action="journal">Journal</button><button class="secondary" data-action="title">Title</button></div></div>`;
}
game.onChange=()=>{if(game.phase!==lastPhase)renderScreen();};
document.addEventListener('change',event=>{
  const select=(event.target as HTMLElement).closest<HTMLSelectElement>('select[data-hot-slot]');
  if(!select)return;
  const id=(select.value||null) as SpellId|null, slot=Number(select.dataset.hotSlot);
  if(id && !game.isKnown(id))return;
  hotlist=pinSpell(hotlist,slot,id);saveHotlist();
  document.querySelectorAll<HTMLSelectElement>('select[data-hot-slot]').forEach((el,i)=>{el.value=hotlist[i]||'';});
});
document.addEventListener('click',event=>{
  const el=(event.target as HTMLElement).closest<HTMLElement>('button');if(!el)return;
  if(el.dataset.upgrade) {selectedUpgrade=el.dataset.upgrade as Upgrade;renderScreen();return;}
  if(el.dataset.theme) {selectedTheme=el.dataset.theme as Theme;renderScreen();return;}
  const action=el.dataset.action;if(!action)return;
  if(action==='close')closeModal();
  else if(action==='ready') {game.beginEncounter();requestLock();sound(360);}
  else if(action==='help'||action==='journal'||action==='settings')showModal(action);
  else if(action==='start')start();
  else if(action==='resume') {closeModal();game.resume();requestLock();}
  else if(action==='title') {closeModal();game.abandon();renderScreen();}
  else if(action==='next'&&selectedUpgrade&&selectedTheme) {game.choose(selectedUpgrade,selectedTheme);}
});
let stroke:Point[]=[];let drawing=false;let hadLock=false;let lookDrag=false;
const canvas=$<HTMLCanvasElement>('stroke'),ctx=canvas.getContext('2d')!;
function resize():void {
  view.resize();canvas.width=window.innerWidth;canvas.height=window.innerHeight;
}
window.addEventListener('resize',resize);resize();
function clearDraw():void {drawing=false;game.drawing=false;stroke=[];drawLayer.classList.remove('active');ctx.clearRect(0,0,canvas.width,canvas.height);}
function drawStroke():void {
  ctx.clearRect(0,0,canvas.width,canvas.height);if(stroke.length<2)return;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#aee9ff';ctx.shadowColor='#56baff';ctx.shadowBlur=16;ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(stroke[0].x,stroke[0].y);
  for(const p of stroke.slice(1))ctx.lineTo(p.x,p.y);
  ctx.stroke();ctx.restore();
}
document.addEventListener('contextmenu',e=>{if(game.phase==='playing')e.preventDefault();});
document.addEventListener('mousedown',e=>{
  if(game.phase!=='playing'||modalKind)return;
  if(e.button===1) {lookDrag=true;e.preventDefault();}
  if(e.button===2 && !drawing) {
    e.preventDefault();drawing=true;game.drawing=true;stroke=[{x:canvas.width/2,y:canvas.height/2}];drawLayer.classList.add('active');
  }
  if(e.button===0 && !drawing)game.cast(view.aim());
});
document.addEventListener('mousemove',e=>{
  if(game.phase!=='playing')return;
  if(drawing) {
    const p=stroke[stroke.length-1];
    const next={x:p.x+e.movementX,y:p.y+e.movementY};
    if(Math.hypot(next.x-p.x,next.y-p.y)>0 && stroke.length<1500) {stroke.push(next);drawStroke();}
  } else if(document.pointerLockElement||lookDrag) {
    game.yaw-=e.movementX*0.0023*settings.sensitivity;
    game.pitch=Math.max(-1.1,Math.min(0.65,game.pitch-e.movementY*0.0023*settings.sensitivity));
  }
});
document.addEventListener('mouseup',e=>{
  if(e.button===1)lookDrag=false;
  if(e.button!==2||!drawing)return;
  const result=recognize(stroke);clearDraw();
  if(game.phase==='playing') {
    if(result.glyph) {game.addGlyph(result.glyph);sound(480+BASE_GLYPHS.indexOf(result.glyph)*90,0.07);}
    else {toast('Glyph not recognized · try a larger, clearer shape');sound(150,0.08);}
  }
});
document.addEventListener('keydown',e=>{
  if(e.code==='Escape' && modalKind) {e.preventDefault();closeModal();return;}
  
  if(game.phase!=='playing')return;
  if(['Space','Backspace','Enter','KeyQ','KeyW','KeyA','KeyS','KeyD'].includes(e.code))e.preventDefault();
  game.keys.add(e.code);if(e.repeat)return;
  if(e.code==='Escape') {clearDraw();game.pause();return;}
  if(e.code==='Space')game.dodge();
  if(e.code==='KeyQ')game.toggleLock();
  if(e.code==='Backspace')game.sequence.pop();
  if(e.code==='Enter')game.cast(view.aim());
  const index=['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code);
  if(index>=0)game.addGlyph(BASE_GLYPHS[index]);
  if(e.code==='Digit5'&&journal.has('balance'))game.addGlyph('balance');
});
document.addEventListener('keyup',e=>game.keys.delete(e.code));
document.addEventListener('pointerlockchange',()=>{
  const locked=!!document.pointerLockElement;
  if(hadLock&&!locked&&game.phase==='playing') {clearDraw();game.pause();}
  hadLock=locked;
});
document.addEventListener('pointerlockerror',()=>toast('Pointer lock unavailable · drag middle mouse to look'));
function lostFocus():void {lookDrag=false;clearDraw();if(game.phase==='playing')game.pause();}
window.addEventListener('blur',lostFocus);
document.addEventListener('visibilitychange',()=>{if(document.hidden)lostFocus();});
function updateHud():void {
  $('wave').textContent=String(game.encounter).padStart(2,'0')+' / 05';
  $('theme').textContent=THEME_NAMES[game.theme];
  $('hp').textContent=Math.ceil(game.hp)+' / '+game.maxHp+(game.shielded?' · Ward':'');
  $('health-bar').style.width=Math.max(0,game.hp/game.maxHp*100)+'%';
  $('focus-text').textContent=game.slowRecharge>0?'Recharging '+game.slowRecharge.toFixed(1)+'s':game.slowBudget.toFixed(1)+'s';
  $('focus-bar').style.width=game.slowBudget/1.5*100+'%';
  $('glyphs').innerHTML=Array.from({length:3},(_,i)=>game.sequence[i]?`<span class="glyph-slot filled">${glyphIcon(game.sequence[i])}</span>`:'<span class="glyph-slot">&middot;</span>').join('');
  const spell=resolveSpell(game.sequence);
  $('sequence-hint').textContent=spell&&game.isKnown(spell.id)?`${spell.name}${(game.cooldowns.get(spell.id)||0)>0?' · cooldown '+game.cooldowns.get(spell.id)!.toFixed(1)+'s':''}`:
    game.sequence.length?'Click to cast · Backspace to edit':'Draw a glyph to begin';
  $('reticle').classList.toggle('locked',game.lockId!==null);
}
renderReferenceHud();renderScreen();
let previous=performance.now(),accumulator=0,hudClock=0;
const STEP=1/120;
function frame(now:number):void {
  const dt=Math.min(0.05,Math.max(0,(now-previous)/1000));previous=now;
  const scale=game.timeScale(dt);
  if(game.phase==='playing') {
    accumulator+=dt*scale;
    while(accumulator>=STEP && game.phase==='playing') {game.step(STEP);accumulator-=STEP;}
  } else {accumulator=0;if(drawing)clearDraw();}
  game.render(accumulator/STEP);
  hudClock+=dt;if(hudClock>0.08) {hudClock=0;if(game.phase==='playing')updateHud();}
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
