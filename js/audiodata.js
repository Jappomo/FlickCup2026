// Flick Cup 2026 · js/audiodata.js (20 Nov 2026)
// Sounds and mix out of the code: data/audio.json, edited in Distal > Events > Audio.
//   {version:1, sounds:{id:{name, vol, pitch, rand, cool, layers:[...]}}, mix:{musicInMatch, crowd, fadeIn}}
// Only changed or new sounds are in the file: a sound the file does not have plays as the code makes it (audio.js sfx).
// A sound is layers played together, each after its own delay (seconds):
//   tone  {k:'tone', f0, f1, dur, vol, wave, delay, vel}   a pitch sliding from f0 to f1 Hz (sine, triangle, square, sawtooth)
//   noise {k:'noise', dur, vol, freq, q, attack, delay, vel} filtered noise (band-pass around freq)
//   file  {k:'file', src, vol, rate, delay, vel}           a recording in sounds/ (wav, mp3, ogg)
//   sound {k:'sound', id, delay}                           another sound
// vel: the layer follows how hard the hit was (sfx(k, v): v 0..60), with add = what it keeps at the softest.
// vol scales the whole sound, pitch is in semitones, rand = random pitch (± semitones), cool = ms before it can play again.
// Loaded after events.js, as a classic script: every file shares one scope.
'use strict';
// the code's own sounds (audio.js sfx), written as layers: Distal shows these and starts from them
const AUD_DEF={
  flick:{name:'Flick',cool:0,layers:[{k:'noise',dur:0.06,vol:0.5,add:0.1,freq:3200,q:1.2,vel:1},{k:'tone',f0:1400,f1:600,dur:0.05,vol:0.12,wave:'triangle',vel:1}]},
  tock:{name:'Figure hits figure',cool:35,group:'hit',layers:[{k:'tone',f0:820,f1:260,dur:0.09,vol:0.35,wave:'sine',vel:1},{k:'noise',dur:0.03,vol:0.2,freq:2400,q:2,vel:1}]},
  clack:{name:'Ball hits figure',cool:35,group:'hit',layers:[{k:'tone',f0:1700,f1:900,dur:0.05,vol:0.18,wave:'square',vel:1}]},
  net:{name:'Net',layers:[{k:'noise',dur:0.35,vol:0.25,freq:600,q:0.7,attack:0.02}]},
  whistle:{name:'Whistle',layers:[{k:'tone',f0:2750,f1:2650,dur:0.14,vol:0.12,wave:'sine'},{k:'noise',dur:0.14,vol:0.05,freq:2800,q:8},{k:'tone',f0:2750,f1:2650,dur:0.14,vol:0.12,wave:'sine',delay:0.18},{k:'noise',dur:0.14,vol:0.05,freq:2800,q:8,delay:0.18}]},
  goal:{name:'Goal',layers:[{k:'noise',dur:1.8,vol:0.35,freq:900,q:0.5,attack:0.25},{k:'noise',dur:1.4,vol:0.18,freq:2200,q:0.8,attack:0.15},{k:'sound',id:'whistle',delay:0.2}]},
  coin:{name:'Shop till',layers:[{k:'tone',f0:1320,f1:1320,dur:0.07,vol:0.16,wave:'square'},{k:'tone',f0:2640,f1:2640,dur:0.056,vol:0.05,wave:'sine'},{k:'tone',f0:1980,f1:1980,dur:0.32,vol:0.16,wave:'square',delay:0.07},{k:'tone',f0:3960,f1:3960,dur:0.256,vol:0.05,wave:'sine',delay:0.07},{k:'noise',dur:0.05,vol:0.12,freq:5200,q:3}]},
  moment:{name:'Moment',layers:[{k:'tone',f0:520,f1:1040,dur:0.25,vol:0.18,wave:'triangle'},{k:'tone',f0:780,f1:1560,dur:0.3,vol:0.16,wave:'triangle',delay:0.12},{k:'noise',dur:0.8,vol:0.15,freq:1500,q:0.6,attack:0.1}]}};
const AUD_MIX_DEF={musicInMatch:0.6,crowd:0.32,fadeIn:3.2};
const AUD={data:{version:1,sounds:{},mix:{}},bufs:{},last:{},hitT:0};
function audClean(o){const out={version:1,sounds:{},mix:{}};if(!o||typeof o!=='object')return out;
  if(o.sounds&&typeof o.sounds==='object')Object.entries(o.sounds).forEach(([id,s])=>{if(!/^[\w-]{1,40}$/.test(id)||!s||typeof s!=='object')return;
    out.sounds[id]={name:String(s.name||id).slice(0,60),vol:isFinite(+s.vol)?+s.vol:1,pitch:+s.pitch||0,rand:Math.max(0,+s.rand||0),cool:Math.max(0,+s.cool||0),group:s.group?String(s.group):undefined,
      layers:Array.isArray(s.layers)?s.layers.filter(l=>l&&typeof l==='object'&&/^(tone|noise|file|sound)$/.test(l.k)).slice(0,24):[]};});
  if(o.mix&&typeof o.mix==='object')Object.entries(o.mix).forEach(([k,v])=>{if(k in AUD_MIX_DEF&&isFinite(+v))out.mix[k]=+v;});
  return out;}
