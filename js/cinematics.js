// Flick Cup 2026 · js/cinematics.js (20 Nov 2026)
// Cinematic sequences made in Distal > Events > Cinematics, saved in data/cinematics.json:
//   {version:1, seqs:{id:{name, on, who, dur, skip, bars, hud, anchor, keys:[{t, pos:[x,y,z], look:[x,y,z], fov, ease}], cues:[{t, op, ...}]}}}
// A sequence takes the camera for dur seconds: the keys are camera shots (where it is, what it looks at, the lens), joined
// by the ease of the key they lead to: smooth (a curve through the keys, slow in and out), linear, or cut (a jump).
// anchor 'ball' moves every key by where the ball is when the sequence starts (shots around a goal, wherever it is).
// cues fire at their time: the same actions as the Events tab (banner, toast, sound, light preset, effect, ...), plus
// music (next / stop) and slow motion (the match runs slower while the sequence plays).
// on: 'manual' (only from an Events graph: action Play cinematic, or from Distal) or a game moment: matchStart, kickoff,
// goal, halfTime, fullTime (who: any, mine, theirs for goals). skip: a press or click ends it. bars: letterbox. hud: keep the HUD.
// The match goes on underneath; only the camera, the bars and the HUD change.
// Loaded after events.js (it wraps updateCamera, eventsFire and evDo), as a classic script: every file shares one scope.
'use strict';
const CINE={data:{version:1,seqs:{}},on:null,pose:null,slow:1};
const CINE_TRIG={manual:'Only when called (Events tab, Distal)',matchStart:'Match starts',kickoff:'Kick-off',goal:'Goal',halfTime:'Half time',fullTime:'Full time'};
function cineClean(o){const out={version:1,seqs:{}};if(!o||typeof o!=='object'||!o.seqs||typeof o.seqs!=='object')return out;
  const v3=a=>Array.isArray(a)&&a.length===3&&a.every(x=>isFinite(+x))?a.map(Number):null;
  Object.entries(o.seqs).forEach(([id,q])=>{if(!/^[\w-]{1,40}$/.test(id)||!q||typeof q!=='object')return;
    const keys=(Array.isArray(q.keys)?q.keys:[]).map(k=>({t:Math.max(0,+k.t||0),pos:v3(k.pos),look:v3(k.look),fov:clamp(+k.fov||42,8,110),ease:/^(smooth|linear|cut)$/.test(k.ease)?k.ease:'smooth'})).filter(k=>k.pos&&k.look).sort((a,b)=>a.t-b.t);
    const cues=(Array.isArray(q.cues)?q.cues:[]).filter(c=>c&&typeof c==='object'&&c.op).map(c=>Object.assign({},c,{t:Math.max(0,+c.t||0)})).sort((a,b)=>a.t-b.t);
    out.seqs[id]={name:String(q.name||id).slice(0,60),on:q.on in CINE_TRIG?q.on:'manual',who:/^(any|mine|theirs)$/.test(q.who)?q.who:'any',
      dur:clamp(+q.dur||(keys.length?keys[keys.length-1].t:4)||4,0.2,120),skip:q.skip!==false,bars:q.bars!==false,hud:!!q.hud,anchor:q.anchor==='ball'?'ball':'world',
      off:!!q.off,keys,cues};});
  return out;}
// where the camera is at time t (seconds) of a sequence: {pos, look, fov}
function cineEval(q,t,base){
  const K=q.keys;if(!K.length)return null;const b=base||[0,0,0];
  const P=k=>[k.pos[0]+b[0],k.pos[1],k.pos[2]+b[2]],L=k=>[k.look[0]+b[0],k.look[1],k.look[2]+b[2]];
  if(t<=K[0].t)return {pos:P(K[0]),look:L(K[0]),fov:K[0].fov};
  if(t>=K[K.length-1].t){const k=K[K.length-1];return {pos:P(k),look:L(k),fov:k.fov};}
  let i=0;while(i<K.length-2&&t>=K[i+1].t)i++;
  const a=K[i],c=K[i+1],span=Math.max(1e-6,c.t-a.t);let u=(t-a.t)/span;
  if(c.ease==='cut')return {pos:P(a),look:L(a),fov:a.fov};
  const lin=c.ease==='linear';if(!lin)u=u*u*(3-2*u);
  // smooth: a Catmull-Rom curve through the keys before and after
  const k0=K[Math.max(0,i-1)],k3=K[Math.min(K.length-1,i+2)];
  const cr=(p0,p1,p2,p3)=>p1.map((_,j)=>{const a0=p0[j],a1=p1[j],a2=p2[j],a3=p3[j];return 0.5*((2*a1)+(-a0+a2)*u+(2*a0-5*a1+4*a2-a3)*u*u+(-a0+3*a1-3*a2+a3)*u*u*u);});
  const li=(p,q2)=>p.map((x,j)=>x+(q2[j]-x)*u);
  return {pos:lin?li(P(a),P(c)):cr(P(k0),P(a),P(c),P(k3)),look:lin?li(L(a),L(c)):cr(L(k0),L(a),L(c),L(k3)),fov:a.fov+(c.fov-a.fov)*u};}
function cineBars(on){let el=document.getElementById('cine-bars');
  if(!el){el=document.createElement('div');el.id='cine-bars';el.innerHTML='<i></i><i></i>';document.body.appendChild(el);
    const st=document.createElement('style');st.textContent='#cine-bars{position:fixed;inset:0;pointer-events:none;z-index:40}#cine-bars i{position:absolute;left:0;right:0;height:0;background:#000;transition:height .45s ease}#cine-bars i:first-child{top:0}#cine-bars i:last-child{bottom:0}#cine-bars.on i{height:11vh}'
      +'html.cine-hud #sb,html.cine-hud #prompt,html.cine-hud .dock,html.cine-hud #plays,html.cine-hud #coach,html.cine-hud #np{opacity:0!important;transition:opacity .3s;pointer-events:none}';document.head.appendChild(st);}
  el.classList.toggle('on',!!on);}