function audMix(k){const m=AUD.data.mix||{};return k in m?m[k]:AUD_MIX_DEF[k];}
function audSound(id){return (AUD.data.sounds||{})[id]||AUD_DEF[id]||null;}
// a recording in sounds/: decoded once
function audBuf(src){if(!AC||!src)return null;const c=AUD.bufs[src];if(c&&c.buf)return c.buf;if(c)return null;
  const e=AUD.bufs[src]={buf:null};fetch(/^(blob:|data:)/.test(src)?src:'sounds/'+src).then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(ab=>new Promise((ok,no)=>{const p=AC.decodeAudioData(ab,ok,no);if(p&&p.then)p.then(ok,no);})).then(b=>{e.buf=b;}).catch(()=>{e.bad=true;});return null;}
// one sound, its layers scheduled on the audio clock (no timers)
function audPlay(id,v,depth,at,rate){
  if(!AC||!BUS||!soundOn()||(depth||0)>4)return false;const d=audSound(id);if(!d)return false;
  const now=performance.now(),cool=+d.cool||0;
  if(cool){const key=d.group||id;if(now-(AUD.last[key]||0)<cool)return false;AUD.last[key]=now;}
  const a=clamp((v||20)/60,0.08,1),t0=(at||AC.currentTime)+0.005,sv=isFinite(+d.vol)?+d.vol:1;
  const semi=(+d.pitch||0)+(d.rand?(Math.random()*2-1)*d.rand:0),pr=(rate||1)*Math.pow(2,semi/12);
  (d.layers||[]).forEach(L=>{try{const t=t0+Math.max(0,+L.delay||0),vol=Math.max(0,(L.vel?(+L.vol||0)*a+(+L.add||0):(+L.vol||0)+(+L.add||0))*sv);
    if(L.k==='sound'){audPlay(L.id,v,(depth||0)+1,t,pr);return;}
    if(vol<=0)return;
    if(L.k==='tone'){const o=AC.createOscillator(),g=AC.createGain(),dur=Math.max(0.005,+L.dur||0.1);o.type=/^(sine|triangle|square|sawtooth)$/.test(L.wave)?L.wave:'sine';
      o.frequency.setValueAtTime(Math.max(20,(+L.f0||440)*pr),t);o.frequency.exponentialRampToValueAtTime(Math.max(30,(+L.f1||+L.f0||440)*pr),t+dur);
      g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);o.connect(g).connect(BUS.fx);o.start(t);o.stop(t+dur+0.02);}
    else if(L.k==='noise'){const dur=Math.max(0.005,+L.dur||0.1),len=Math.ceil(AC.sampleRate*dur),buf=AC.createBuffer(1,len,AC.sampleRate),dd=buf.getChannelData(0);for(let i=0;i<len;i++)dd[i]=Math.random()*2-1;
      const s=AC.createBufferSource();s.buffer=buf;const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=Math.max(20,(+L.freq||1000)*pr);f.Q.value=+L.q||1;
      const g=AC.createGain(),atk=Math.max(0.001,+L.attack||0.005);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+atk);g.gain.exponentialRampToValueAtTime(0.0001,t+Math.max(atk+0.005,dur));
      s.connect(f).connect(g).connect(BUS.fx);s.start(t);}
    else if(L.k==='file'){const b=audBuf(L.src);if(!b)return;const s=AC.createBufferSource(),g=AC.createGain();s.buffer=b;s.playbackRate.value=(+L.rate||1)*pr;g.gain.value=vol;s.connect(g).connect(BUS.fx);s.start(t);}
  }catch(e){console.warn('[audio]',id,e);}});
  return true;}
// sfx(k, v) everywhere in the game: the data's version when there is one, otherwise the code's
{const BASE=sfx;sfx=function(k,v){if(AUD.data.sounds&&AUD.data.sounds[k]){audPlay(k,v);return;}return BASE(k,v);};}
// the mix: music under a match, crowd level
{const BASE=applyVolumes;applyVolumes=function(){BASE();try{if(BUS&&AC&&typeof music!=='undefined')BUS.mu.gain.setTargetAtTime((SET.music/100)*(music.inMatch()?audMix('musicInMatch'):1),AC.currentTime,0.25);}catch(e){}};}
// every sound for Distal and the Events tab (built in + from the file)
function audioMeta(){const ids=[...new Set([...Object.keys(AUD_DEF),...Object.keys(AUD.data.sounds||{})])];
  return {def:JSON.parse(JSON.stringify(AUD_DEF)),mixDef:Object.assign({},AUD_MIX_DEF),current:JSON.parse(JSON.stringify(AUD.data)),ids,ready:!!AC};}
// the sound list of the Events tab follows the file
if(typeof eventsMeta==='function'){const BASE=eventsMeta;eventsMeta=function(){const m=BASE();try{m.sounds=audioMeta().ids;}catch(e){}return m;};}
addEventListener('DOMContentLoaded',()=>{if(typeof onDataFile==='function')onDataFile('audio',o=>{AUD.data=audClean(o);try{applyVolumes();}catch(e){}});});