// play one sequence (an id of data/cinematics.json, or a sequence object from Distal)
function cinePlay(id,ctx){
  const q=typeof id==='object'&&id?cineClean({seqs:{x:id}}).seqs.x:CINE.data.seqs[id];if(!q||!q.keys.length)return false;
  cineStop(true);
  const base=q.anchor==='ball'&&typeof ball!=='undefined'?[ball.x,0,ball.z]:[0,0,0];
  CINE.on={q,id:typeof id==='string'?id:'',t0:performance.now(),t:0,next:0,base,ctx:ctx||{}};
  cineBars(q.bars);document.documentElement.classList.toggle('cine-hud',!q.hud);document.documentElement.classList.add('cine-on');
  return true;}
function cineStop(quiet){
  if(!CINE.on)return;CINE.on=null;CINE.slow=1;cineBars(false);document.documentElement.classList.remove('cine-hud','cine-on');
  try{camera.fov=CAMS.fov;camera.updateProjectionMatrix();if(!quiet)updateCamera(0,true);}catch(e){}}
function cineTick(){
  const c=CINE.on;if(!c)return null;const q=c.q;c.t=(performance.now()-c.t0)/1000;
  while(c.next<q.cues.length&&q.cues[c.next].t<=c.t){const cue=q.cues[c.next++];try{cineCue(cue,c);}catch(e){console.warn('[cinematics]',cue.op,e);}}
  if(c.t>=q.dur){cineStop();return null;}
  return cineEval(q,c.t,c.base);}
function cineCue(cue,c){
  if(cue.op==='music'){if(typeof music!=='undefined'){if(cue.value==='stop')music.halt();else music.next();}return;}
  if(cue.op==='slow'){CINE.slow=clamp(+cue.value||1,0.05,1);return;}
  if(cue.op==='cine'){if(cue.value&&cue.value!==c.id)setTimeout(()=>cinePlay(cue.value,c.ctx),0);return;}
  if(typeof evDo==='function')evDo(cue,c.ctx||{});}
// the camera: a playing sequence (or a pose Distal holds while you edit) wins over the game's framing
{const BASE=updateCamera;updateCamera=function(dt,snap){
  const p=CINE.pose||cineTick();if(!p)return BASE(dt,snap);
  camera.position.set(p.pos[0],p.pos[1],p.pos[2]);camera.lookAt(p.look[0],p.look[1],p.look[2]);
  if(Math.abs(camera.fov-p.fov)>1e-3){camera.fov=p.fov;camera.updateProjectionMatrix();}camera.updateMatrixWorld();
  cam.pos.copy(camera.position);cam.look.set(p.look[0],p.look[1],p.look[2]);};}
// slow motion: the physics steps get shorter while a cue asks for it
if(typeof runSim==='function'){const BASE=runSim;runSim=function(dt){return BASE(CINE.on?dt*CINE.slow:dt);};}
// a press, a click or a tap skips a sequence that can be skipped
['keydown','pointerdown'].forEach(ev=>addEventListener(ev,e=>{const c=CINE.on;if(!c||!c.q.skip||c.t<0.35||CINE.pose)return;if(ev==='keydown'&&/^(Shift|Control|Alt|Meta)/.test(e.key))return;cineStop();},true));
{let padHeld=false;setInterval(()=>{const c=CINE.on;let any=false;try{for(const p of (navigator.getGamepads?navigator.getGamepads():[])||[])if(p&&p.buttons.some(b=>b.pressed))any=true;}catch(e){}
  if(c&&c.q.skip&&c.t>0.35&&any&&!padHeld)cineStop();padHeld=any;},80);}
// the game's moments start the sequences set to them (the first one that is on); Events graphs can play any
if(typeof eventsFire==='function'){const BASE=eventsFire;eventsFire=function(type,ctx,test){const r=BASE.apply(this,arguments);
  try{if(!test&&type in CINE_TRIG&&type!=='manual'){const hit=Object.entries(CINE.data.seqs).find(([,q])=>!q.off&&q.on===type&&(type!=='goal'||q.who==='any'||(q.who==='mine'?evMine(ctx&&ctx.team):!evMine(ctx&&ctx.team))));if(hit)cinePlay(hit[0],ctx);}}catch(e){console.warn('[cinematics]',e);}
  return r;};}
if(typeof evDo==='function'){const BASE=evDo;evDo=function(op,ctx){if(op&&op.op==='cine'){cinePlay(op.value,ctx);return;}if(op&&op.op==='music'){cineCue(op,{ctx});return;}return BASE(op,ctx);};}
function cineMeta(){return {trig:Object.assign({},CINE_TRIG),current:JSON.parse(JSON.stringify(CINE.data)),playing:CINE.on?{id:CINE.on.id,t:CINE.on.t,dur:CINE.on.q.dur}:null,
  cam:{pos:camera.position.toArray(),look:cam.look.toArray(),fov:camera.fov},ball:typeof ball!=='undefined'?[ball.x,0,ball.z]:[0,0,0],pitch:{HX,HZ}};}
onDataFile('cinematics',o=>{CINE.data=cineClean(o);});
if(typeof eventsMeta==='function'){const BASE=eventsMeta;eventsMeta=function(){const m=BASE();try{m.cines=Object.entries(CINE.data.seqs).map(([id,q])=>({id,name:q.name}));}catch(e){}return m;};}
