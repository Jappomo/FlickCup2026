// Flick Cup 2026 · js/graphics.js
// Graphics settings: quality presets (Low, Medium, High, Ultra, Steam Deck) and the global look of the game.
// data/graphics.json (edited in Distal > Scene > Graphics):
//   look:     global, the same on every preset: tone mapping and exposure, AgX curve, colour grade, lens (chromatic
//             aberration, vignette, softness, grain, VHS), and the strength of each effect (AO, bounce light,
//             reflections, bloom, depth of field, dust).
//   presets:  {low, medium, high, ultra, deck}: which effects run and how well (render scale, anti-aliasing, shadows,
//             AO, reflections, bounce light, bloom, depth of field, lens effects, dust, frame cap).
//   expose:   {key: true} the preset settings a player can change in Settings > Graphics.
//   defaults: {desktop, touch, deck} the preset a fresh player starts on (deck = the Steam Deck build).
// The post chain (three r128 examples, bundled in lib/three-post.js, plus the passes written here):
//   normals + depth → Render | SSR → indirect light (GTAO, screen-space GI, contact shadows) → TAA → depth of field
//   → auto exposure (measure) → bloom → tone map + grade → lens → FXAA | SMAA → RCAS sharpening → grain
// Lights: PCSS soft shadows (patched shadow chunk), light probes (baked from data/probes.json or live, DDGI style).
// With "Post effects" off (Low) the table is drawn straight, as before, with three's own tone mapping.
// 20 Nov 2026: SSAO replaced by GTAO; bounce light replaced by screen-space GI (horizon based, also gives AO);
// new: TAA, RCAS, auto exposure, contact shadows, PCSS, light probes. GFX_GROUPS orders the Distal page.
// Replaces the old Quality chips (js/settings.js applyGraphics). Loaded by index.html after rulesdata.js, as a
// classic script: every file shares one scope.
'use strict';
const GFX_TONES=['ACES','AgX','AgX custom','Neutral','Reinhard','Cineon','Linear','None'];
const GFX_PRESETS=['low','medium','high','ultra','deck'];
const GFX_PNAME={low:'Low',medium:'Medium',high:'High',ultra:'Ultra',deck:'Steam Deck'};
// the settings: [key, label, help, type, a, b, step] (range: min, max, step · select: options)
const GFX_PCAT=[
  ['post','Post effects','Off = the table drawn straight (cheapest). Every effect below needs it.','toggle'],
  ['scale','Render scale','Share of the screen resolution the table is drawn at.','range',50,100,5],
  ['dpr','Max pixel density','Caps the pixel ratio on sharp screens (phones, iPad, Retina).','range',1,3,0.25],
  ['fps','Frame cap','0 = no cap. Saves battery on handhelds.','select',[0,30,40,60]],
  ['aa','Anti-aliasing','Smooths edges. FXAA is cheapest, MSAA 4x sharp on edges, TAA (temporal, TRAA) the smoothest: it also calms felt fibres, thin lines and the noise of AO and GI.','select',['Off','FXAA','SMAA','MSAA 4x','TAA']],
  ['rcas','Sharpening (RCAS)','AMD FidelityFX RCAS: brings back detail after TAA or a render scale under 100%. Strength in Look > Sharpening.','toggle'],
  ['shadows','Shadows','','toggle'],
  ['shadowRes','Shadow detail','Shadow map size.','select',[1024,2048,4096]],
  ['shadowSoft','Soft shadow edges','','toggle'],
  ['pcss','PCSS soft shadows','Percentage-closer soft shadows: sharp where a figure touches the cloth, softer further away, like a real lamp.','toggle'],
  ['contact','Contact shadows','Short screen-space shadows toward the sun: the dark line under every base and the ball.','toggle'],
  ['gtao','Ambient occlusion (GTAO)','Ground-truth AO (horizon based): soft darkening where figures meet the cloth and the borders.','toggle'],
  ['gtaoQ','AO quality','1 = half resolution, 2 slices · 2 = half, 3 slices · 3 = full, 4 slices.','range',1,3,1],
  ['ssgi','Screen-space GI','Bounce light from what is on screen (the SSGI node idea): green from the cloth on the figures, kit colours on the cloth.','toggle'],
  ['ssgiQ','GI quality','1 = half resolution, 2 slices · 2 = half, 3 · 3 = full, 4.','range',1,3,1],
  ['probes','Light probes','Soft room light on the figures and the ball from a grid of probes. Baked = from data/probes.json (Distal bakes it). Live (DDGI) = probes refresh while you play, so light changes show.','select',['Off','Baked','Live (DDGI)']],
  ['ssr','Reflections','Screen-space reflections on glossy surfaces. Heavy.','toggle'],
  ['ssrQ','Reflection quality','1 low · 2 medium · 3 high (no blur).','range',1,3,1],
  ['autoExp','Auto exposure','The camera adapts to how bright the view is, like an eye (Look > Auto exposure).','toggle'],
  ['bloom','Bloom','Glow around bright lights and flashes.','toggle'],
  ['bloomQ','Bloom quality','1 = half resolution · 2 = full.','range',1,2,1],
  ['dof','Depth of field','Cinematic = title screen, kick-off fly-in and goals only. Always = in play too (focus set in Look > Depth of field).','select',['Off','Cinematic','Always']],
  ['lens','Film effects','Vignette, chromatic aberration, lens softness, grain, VHS.','toggle'],
  ['dust','Dust in the air','Drifting dust motes over the table.','toggle'],
  ['felt','Felt fibres','Short fur on the cloth (GPU instanced shell layers). Shows in close-ups.','toggle'],
  ['feltLayers','Felt layers','More layers = smoother fibres, slower.','range',4,24,1],
  ['puffs','Felt kick-up','Green felt fibres flicked out when a figure skates, stops or starts.','toggle'],
  ['clothDetail','Cloth detail','High-resolution felt weave on the cloth, on top of the field texture (any field).','toggle'],
  ['aniso','Texture filtering','Anisotropic filtering: keeps the cloth and the table sharp at low camera angles.','select',[1,2,4,8,16]],
  ['linesRes','Pitch lines resolution','Width in pixels of the pitch markings texture.','select',[2048,4096]],
];
const GFX_LCAT=[
  ['Tone',[['tone','Tone mapping','How bright light is squeezed into the screen.','select',GFX_TONES],['exposure','Exposure','On top of the scene exposure (Scene > Environment).','range',0.2,3,0.01]]],
  ['AgX custom curve',[['agx.contrast','Contrast','','range',0.5,4,0.01],['agx.toe','Toe','','range',0.5,8,0.01],['agx.shoulder','Shoulder','','range',0.5,8,0.01],['agx.pivot','Pivot','','range',0.2,0.9,0.001],['agx.mid','Mid level','','range',0.2,0.9,0.001],['agx.saturation','Saturation','','range',0,2,0.01],['agx.slope','Slope','','range',0.5,1.5,0.01],['agx.offset','Offset','','range',-0.2,0.2,0.001],['agx.power','Power','','range',0.5,2,0.01]]],
  ['Colour grade',[['grade.saturation','Saturation','','range',0,2,0.01],['grade.contrast','Contrast','','range',0.5,1.5,0.01],['grade.temperature','Temperature','Cool (-) to warm (+).','range',-1,1,0.01],['grade.tint','Tint','Green (-) to magenta (+).','range',-1,1,0.01],['grade.lift','Lift (blacks)','','range',-0.1,0.1,0.001],['grade.gain','Gain (whites)','','range',0.5,1.5,0.01]]],
  ['Lens',[['lens.ca','Chromatic aberration','','range',0,2,0.01],['lens.vignette','Vignette','','range',0,1,0.01],['lens.vignetteSoft','Vignette softness','','range',0.05,0.8,0.01],['lens.softness','Lens softness','Blur toward the edges, like a vintage lens.','range',0,1.5,0.01],['lens.grain','Film grain','','range',0,1,0.01],['lens.grainSize','Grain size','','range',1,4,0.1]]],
  ['VHS',[['vhs.tracking','Tracking','','range',0,1,0.01],['vhs.bleed','Chroma bleed','','range',0,1,0.01],['vhs.desat','Desaturate','','range',0,1,0.01],['vhs.tint','Tint','','range',0,1,0.01],['vhs.lift','Black lift','','range',0,1,0.01],['vhs.scanlines','Scanlines','','range',0,1,0.01],['vhs.noise','Tape noise','','range',0,1,0.01]]],
  ['Ambient occlusion (GTAO)',[['ao.intensity','Intensity','','range',0,3,0.01],['ao.radius','Radius','World units (a figure base is about 3).','range',0.5,12,0.1],['ao.bounce','Multi-bounce','Light bounced inside corners: keeps bright surfaces from going grey.','range',0,1,0.01]]],
  ['Screen-space GI',[['gi.intensity','Intensity','','range',0,4,0.01],['gi.radius','Radius','World units the bounce light reaches.','range',1,40,0.1]]],
  ['Contact shadows',[['contact.intensity','Darkness','','range',0,1,0.01],['contact.length','Length','World units the shadow ray travels toward the sun.','range',0.2,8,0.05],['contact.thickness','Thickness','How thick objects are taken to be (larger = fewer light leaks, more false shadow).','range',0.1,4,0.05]]],
  ['PCSS soft shadows',[['pcss.size','Light size','Bigger = softer shadows away from the contact point.','range',0.1,6,0.05],['pcss.samples','Samples','More = smoother, slower.','range',8,32,1]]],
  ['Light probes',[['probes.intensity','Intensity','','range',0,3,0.01],['probes.keep','Scene ambient kept','How much of the scene\'s own ambient and sky light stays on lit objects (the probes replace the rest).','range',0,1,0.01],
    ['probes.scope','Lights','Moving objects = figures, keepers and the ball (cheap). Everything = every lit surface.','select',['Moving objects','Everything']],
    ['probes.nx','Probes across','Along the length of the table.','range',2,24,1],['probes.nz','Probes deep','Across the table.','range',2,16,1],['probes.ny','Probe layers','Heights above the cloth.','range',1,6,1],['probes.top','Top height','Height of the highest layer (world units).','range',2,40,0.5],
    ['probes.res','Capture size','Pixels per cube face when a probe looks around.','select',[16,32,64]],['probes.rate','Live: probes per second','How fast Live (DDGI) refreshes the grid.','range',4,240,1],['probes.hyst','Live: smoothing','How much of the old light each refresh keeps (DDGI hysteresis).','range',0,0.98,0.01]]],
  ['Sharpening',[['sharpen.amount','Strength','RCAS strength (0 = off, 1 = the most).','range',0,1,0.01]]],
  ['TAA',[['taa.blend','New frame weight','Lower = smoother but more ghosting on fast moves.','range',0.03,0.5,0.01],['taa.clamp','History clamp','Lower = less ghosting, more flicker.','range',0.5,3,0.05]]],
  ['Auto exposure',[['autoexp.key','Target brightness','Middle grey the camera aims for.','range',0.02,1,0.005],['autoexp.comp','Compensation (EV)','','range',-3,3,0.05],['autoexp.min','Darkest (EV)','How far down it may go.','range',-6,0,0.1],['autoexp.max','Brightest (EV)','How far up it may go.','range',0,6,0.1],
    ['autoexp.up','Speed to brighter','','range',0.1,10,0.1],['autoexp.down','Speed to darker','','range',0.1,10,0.1],['autoexp.centre','Centre weight','Metering: 0 = whole view, 1 = the middle counts most.','range',0,1,0.01]]],
  ['Reflections',[['ssr.intensity','Intensity','','range',0,1,0.01],['ssr.maxRough','Up to roughness','Only surfaces this glossy or more reflect.','range',0,1,0.01],['ssr.distance','Max distance','','range',2,200,1]]],
  ['Bloom',[['bloom.strength','Strength','','range',0,2,0.01],['bloom.radius','Radius','','range',0,1,0.01],['bloom.threshold','Threshold','Brightness (HDR) where glow starts.','range',0,4,0.01]]],
  ['Depth of field',[['dof.target','Focus on','Ball and selected player keeps both sharp: the sharp zone stretches to cover the distance between them.','select',['Ball and selected player','Ball','Selected player','Camera target','Fixed distance']],['dof.range','Sharp zone','Extra depth kept sharp around the focus (world units).','range',0,60,0.5],['dof.focus','Focus distance','For Fixed distance.','range',10,400,1],['dof.aperture','Aperture','How fast things blur outside the sharp zone.','range',0,10,0.01],['dof.maxblur','Max blur','Cap on the blur (keep it low for play).','range',0,10,0.01],['dof.speed','Focus speed','How fast the focus follows.','range',0.5,20,0.1]]],
  ['Dust',[['dust.amount','Amount','','range',0,1,0.01],['dust.size','Size','','range',0.2,3,0.01],['dust.brightness','Brightness','','range',0,2,0.01]]],
  ['Felt fibres',[['felt.height','Pile height','World units (a figure base is about 3 across).','range',0.05,1.2,0.01],['felt.density','Density','Fibres per world unit.','range',1,20,0.1],['felt.shade','Root shadow','How dark the cloth gets between fibres.','range',0,1,0.01],['felt.sheen','Sheen','Light on the fibre tips, stronger at low angles.','range',0,1.5,0.01],['felt.lean','Lean','How much the fibres lie over (brushed felt).','range',0,1,0.01],['felt.fade','Distance fade','Fibres fade where they get smaller than a pixel.','range',0.2,2,0.01]]],
  ['Cloth detail',[['cloth.amount','Strength','','range',0,1,0.01],['cloth.scale','Tile size','World units one detail tile covers (smaller = finer).','range',2,40,0.1],['cloth.fine','Fine fibres','Share of the second, finer layer.','range',0,1,0.01],['cloth.rough','Roughness variation','','range',0,0.5,0.01]]],
  ['Felt kick-up',[['puff.style','Style','Fibres: short green felt fibres flicked out from the base, like turf. Dust: soft clouds.','select',['Fibres','Dust']],['puff.amount','Amount','','range',0,3,0.01],['puff.size','Size','','range',0.2,3,0.01],['puff.life','Life','Seconds.','range',0.2,2.5,0.01],['puff.opacity','Opacity','','range',0,1,0.01],['puff.tint','Tint','0 = pale dust, 1 = cloth green.','range',0,1,0.01],['puff.ball','Ball puffs','Share of puffs the ball makes.','range',0,1,0.01]]],
];
// how the Distal page groups the settings: each group = its preset rows + its Look sections, side by side
const GFX_GROUPS=[
  {id:'output',name:'Output',info:'Resolution and frame rate.',keys:['post','scale','dpr','fps'],look:[]},
  {id:'aa',name:'Anti-aliasing and sharpening',info:'TAA and RCAS work as a pair: TAA smooths, RCAS gives back the detail.',keys:['aa','rcas'],look:['TAA','Sharpening']},
  {id:'shadow',name:'Shadows',info:'Shadow map, PCSS softness and screen-space contact shadows.',keys:['shadows','shadowRes','shadowSoft','pcss','contact'],look:['PCSS soft shadows','Contact shadows']},
  {id:'gi',name:'Indirect light',info:'GTAO, screen-space GI and light probes (baked or live DDGI).',keys:['gtao','gtaoQ','ssgi','ssgiQ','probes'],look:['Ambient occlusion (GTAO)','Screen-space GI','Light probes']},
  {id:'refl',name:'Reflections',info:'',keys:['ssr','ssrQ'],look:['Reflections']},
  {id:'cam',name:'Camera and colour',info:'Exposure, tone mapping, grade, bloom, depth of field, lens.',keys:['autoExp','bloom','bloomQ','dof','lens'],look:['Tone','Auto exposure','AgX custom curve','Colour grade','Bloom','Depth of field','Lens','VHS']},
  {id:'table',name:'Table detail',info:'Cloth, felt fibres, kick-up, dust, textures.',keys:['felt','feltLayers','puffs','clothDetail','aniso','linesRes','dust'],look:['Felt fibres','Cloth detail','Felt kick-up','Dust']}];
const GFX_DEF={version:1,
  look:{tone:'ACES',exposure:1,
    agx:{contrast:1.95,toe:3.9,shoulder:3.81,pivot:0.639,mid:0.563,saturation:1,slope:1,offset:0,power:1},
    grade:{saturation:1,contrast:1,temperature:0,tint:0,lift:0,gain:1},
    lens:{ca:0.25,vignette:0.3,vignetteSoft:0.55,softness:0.2,grain:0.12,grainSize:1.5},
    vhs:{tracking:0,bleed:0,desat:0,tint:0,lift:0,scanlines:0,noise:0},
    ao:{intensity:1.2,radius:4,bounce:0.6},gi:{intensity:2,radius:10},ssr:{intensity:0.5,maxRough:0.35,distance:40},
    contact:{intensity:0.7,length:2.5,thickness:1},pcss:{size:1.5,samples:16},
    probes:{intensity:1,keep:0.5,scope:'Moving objects',nx:12,nz:8,ny:3,top:12,res:32,rate:40,hyst:0.85},
    sharpen:{amount:0.4},taa:{blend:0.1,clamp:1.25},
    autoexp:{key:0.11,comp:0,min:-2,max:2,up:2.5,down:1.2,centre:0.5},
    bloom:{strength:0.25,radius:0.4,threshold:1},dof:{target:'Ball and selected player',range:8,focus:150,aperture:2.5,maxblur:2,speed:6},dust:{amount:0.5,size:1,brightness:0.5},
    felt:{height:0.3,density:9,shade:0.3,sheen:0.3,lean:0.45,fade:1},cloth:{amount:0.35,scale:9,fine:0.45,rough:0.12},puff:{style:'Fibres',amount:1,size:1.1,life:0.7,opacity:0.6,tint:1,ball:0.5}},
  presets:{
    low:{post:false,scale:75,dpr:1,fps:0,aa:'FXAA',rcas:false,shadows:true,shadowRes:1024,shadowSoft:false,pcss:false,contact:false,gtao:false,gtaoQ:1,ssgi:false,ssgiQ:1,probes:'Off',ssr:false,ssrQ:1,autoExp:false,bloom:false,bloomQ:1,dof:'Off',lens:false,dust:false,felt:false,feltLayers:6,puffs:true,clothDetail:false,aniso:4,linesRes:2048},
    medium:{post:true,scale:90,dpr:1.5,fps:0,aa:'FXAA',rcas:true,shadows:true,shadowRes:2048,shadowSoft:true,pcss:false,contact:true,gtao:true,gtaoQ:1,ssgi:false,ssgiQ:1,probes:'Baked',ssr:false,ssrQ:1,autoExp:false,bloom:true,bloomQ:1,dof:'Cinematic',lens:true,dust:false,felt:true,feltLayers:8,puffs:true,clothDetail:true,aniso:8,linesRes:4096},
    high:{post:true,scale:100,dpr:2,fps:0,aa:'TAA',rcas:true,shadows:true,shadowRes:2048,shadowSoft:true,pcss:true,contact:true,gtao:true,gtaoQ:2,ssgi:false,ssgiQ:1,probes:'Baked',ssr:false,ssrQ:1,autoExp:false,bloom:true,bloomQ:2,dof:'Cinematic',lens:true,dust:true,felt:true,feltLayers:12,puffs:true,clothDetail:true,aniso:16,linesRes:4096},
    ultra:{post:true,scale:100,dpr:2.5,fps:0,aa:'TAA',rcas:true,shadows:true,shadowRes:4096,shadowSoft:true,pcss:true,contact:true,gtao:true,gtaoQ:3,ssgi:true,ssgiQ:2,probes:'Live (DDGI)',ssr:true,ssrQ:2,autoExp:true,bloom:true,bloomQ:2,dof:'Cinematic',lens:true,dust:true,felt:true,feltLayers:16,puffs:true,clothDetail:true,aniso:16,linesRes:4096},
    deck:{post:true,scale:100,dpr:1,fps:0,aa:'TAA',rcas:true,shadows:true,shadowRes:2048,shadowSoft:true,pcss:false,contact:true,gtao:true,gtaoQ:1,ssgi:false,ssgiQ:1,probes:'Baked',ssr:false,ssrQ:1,autoExp:false,bloom:true,bloomQ:1,dof:'Cinematic',lens:true,dust:false,felt:true,feltLayers:8,puffs:true,clothDetail:true,aniso:8,linesRes:2048}},
  expose:{scale:true,aa:true,rcas:true,shadows:true,gtao:true,bloom:true,dof:true,lens:true,fps:true,felt:true,puffs:true,clothDetail:true,aniso:true},
  defaults:{desktop:'high',touch:'medium',deck:'deck'}};
// keys renamed on 20 Nov 2026 (SSAO became GTAO): old files and old player choices are read with the new names
const GFX_RENAME={ssao:'gtao',ssaoQ:'gtaoQ'};
function gfxRenameKeys(o){if(!o||typeof o!=='object')return o;Object.keys(GFX_RENAME).forEach(k=>{if(k in o){if(!(GFX_RENAME[k] in o))o[GFX_RENAME[k]]=o[k];delete o[k];}});return o;}
const GFX={data:JSON.parse(JSON.stringify(GFX_DEF)),P:null,L:null,preset:'high',force:'',built:null,broken:false,
  sceneTone:THREE.ACESFilmicToneMapping,cine:0,cineFocus:null,lastDraw:0,shadowSig:'',warned:false,
  deck:!!(window.FLICK_BUILD&&window.FLICK_BUILD.platform==='steamdeck'),
  touch:matchMedia('(pointer:coarse)').matches&&!matchMedia('(pointer:fine)').matches};
const gfxGet=(o,p)=>p.split('.').reduce((a,k)=>a==null?undefined:a[k],o);
// deep-merge a file over the defaults, keeping only known keys and the default's type
function gfxClean(o){const out=JSON.parse(JSON.stringify(GFX_DEF));if(!o||typeof o!=='object')return out;
  o=JSON.parse(JSON.stringify(o));if(o.presets)GFX_PRESETS.forEach(p=>gfxRenameKeys(o.presets[p]));gfxRenameKeys(o.expose);
  const deep=(t,s)=>{if(!s||typeof s!=='object')return;Object.keys(t).forEach(k=>{if(!(k in s))return;const v=s[k],d=t[k];
    if(d&&typeof d==='object'&&!Array.isArray(d))deep(d,v);else if(typeof d==='number'){if(isFinite(+v)&&v!==null&&v!=='')t[k]=+v;}
    else if(typeof d==='boolean')t[k]=!!v;else if(typeof d==='string'&&typeof v==='string')t[k]=v;});};
  deep(out.look,o.look);GFX_PRESETS.forEach(p=>deep(out.presets[p],o.presets&&o.presets[p]));
  if(o.expose&&typeof o.expose==='object'){out.expose={};GFX_PCAT.forEach(([k])=>{if(o.expose[k])out.expose[k]=true;});if(o.expose.deckPreset)out.expose.deckPreset=true;}
  if(o.defaults&&typeof o.defaults==='object')['desktop','touch','deck'].forEach(k=>{if(GFX_PRESETS.includes(o.defaults[k]))out.defaults[k]=o.defaults[k];});
  return out;}
// the player's choice (Settings > Graphics): SET.gfx = {p: 'auto' | preset id, o: {key: value} for exposed settings}
function gfxPlayer(){if(!SET.gfx||typeof SET.gfx!=='object')SET.gfx={p:'auto',o:{}};if(!SET.gfx.o||typeof SET.gfx.o!=='object')SET.gfx.o={};gfxRenameKeys(SET.gfx.o);return SET.gfx;}
function gfxAuto(){const d=GFX.data.defaults;return GFX.deck?d.deck:GFX.touch?d.touch:d.desktop;}
function gfxEffective(){
  const D=GFX.data,pl=gfxPlayer();
  let id=GFX.force||(pl.p==='auto'||!D.presets[pl.p]?gfxAuto():pl.p);if(!D.presets[id])id='high';
  const P=Object.assign({},D.presets[id]);
  if(!GFX.force)Object.keys(pl.o).forEach(k=>{if(D.expose[k]&&k in P)P[k]=pl.o[k];});
  GFX.preset=id;GFX.P=P;GFX.L=D.look;return P;}
// ---------------- shaders ----------------
const GFX_VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const GFX_HASH='float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}';
// view position from the depth texture (shared by the indirect light, contact shadow and TAA shaders)
const GFX_VIEW=`#include <packing>
uniform sampler2D tDepth,tNormal;uniform mat4 invProj;uniform float near,far;
float dz(vec2 uv){return texture2D(tDepth,uv).x;}
vec3 vpos(vec2 uv,float d){vec4 c=vec4(vec3(uv,d)*2.-1.,1.);vec4 v=invProj*c;return v.xyz/v.w;}
vec3 nrm(vec2 uv){return normalize(unpackRGBToNormal(texture2D(tNormal,uv).xyz));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
// Indirect light, one pass (half or full resolution): GTAO visibility (Jimenez 2016 / XeGTAO slices) in alpha and, with
// GI on, the light the same horizon walk finds (screen-space GI, like three's SSGI node) in rgb. Defines SLICES, STEPS, GI.
function gfxHbilMat(slices,steps,gi){
  return new THREE.ShaderMaterial({defines:{SLICES:slices,STEPS:steps,GI:gi?1:0},
    uniforms:{tDepth:{value:null},tNormal:{value:null},tColor:{value:null},invProj:{value:new THREE.Matrix4()},proj:{value:new THREE.Matrix4()},near:{value:1},far:{value:1000},
      radius:{value:4},giRadius:{value:10},frame:{value:0},fullRes:{value:new THREE.Vector2(4,4)}},
    vertexShader:GFX_VS,fragmentShader:GFX_VIEW+`
uniform sampler2D tColor;uniform mat4 proj;uniform float radius,giRadius,frame;uniform vec2 fullRes;varying vec2 vUv;
float acs(float x){return acos(clamp(x,-1.,1.));}
void main(){float d=dz(vUv);if(d>=1.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec3 P=vpos(vUv,d),N=nrm(vUv),V=normalize(-P);
  float R=GI==1?max(radius,giRadius):radius;
  float rpx=min(R*proj[1][1]*.5*fullRes.y/max(-P.z,.1),fullRes.y*.3);
  if(rpx<1.5){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  float n1=ign(gl_FragCoord.xy+frame*5.588238),n2=ign(gl_FragCoord.yx*1.31+vec2(17.,3.)+frame*3.17);
  float vis=0.;vec3 gi=vec3(0.);
  for(int s=0;s<SLICES;s++){
    float phi=(float(s)+n1)/float(SLICES)*3.14159265;vec2 dir=vec2(cos(phi),sin(phi));vec3 dv=vec3(dir,0.);
    vec3 od=dv-dot(dv,V)*V;vec3 ax=normalize(cross(od,V));vec3 pn=N-ax*dot(N,ax);float pl=length(pn);
    float cn=clamp(dot(pn,V)/max(pl,1e-4),-1.,1.);float n=sign(dot(od,pn))*acs(cn);
    float lo0=cos(n+1.5707963),lo1=cos(n-1.5707963),hc0=lo0,hc1=lo1;
    for(int side=0;side<2;side++){float sd=side==0?1.:-1.,lo=side==0?lo0:lo1;
      for(int j=0;j<STEPS;j++){float t=(float(j)+n2)/float(STEPS);t*=t;
        vec2 suv=vUv+dir*sd*max(t*rpx,1.+float(j))/fullRes;
        if(suv.x<0.||suv.y<0.||suv.x>1.||suv.y>1.)break;
        float sdp=dz(suv);vec3 dl=vpos(suv,sdp)-P;float dist=length(dl);vec3 dn=dl/max(dist,1e-4);
        float hcr=dot(dn,V),hc=mix(lo,hcr,clamp(1.-(dist-radius*.4)/(radius*.6),0.,1.));
#if GI==1
        float prev=side==0?hc0:hc1,hg=mix(lo,hcr,clamp(1.-(dist-giRadius*.4)/(giRadius*.6),0.,1.));
        if(hg>prev&&sdp<1.){vec3 Ns=nrm(suv);float q=dist/(giRadius*.35);gi+=texture2D(tColor,suv).rgb*(hg-prev)*max(dot(N,dn),0.)*max(dot(Ns,-dn),0.)/(1.+q*q);}
#endif
        if(side==0)hc0=max(hc0,hc);else hc1=max(hc1,hc);}}
    float h0=-acs(hc1),h1=acs(hc0);h0=n+max(h0-n,-1.5707963);h1=n+min(h1-n,1.5707963);float sn=sin(n);
    vis+=pl*((cn+2.*h0*sn-cos(2.*h0-n))+(cn+2.*h1*sn-cos(2.*h1-n)))*.25;}
  gl_FragColor=vec4(gi/float(SLICES),clamp(vis/float(SLICES),0.,1.));}`});}
// Contact shadows: a short ray toward the sun through the depth buffer; 1 = lit, less = in a contact shadow
const GFX_CONTACT={defines:{CS_STEPS:12},
  uniforms:{tDepth:{value:null},tNormal:{value:null},invProj:{value:new THREE.Matrix4()},proj:{value:new THREE.Matrix4()},near:{value:1},far:{value:1000},L:{value:new THREE.Vector3(0,1,0)},len:{value:2.5},thick:{value:1},frame:{value:0}},
  vertexShader:GFX_VS,fragmentShader:GFX_VIEW+`
uniform mat4 proj;uniform vec3 L;uniform float len,thick,frame;varying vec2 vUv;
void main(){float d=dz(vUv);if(d>=1.){gl_FragColor=vec4(1.);return;}
  vec3 P=vpos(vUv,d),N=nrm(vUv);float ndl=dot(N,L);if(ndl<=.02){gl_FragColor=vec4(1.);return;}
  float n=ign(gl_FragCoord.xy+frame*5.588238),zs=1.+(-P.z)*.004;vec3 o=P+N*.04*zs+L*.03*zs;float sh=0.;
  for(int i=0;i<CS_STEPS;i++){float t=(float(i)+n)/float(CS_STEPS);vec3 q=o+L*len*t;vec4 c=proj*vec4(q,1.);vec2 uv=c.xy/c.w*.5+.5;
    if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)break;float dd=vpos(uv,dz(uv)).z-q.z;
    if(dd>.015*zs&&dd<thick*zs){sh=1.-t*.6;break;}}
  gl_FragColor=vec4(vec3(1.-sh*smoothstep(.02,.2,ndl)),1.);}`};
// put the indirect light on the picture: depth-aware blur of the (half resolution) results, then AO with multi-bounce,
// contact shadows and the GI bounce (tinted by the surface's own colour)
const GFX_LCOMP={uniforms:{tDiffuse:{value:null},tL:{value:null},tCS:{value:null},tDepth:{value:null},near:{value:1},far:{value:1000},res:{value:new THREE.Vector2()},
    aoOn:{value:0},aoK:{value:1},bounce:{value:0.5},csOn:{value:0},csK:{value:0.7},giOn:{value:0},giK:{value:1}},
  vertexShader:GFX_VS,fragmentShader:`#include <packing>
uniform sampler2D tDiffuse,tL,tCS,tDepth;uniform float near,far,aoOn,aoK,bounce,csOn,csK,giOn,giK;uniform vec2 res;varying vec2 vUv;
float vz(vec2 uv){return perspectiveDepthToViewZ(texture2D(tDepth,uv).x,near,far);}
void main(){vec4 c=texture2D(tDiffuse,vUv);float z0=vz(vUv),w=0.,cs=0.;vec4 s=vec4(0.);
  for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){vec2 uv=vUv+(vec2(float(x),float(y))-.5)/res;float wz=exp(-abs(vz(uv)-z0)*.8);s+=texture2D(tL,uv)*wz;cs+=texture2D(tCS,uv).r*wz;w+=wz;}
  s/=max(w,1e-4);cs/=max(w,1e-4);
  vec3 alb=clamp(c.rgb/(max(c.r,max(c.g,c.b))+.15),0.,1.);
  if(aoOn>.5){float ao=s.a;vec3 a=2.0404*alb-.3324,b=-4.7951*alb+.6417,cc=2.7552*alb+.6903;vec3 mb=max(vec3(ao),((ao*a+b)*ao+cc)*ao);
    c.rgb*=pow(clamp(mix(vec3(ao),mb,bounce),0.,1.),vec3(aoK));}
  if(csOn>.5)c.rgb*=mix(1.,cs,csK);
  if(giOn>.5)c.rgb+=s.rgb*alb*giK;
  gl_FragColor=c;}`};
// TAA (temporal reprojection, TRAA): the frame is drawn with a sub-pixel jitter, then blended with the history moved by the
// camera motion (from depth); the history is clipped to the colour range around each pixel so moving figures don't ghost
const GFX_TAA={uniforms:{tColor:{value:null},tHist:{value:null},tDepth:{value:null},invProjJ:{value:new THREE.Matrix4()},camWorld:{value:new THREE.Matrix4()},curVP:{value:new THREE.Matrix4()},prevVP:{value:new THREE.Matrix4()},
    res:{value:new THREE.Vector2()},blend:{value:0.1},clampK:{value:1.25},valid:{value:0}},
  vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tColor,tHist,tDepth;uniform mat4 invProjJ,camWorld,curVP,prevVP;uniform vec2 res;uniform float blend,clampK,valid;varying vec2 vUv;
vec3 toY(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
vec3 fromY(vec3 y){return vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){vec3 cur=texture2D(tColor,vUv).rgb;
  float d=texture2D(tDepth,vUv).x;vec4 v=invProjJ*vec4(vec3(vUv,d)*2.-1.,1.);v/=v.w;vec4 wp=camWorld*v;
  vec4 pc=prevVP*wp,cc=curVP*wp;vec2 vel=cc.xy/cc.w*.5-pc.xy/pc.w*.5;vec2 huv=vUv-vel;
  vec3 m1=vec3(0.),m2=vec3(0.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 s=toY(texture2D(tColor,vUv+vec2(float(x),float(y))/res).rgb);m1+=s;m2+=s*s;}
  m1/=9.;m2/=9.;vec3 sg=sqrt(max(m2-m1*m1,0.))*clampK;vec3 ctr=m1,ext=sg+1e-4;
  vec3 h=toY(texture2D(tHist,huv).rgb),dv=h-ctr;vec3 a=abs(dv/ext);float m=max(a.x,max(a.y,a.z));if(m>1.)h=ctr+dv/m;
  vec3 hist=max(fromY(h),0.);
  float k=blend;if(valid<.5||huv.x<0.||huv.y<0.||huv.x>1.||huv.y>1.)k=1.;
  float wc=k/(1.+lum(cur)),wh=(1.-k)/(1.+lum(hist));
  gl_FragColor=vec4((cur*wc+hist*wh)/max(wc+wh,1e-5),1.);}`};
// RCAS (AMD FidelityFX robust contrast adaptive sharpening), on the final picture; sharp = 2^-stops
const GFX_RCAS={uniforms:{tDiffuse:{value:null},res:{value:new THREE.Vector2()},sharp:{value:0.5}},
  vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 res;uniform float sharp;varying vec2 vUv;
void main(){vec2 t=1./res;vec3 b=texture2D(tDiffuse,vUv+vec2(0.,t.y)).rgb,d=texture2D(tDiffuse,vUv-vec2(t.x,0.)).rgb,e=texture2D(tDiffuse,vUv).rgb,
  f=texture2D(tDiffuse,vUv+vec2(t.x,0.)).rgb,h=texture2D(tDiffuse,vUv-vec2(0.,t.y)).rgb;
  vec3 mn=min(min(b,d),min(f,h)),mx=max(max(b,d),max(f,h));
  vec3 hitMin=mn/(4.*mx+1e-4),hitMax=(1.-mx)/(4.*mn-4.-1e-4);vec3 lr=max(-hitMin,hitMax);
  float lobe=max(-.1875,min(max(lr.r,max(lr.g,lr.b)),0.))*sharp;
  gl_FragColor=vec4(clamp((lobe*(b+d+f+h)+e)/(4.*lobe+1.),0.,1.),1.);}`};
// auto exposure on the GPU (no read back): log luminance (64 x 64, centre weighted) → 8 x 8 → 1 x 1 → adapted over time.
// Values are kept as (log2 + 16) / 32 so 8-bit buffers work too.
const GFX_LUM={uniforms:{tDiffuse:{value:null},centre:{value:0.5}},vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tDiffuse;uniform float centre;varying vec2 vUv;
void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(max(c,0.),vec3(.2126,.7152,.0722));vec2 q=vUv-.5;float w=mix(1.,exp(-dot(q,q)*8.),centre);
  gl_FragColor=vec4(clamp((log2(max(l,1e-4))+16.)/32.,0.,1.)*w,w,0.,1.);}`};
const GFX_LUMRED={uniforms:{tIn:{value:null},inRes:{value:new THREE.Vector2()}},vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tIn;uniform vec2 inRes;varying vec2 vUv;
void main(){vec2 b=floor(gl_FragCoord.xy)*8.;vec2 s=vec2(0.);for(int x=0;x<8;x++)for(int y=0;y<8;y++)s+=texture2D(tIn,(b+vec2(float(x),float(y))+.5)/inRes).xy;gl_FragColor=vec4(s/64.,0.,1.);}`};
const GFX_AE={uniforms:{tCur:{value:null},tPrev:{value:null},kUp:{value:0.05},kDown:{value:0.02},reset:{value:1}},vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tCur,tPrev;uniform float kUp,kDown,reset;varying vec2 vUv;
void main(){vec2 c=texture2D(tCur,vec2(.5)).xy;float cur=c.y>1e-5?(c.x/c.y)*32.-16.:-4.;float p=texture2D(tPrev,vec2(.5)).r*32.-16.;
  float n=reset>.5?cur:p+(cur-p)*(cur>p?kUp:kDown);gl_FragColor=vec4((n+16.)/32.,0.,0.,1.);}`};
// tone mapping (ACES, AgX, AgX custom, Neutral, Reinhard, Cineon, Linear, None), exposure, grade, linear to sRGB
const GFX_OUT={uniforms:{tDiffuse:{value:null},exposure:{value:1},tone:{value:0},
    agxContrast:{value:1.95},agxToe:{value:3.9},agxShoulder:{value:3.81},agxPivot:{value:0.639},agxMid:{value:0.563},agxSat:{value:1},agxSlope:{value:1},agxOffset:{value:0},agxPower:{value:1},
    sat:{value:1},con:{value:1},temp:{value:0},tint:{value:0},lift:{value:0},gain:{value:1},tAE:{value:null},aeOn:{value:0},aeKey:{value:0.18},aeMin:{value:-2},aeMax:{value:2},aeComp:{value:0}},
  vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tDiffuse,tAE;uniform float aeOn,aeKey,aeMin,aeMax,aeComp;uniform float exposure,tone,agxContrast,agxToe,agxShoulder,agxPivot,agxMid,agxSat,agxSlope,agxOffset,agxPower,sat,con,temp,tint,lift,gain;varying vec2 vUv;
const mat3 S2R=mat3(vec3(0.6274,0.0691,0.0164),vec3(0.3293,0.9195,0.0880),vec3(0.0433,0.0113,0.8956));
const mat3 R2S=mat3(vec3(1.6605,-0.1246,-0.0182),vec3(-0.5876,1.1329,-0.1006),vec3(-0.0728,-0.0083,1.1187));
const mat3 AgIn=mat3(vec3(0.856627153315983,0.137318972929847,0.11189821299995),vec3(0.0951212405381588,0.761241990602591,0.0767994186031903),vec3(0.0482516061458583,0.101439036467562,0.811302368396859));
const mat3 AgOut=mat3(vec3(1.1271005818144368,-0.1413297634984383,-0.14132976349843826),vec3(-0.11060664309660323,1.157823702216272,-0.11060664309660294),vec3(-0.016493938717834573,-0.016493938717834257,1.2519364065950405));
vec3 rrt(vec3 v){vec3 a=v*(v+0.0245786)-0.000090537;vec3 b=v*(0.983729*v+0.4329510)+0.238081;return a/b;}
vec3 aces(vec3 c){const mat3 I=mat3(vec3(0.59719,0.07600,0.02840),vec3(0.35458,0.90834,0.13383),vec3(0.04823,0.01566,0.83777));
  const mat3 O=mat3(vec3(1.60475,-0.10208,-0.00327),vec3(-0.53108,1.10813,-0.07276),vec3(-0.07367,-0.00605,1.07602));c/=0.6;c=I*c;c=rrt(c);c=O*c;return clamp(c,0.,1.);}
vec3 agxPoly(vec3 x){vec3 x2=x*x,x4=x2*x2;return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232;}
float agxSig(float x){float d=agxContrast*(x-agxPivot);float lim=d<0.?agxMid:1.-agxMid,pw=d<0.?agxToe:agxShoulder;return d/pow(1.+pow(abs(d)/lim,pw),1./pw)+agxMid;}
vec3 agx(vec3 c,bool custom){c=S2R*c;c=AgIn*c;c=clamp((log2(max(c,1e-10))+12.47393)/16.499999,0.,1.);
  if(custom){c=vec3(agxSig(c.r),agxSig(c.g),agxSig(c.b));c=pow(max(c*agxSlope+agxOffset,0.),vec3(agxPower));float l=dot(c,vec3(0.2126,0.7152,0.0722));c=l+agxSat*(c-l);}else c=agxPoly(c);
  c=AgOut*c;c=pow(max(vec3(0.),c),vec3(2.2));c=R2S*c;return clamp(c,0.,1.);}
vec3 neutral(vec3 c){const float S=0.76,D=0.15;float x=min(c.r,min(c.g,c.b));float off=x<0.08?x-6.25*x*x:0.04;c-=off;float pk=max(c.r,max(c.g,c.b));if(pk<S)return c;
  float d=1.-S;float np=1.-d*d/(pk+d-S);c*=np/pk;float g=1.-1./(D*(pk-np)+1.);return mix(c,vec3(np),g);}
vec3 toSRGB(vec3 c){c=max(c,0.);return mix(pow(c,vec3(0.41666))*1.055-0.055,c*12.92,step(c,vec3(0.0031308)));}
void main(){vec4 t=texture2D(tDiffuse,vUv);vec3 c=t.rgb*exposure;
  if(aeOn>.5){float lg=texture2D(tAE,vec2(.5)).r*32.-16.;c*=exp2(clamp(log2(aeKey)-lg,aeMin,aeMax)+aeComp);}
  c*=vec3(1.+temp*.12+tint*.05,1.-tint*.1,1.-temp*.12+tint*.05);
  int m=int(tone+.5);
  if(m==0)c=aces(c);else if(m==1)c=agx(c,false);else if(m==2)c=agx(c,true);else if(m==3)c=clamp(neutral(c),0.,1.);
  else if(m==4)c=clamp(c/(1.+c),0.,1.);else if(m==5){c=max(vec3(0.),c-0.004);c=pow((c*(6.2*c+.5))/(c*(6.2*c+1.7)+.06),vec3(2.2));}else if(m==6)c=clamp(c,0.,1.);
  c=toSRGB(c);
  c=c*gain+lift;c=(c-.5)*con+.5;float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat);
  gl_FragColor=vec4(clamp(c,0.,1.),1.);}`};
// display-space lens: chromatic aberration, lens softness, VHS (tracking, bleed, desaturate, tint, black lift, scanlines, noise), vignette
const GFX_LENS={uniforms:{tDiffuse:{value:null},resolution:{value:new THREE.Vector2()},time:{value:0},ca:{value:0},vignette:{value:0.3},vignetteSoft:{value:0.55},softness:{value:0},
    vTrack:{value:0},vBleed:{value:0},vDesat:{value:0},vTint:{value:0},vLift:{value:0},vScan:{value:0},vNoise:{value:0}},
  vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 resolution;uniform float time,ca,vignette,vignetteSoft,softness,vTrack,vBleed,vDesat,vTint,vLift,vScan,vNoise;varying vec2 vUv;${GFX_HASH}
void main(){vec2 uv=vUv,c=uv-.5;
uv.x+=vTrack*.004*sin(uv.y*240.+time*9.)*step(.75,h(vec2(floor(uv.y*60.),floor(time*4.))));
vec2 off=c*ca*.012;vec3 col=vec3(texture2D(tDiffuse,uv+off).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-off).b);
if(softness>0.){float r2=dot(c,c)*4.;vec2 px=softness*r2*3./resolution;vec3 a=col;
a+=texture2D(tDiffuse,uv+vec2(px.x,px.y)).rgb+texture2D(tDiffuse,uv+vec2(-px.x,px.y)).rgb+texture2D(tDiffuse,uv+vec2(px.x,-px.y)).rgb+texture2D(tDiffuse,uv+vec2(-px.x,-px.y)).rgb+texture2D(tDiffuse,uv+vec2(px.x*1.6,0.)).rgb+texture2D(tDiffuse,uv-vec2(px.x*1.6,0.)).rgb;col=a/7.;}
float Y=dot(col,vec3(.299,.587,.114));
if(vBleed>0.){vec3 bl=vec3(0.);for(int i=-3;i<=3;i++)bl+=texture2D(tDiffuse,uv+vec2(float(i)*2./resolution.x,0.)).rgb;bl/=7.;float Yb=dot(bl,vec3(.299,.587,.114));col=mix(col,vec3(Y)+(bl-vec3(Yb)),vBleed);}
col=mix(col,vec3(dot(col,vec3(.299,.587,.114))),vDesat);
vec3 tw=col*vec3(1.06,1.,.9);tw=mix(tw,tw*vec3(.9,1.02,1.06),smoothstep(.5,0.,Y));col=mix(col,tw,vTint);
col=col*(1.-vLift*.12)+vLift*vec3(.07,.045,.1);
col*=1.-vScan*.14*(.5+.5*sin(gl_FragCoord.y*3.14159));
col+=(h(gl_FragCoord.xy+time)-.5)*vNoise*.09;
float vg=smoothstep(.8,.8-vignetteSoft,length(c*vec2(1.,.9)));col*=mix(1.,vg,vignette);
gl_FragColor=vec4(col,1.);}`};
const GFX_FILM={uniforms:{tDiffuse:{value:null},time:{value:0},amount:{value:0},size:{value:1.5}},
  vertexShader:GFX_VS,fragmentShader:`uniform sampler2D tDiffuse;uniform float time,amount,size;varying vec2 vUv;${GFX_HASH}
void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 g=floor(gl_FragCoord.xy/size);float n=(h(g+fract(time*13.7))+h(g*1.31+fract(time*7.3))-1.);
float Y=dot(c.rgb,vec3(.299,.587,.114));c.rgb+=n*amount*.12*(1.-Y*.6);gl_FragColor=c;}`};
// depth of field with a sharp zone: everything between focus-range and focus+range stays sharp, blur grows outside it
const GFX_DOF={uniforms:{tColor:{value:null},tDepth:{value:null},focus:{value:100},range:{value:8},aperture:{value:0.0003},maxblur:{value:0.004},nearClip:{value:1},farClip:{value:1000},aspect:{value:1}},
  vertexShader:GFX_VS,fragmentShader:`#include <packing>
uniform sampler2D tColor,tDepth;uniform float focus,range,aperture,maxblur,nearClip,farClip,aspect;varying vec2 vUv;
float bl(vec2 uv){float z=-perspectiveDepthToViewZ(texture2D(tDepth,uv).x,nearClip,farClip);return clamp((abs(z-focus)-range)*aperture,0.,maxblur);}
void main(){float b=bl(vUv);if(b<=1e-5){gl_FragColor=texture2D(tColor,vUv);return;}
vec4 c=texture2D(tColor,vUv);float w=1.;vec2 ac=vec2(1.,aspect);
for(int i=0;i<24;i++){float fi=float(i)+.5,a=fi*2.39996,r=sqrt(fi/24.);vec2 o=vec2(cos(a),sin(a))*r*b*ac;
float sb=bl(vUv+o);float k=sb>=r*b*.5||sb>=b?1.:.15;c+=texture2D(tColor,vUv+o)*k;w+=k;}
gl_FragColor=c/w;}`};
// ---------------- dust motes ----------------
function gfxDust(){
  const n=1400,pos=new Float32Array(n*3),seed=new Float32Array(n);
  for(let i=0;i<n;i++){pos[i*3]=-80+Math.random()*160;pos[i*3+1]=2+Math.random()*48;pos[i*3+2]=-55+Math.random()*110;seed[i]=Math.random();}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('seed',new THREE.BufferAttribute(seed,1));
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{uTime:{value:0},uSize:{value:1},uBright:{value:0.5},uPR:{value:1}},
    vertexShader:`attribute float seed;uniform float uTime,uSize,uPR;varying float vA;
void main(){vec3 p=position;float t=uTime*(.05+seed*.06)+seed*50.;p+=vec3(sin(t*1.3)*5.,sin(t*.7+seed*9.)*3.6-mod(uTime*.006+seed,1.)*6.,cos(t)*4.);
vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=uSize*uPR*(1.5+seed*3.)*(120./-mv.z);
vA=.35+.65*pow(.5+.5*sin(uTime*(.3+seed)+seed*30.),3.);}`,
    fragmentShader:`uniform float uBright;varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(vec3(1.,.97,.92)*a*vA*uBright*.5,1.);}`});
  const p=new THREE.Points(g,m);p.name='FX_Dust';p.frustumCulled=false;p.visible=false;p.renderOrder=5;p.userData.noPick=1;return p;}
// ---------------- felt fibres (shell layers, one instanced draw) ----------------
// The pitch cloth gets N stacked see-through layers (an InstancedMesh). Each layer keeps only the fibres still tall
// enough at its height, so they read as short pile. The blend is 2 x src x dst: 0.5 leaves the cloth as it is, darker
// shades the roots, lighter lights the tips, so it works on any field model, its lines and its shadows.
function gfxFeltMesh(n){
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,extensions:{derivatives:true},
    blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.DstColorFactor,blendDst:THREE.SrcColorFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
    uniforms:{uBase:{value:0.04},uH:{value:0.3},uDen:{value:5},uShade:{value:0.35},uSheen:{value:0.35},uLean:{value:0.35},uFade:{value:1},uSize:{value:new THREE.Vector2(132,88)}},
    vertexShader:`uniform float uBase,uH;varying vec2 vUv;varying float vL,vGraze,vBottom;
void main(){vUv=uv;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vL=clamp((instanceMatrix[3].y-uBase)/uH,0.,1.);vBottom=instanceMatrix[3].y<uBase+1e-4?1.:0.;
vec3 v=normalize(cameraPosition-w.xyz);vGraze=pow(1.-abs(v.y),2.);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float uDen,uShade,uSheen,uLean,uFade;uniform vec2 uSize;varying vec2 vUv;varying float vL,vGraze,vBottom;${GFX_HASH}
void main(){vec2 g=vUv*uSize*uDen;float px=max(fwidth(g.x),fwidth(g.y));float fade=1.-smoothstep(.25*uFade,.8*uFade,px);
if(vBottom>.5){gl_FragColor=vec4(vec3((1.-uShade*.35)*.5),1.);return;}
if(fade<=0.)discard;vec2 c=floor(g),f=fract(g);float len=.3+.7*h(c+11.3);if(vL>len)discard;
vec2 j=vec2(h(c+3.1),h(c+7.7))*.6+.2;vec2 dir=normalize(vec2(1.,.35)+(vec2(h(c+5.9),h(c+2.3))-.5)*1.4);vec2 lean=dir*uLean*vL*vL*.9;
float t=vL/len,rad=.36*(1.-t*.7);float d=length(f-j-lean);if(d>rad)discard;
float s=mix(1.+uShade*.1,1.+uSheen*(.3+vGraze),t)*(1.-.25*d/rad);gl_FragColor=vec4(vec3(mix(1.,s,fade)*.5),1.);}`});
  const geo=new THREE.PlaneGeometry(132,88);geo.rotateX(-Math.PI/2);
  const im=new THREE.InstancedMesh(geo,m,n);im.name='FX_Felt';im.frustumCulled=false;im.renderOrder=2;im.userData.noPick=1;im.count=n;return im;}
function gfxFeltApply(){const P=GFX.P,L=GFX.L.felt,n=Math.round(clamp(+P.feltLayers||8,2,32));
  if(GFX.felt&&GFX.felt.userData.n!==n){scene.remove(GFX.felt);GFX.felt.geometry.dispose();GFX.felt.material.dispose();GFX.felt=null;}
  if(!GFX.felt){GFX.felt=gfxFeltMesh(n);GFX.felt.userData.n=n;scene.add(GFX.felt);}
  const F=GFX.felt,U=F.material.uniforms,base=0.04,M=new THREE.Matrix4();
  for(let i=0;i<n;i++){M.makeTranslation(0,base+L.height*i/(n-1),0);F.setMatrixAt(i,M);} // layer 0 = the shade between fibres
  F.instanceMatrix.needsUpdate=true;
  U.uBase.value=base;U.uH.value=L.height;U.uDen.value=L.density;U.uShade.value=L.shade;U.uSheen.value=L.sheen;U.uLean.value=L.lean;U.uFade.value=L.fade;
  F.visible=!!P.felt&&L.height>0;}
// ---------------- cloth detail, texture filtering, line resolution ----------------
// The field textures are 1024 px across the whole pitch (about 8 px per world unit). A tiling felt weave (made here,
// 1024 px per tile) is multiplied over every cloth material in world space, about 110 px per unit at the default
// tile size; mipmaps average it back to neutral far away. Works on every field model without new art.
function gfxClothTex(){
  const N=1024,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d');
  g.fillStyle='rgb(128,128,128)';g.fillRect(0,0,N,N);const img=g.getImageData(0,0,N,N),d=img.data;
  // two channels: R = matted fibres (short strokes, mixed directions), G = finer fuzz
  const R=new Float32Array(N*N),G=new Float32Array(N*N);
  const stroke=(A,x,y,a,len,v,w)=>{const dx=Math.cos(a),dy=Math.sin(a);for(let t=0;t<len;t+=0.7){const px=Math.round(x+dx*t),py=Math.round(y+dy*t);
    for(let o=-w;o<=w;o++){const qx=((px+Math.round(-dy*o))%N+N)%N,qy=((py+Math.round(dx*o))%N+N)%N;A[qy*N+qx]+=v*(1-Math.abs(o)/(w+1))*(1-Math.abs(t/len-0.5));}}};
  for(let i=0;i<26000;i++){const a=Math.random()<0.6?0.35+(Math.random()-0.5)*0.9:Math.random()*Math.PI*2;stroke(R,Math.random()*N,Math.random()*N,a,6+Math.random()*16,(Math.random()<0.5?-1:1)*(0.35+Math.random()*0.5),Math.random()<0.3?1:0);}
  for(let i=0;i<60000;i++){stroke(G,Math.random()*N,Math.random()*N,Math.random()*Math.PI*2,2+Math.random()*5,(Math.random()<0.5?-1:1)*(0.4+Math.random()*0.6),0);}
  const norm=A=>{let m=0;for(let i=0;i<A.length;i++)m+=A[i];m/=A.length;let v=0;for(let i=0;i<A.length;i++){A[i]-=m;v+=A[i]*A[i];}v=Math.sqrt(v/A.length)||1;for(let i=0;i<A.length;i++)A[i]=Math.max(-1,Math.min(1,A[i]/v/2.5));};
  norm(R);norm(G);for(let i=0;i<N*N;i++){d[i*4]=128+R[i]*127;d[i*4+1]=128+G[i]*127;d[i*4+2]=128;d[i*4+3]=255;}
  g.putImageData(img,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;}
const GFX_CLOTH_U={tClothDetail:{value:null},uClothScale:{value:9},uClothAmt:{value:0.35},uClothFine:{value:0.45},uClothRough:{value:0.12}};
function gfxIsCloth(o,m){if(o===cloth)return true;if(m&&/^Field_/i.test(m.name||'')&&!/surround/i.test(m.name))return true;for(let n=o;n;n=n.parent)if(/_Cloth$/i.test(n.name||''))return true;return false;}
// Cloth detail follows the mesh UVs (19 Nov 2026, was a world top-down projection): world size of one UV unit, from
// the first triangle with usable UVs, so the weave keeps its real size whatever the UV layout. No UVs: the old projection.
function gfxClothTile(o){const g=o.geometry,P=g&&g.attributes.position,U=g&&g.attributes.uv;if(!P||!U)return null;o.updateMatrixWorld(true);
  const ix=g.index,n=ix?ix.count:P.count,v=[0,1,2].map(()=>new THREE.Vector3()),t=[0,1,2].map(()=>new THREE.Vector2());
  for(let f=0;f+2<n&&f<3000;f+=3){for(let i=0;i<3;i++){const k=ix?ix.getX(f+i):f+i;v[i].fromBufferAttribute(P,k).applyMatrix4(o.matrixWorld);t[i].fromBufferAttribute(U,k);}
    const e1=v[1].clone().sub(v[0]),e2=v[2].clone().sub(v[0]),a=t[1].clone().sub(t[0]),b=t[2].clone().sub(t[0]),det=a.x*b.y-a.y*b.x;if(Math.abs(det)<1e-9)continue;
    const T=e1.clone().multiplyScalar(b.y).addScaledVector(e2,-a.y).divideScalar(det),B=e2.clone().multiplyScalar(a.x).addScaledVector(e1,-b.x).divideScalar(det);
    if(T.length()>1e-6&&B.length()>1e-6)return new THREE.Vector2(T.length(),B.length());}return null;}
function gfxClothPatch(m,o){if(m.userData.gfxCloth)return;m.userData.gfxCloth=1;
  const tile=o?gfxClothTile(o):null;m.userData.clothTile={value:tile||new THREE.Vector2(1,1)};m.userData.clothUV={value:tile?1:0};
  const prev=m.onBeforeCompile,pk=m.customProgramCacheKey;
  m.onBeforeCompile=function(sh,r){if(prev)prev.call(this,sh,r);Object.assign(sh.uniforms,GFX_CLOTH_U);sh.uniforms.uClothTile=m.userData.clothTile;sh.uniforms.uClothUV=m.userData.clothUV;
    sh.vertexShader='varying vec2 vClothW;uniform vec2 uClothTile;uniform float uClothUV;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvClothW=uClothUV>.5?uv*uClothTile:(modelMatrix*vec4(transformed,1.)).xz;');
    sh.fragmentShader='uniform sampler2D tClothDetail;uniform float uClothScale,uClothAmt,uClothFine,uClothRough;varying vec2 vClothW;\n'+sh.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\nvec2 cuv=vClothW/uClothScale;vec2 cd=vec2(texture2D(tClothDetail,cuv).r,texture2D(tClothDetail,cuv*2.73+vec2(.37,.61)).g)-.5;float cdet=mix(cd.x,cd.y,uClothFine);diffuseColor.rgb*=1.+cdet*2.*uClothAmt;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor-cdet*uClothRough*2.,0.,1.);');};
  m.customProgramCacheKey=function(){return (pk?pk.call(this):'')+'|gfxcloth2';};m.needsUpdate=true;}
// every second (cheap): new materials from a field / table change get the detail and the filtering
function gfxTexScan(){const P=GFX.P;if(!P)return;const an=Math.min(+P.aniso||1,renderer.capabilities.getMaxAnisotropy());
  scene.traverse(o=>{if(!o.isMesh||!o.material)return;[].concat(o.material).forEach(m=>{
    if(m.map&&m.map.anisotropy!==an&&!m.map.isCanvasTexture){m.map.anisotropy=an;m.map.needsUpdate=true;}
    if(gfxIsCloth(o,m))gfxClothPatch(m,o);});});}
function gfxClothApply(){const P=GFX.P,L=GFX.L.cloth;if(!GFX_CLOTH_U.tClothDetail.value)GFX_CLOTH_U.tClothDetail.value=gfxClothTex();
  GFX_CLOTH_U.uClothAmt.value=P.clothDetail?L.amount:0;GFX_CLOTH_U.uClothScale.value=L.scale;GFX_CLOTH_U.uClothFine.value=L.fine;GFX_CLOTH_U.uClothRough.value=P.clothDetail?L.rough:0;
  const w=+P.linesRes||2048;if((window.PITCH_W||2048)!==w&&typeof redrawLines==='function'){window.PITCH_W=w;redrawLines();}
  GFX.texT=0;}
// ---------------- felt dust puffs ----------------
const PUFF_N=320;
function gfxPuffMesh(){
  const g=new THREE.BufferGeometry(),pos=new Float32Array(PUFF_N*3),dat=new Float32Array(PUFF_N*4);
  const vel=new Float32Array(PUFF_N*3);
  g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('pdat',new THREE.BufferAttribute(dat,4).setUsage(THREE.DynamicDrawUsage));g.setAttribute('pvel',new THREE.BufferAttribute(vel,3).setUsage(THREE.DynamicDrawUsage));
  // Fibres: each particle is a short green streak drawn along its screen-space motion (like turf kicked up). Dust: soft clouds.
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uPR:{value:1},uSize:{value:1},uOp:{value:0.45},uCol:{value:new THREE.Color(0.2,0.42,0.16)},uFib:{value:1}},
    vertexShader:`attribute vec4 pdat;attribute vec3 pvel;uniform float uPR,uSize,uFib;varying float vA,vS;varying vec2 vDir;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;float a=pdat.x;
vec4 q=projectionMatrix*(mv+viewMatrix*vec4(pvel*.05,0.));vec2 sd=q.xy/q.w-gl_Position.xy/gl_Position.w;sd.y=-sd.y;vDir=length(sd)>1e-6?normalize(sd):vec2(1.,0.);
vA=pdat.w*(a<.08?a/.08:1.)*pow(max(1.-a,0.),uFib>.5?.8:1.6);vS=pdat.z;
gl_PointSize=pdat.w>0.?uSize*uPR*pdat.y*(uFib>.5?1.:1.+a*1.6)*(300./-mv.z):0.;}`,
    fragmentShader:`uniform float uOp,uFib;uniform vec3 uCol;varying float vA,vS;varying vec2 vDir;${GFX_HASH}
void main(){vec2 p=gl_PointCoord-.5;float a;vec3 col=uCol;
if(uFib>.5){float t=clamp(dot(p,vDir),-.45,.45);float d=length(p-vDir*t);a=smoothstep(.12,.04,d)*(.55+.45*(t/.9+.5))*vA*uOp*1.8;col*=(.7+.5*h(vec2(vS*17.,3.)))*(.8+.5*(t/.9+.5));}
else{float d=length(p);float n=h(floor(gl_PointCoord*6.)+vS*31.)*.35;a=smoothstep(.5,.05,d+n*.3)*vA*uOp;}
if(a<.003)discard;gl_FragColor=vec4(col,min(a,1.));}`});
  const pts=new THREE.Points(g,m);pts.name='FX_Puffs';pts.frustumCulled=false;pts.renderOrder=6;pts.userData.noPick=1;
  return {pts,pos,dat,vel,age:new Float32Array(PUFF_N),life:new Float32Array(PUFF_N),next:0,prev:[],acc:new Float32Array(21)};}
function gfxPuffEmit(x,z,vx,vz,size,n){const P=GFX.puff,L=GFX.L.puff;
  for(let k=0;k<n;k++){const i=P.next;P.next=(P.next+1)%PUFF_N;
    P.pos[i*3]=x+(Math.random()-.5)*0.8;P.pos[i*3+1]=0.25+Math.random()*0.3;P.pos[i*3+2]=z+(Math.random()-.5)*0.8;
    const fib=L.style!=='Dust',a=Math.random()*6.2832,sp=fib?5+Math.random()*9:1+Math.random()*2.5;P.vel[i*3]=vx*(fib?2.5:1)+Math.cos(a)*sp;P.vel[i*3+1]=fib?2+Math.random()*4:1.2+Math.random()*1.8;P.vel[i*3+2]=vz*(fib?2.5:1)+Math.sin(a)*sp;
    P.age[i]=0;P.life[i]=L.life*(0.7+Math.random()*0.6);P.dat[i*4]=0;P.dat[i*4+1]=size*(0.7+Math.random()*0.6);P.dat[i*4+2]=Math.random();P.dat[i*4+3]=1;}}
// every frame: watch the figures and the ball; skating leaves a trail, a hard stop or start kicks up a burst
function gfxPuffTick(dt){
  const on=!!(GFX.P&&GFX.P.puffs)&&!SET.calm&&GFX.L.puff.amount>0;
  if(!GFX.puff){if(!on)return;GFX.puff=gfxPuffMesh();scene.add(GFX.puff.pts);}
  const P=GFX.puff,L=GFX.L.puff;P.pts.visible=on;if(!on)return;
  dt=Math.min(dt||0.016,0.05);const A=L.amount;
  if(dt>0)for(let i=0;i<=20;i++){const b=i<20?bodies[i]:ball;if(!b||b.off){P.prev[i]=null;continue;}
    const q=P.prev[i];P.prev[i]={x:b.x,z:b.z,s:q?q.s:0};if(!q)continue;
    const dx=b.x-q.x,dz=b.z-q.z,d=Math.hypot(dx,dz),s=d/dt,ps=q.s;P.prev[i].s=s;if(d>8){P.prev[i].s=0;continue;} // a jump (reset, replay): no puff
    const isB=i===20,mul=isB?L.ball:1,r=isB?RB:RF;if(mul<=0)continue;
    const ux=d>1e-5?dx/d:0,uz=d>1e-5?dz/d:0;
    const grounded=!isB||(b.hy||RB)<RB+0.4;
    if(s>6&&grounded){P.acc[i]+=Math.min(40,(s-6)*0.35)*A*mul*dt;
      while(P.acc[i]>=1){P.acc[i]-=1;gfxPuffEmit(b.x-ux*r*0.9,b.z-uz*r*0.9,-ux*s*0.04,-uz*s*0.04,isB?0.7:1,1);}}
    if(ps>14&&s<1.5)gfxPuffEmit(b.x,b.z,0,0,isB?0.8:1.3,Math.round(9*A*mul));
    else if(ps<1&&s>25)gfxPuffEmit(b.x-ux*r,b.z-uz*r,-ux*3,-uz*3,isB?0.8:1.2,Math.round(6*A*mul));}
  let alive=0;for(let i=0;i<PUFF_N;i++){if(P.dat[i*4+3]<=0)continue;P.age[i]+=dt;const a=P.age[i]/P.life[i];
    if(a>=1){P.dat[i*4+3]=0;continue;}alive++;const fib=L.style!=='Dust',k=Math.exp(-dt*(fib?2.2:3));P.vel[i*3]*=k;P.vel[i*3+2]*=k;P.vel[i*3+1]=fib?P.vel[i*3+1]-dt*28:P.vel[i*3+1]*Math.exp(-dt*2)-dt*0.4;
    if(fib&&P.pos[i*3+1]<=0.16&&P.vel[i*3+1]<0){P.vel[i*3+1]=0;P.vel[i*3]*=0.6;P.vel[i*3+2]*=0.6;}
    P.pos[i*3]+=P.vel[i*3]*dt;P.pos[i*3+1]=Math.max(0.15,P.pos[i*3+1]+P.vel[i*3+1]*dt);P.pos[i*3+2]+=P.vel[i*3+2]*dt;P.dat[i*4]=a;}
  P.pts.geometry.attributes.position.needsUpdate=true;P.pts.geometry.attributes.pdat.needsUpdate=true;P.pts.geometry.attributes.pvel.needsUpdate=true;
  const U=P.pts.material.uniforms;U.uPR.value=renderer.getPixelRatio();U.uSize.value=L.size;U.uOp.value=L.opacity;
  U.uFib.value=L.style!=='Dust'?1:0;U.uCol.value.setRGB(0.86+(0.13-0.86)*L.tint,0.87+(0.45-0.87)*L.tint,0.8+(0.08-0.8)*L.tint);}
// ---------------- PCSS soft shadows ----------------
// three's shadow chunk gets a percentage-closer soft shadow: a blocker search, then a filter as wide as the penumbra
// (wider the further the receiver is below the blocker). The numbers are written into the chunk, so a change recompiles;
// every material's program key carries GFX.pcssKey, so three never reuses a program built with another chunk.
const GFX_SHADOW_CHUNK=THREE.ShaderChunk.shadowmap_pars_fragment;
function gfxKeyWrap(m){if(m.userData.gfxKey)return;m.userData.gfxKey=1;const pk=m.customProgramCacheKey;
  m.customProgramCacheKey=function(){return (pk?pk.call(this):'')+(GFX.pcssKey?'|'+GFX.pcssKey:'');};}
function gfxAllMaterials(fn){scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{gfxKeyWrap(m);fn&&fn(m,o);});});}
function gfxPcssSync(){const P=GFX.P,L=GFX.L.pcss,on=!!(P&&P.shadows&&P.pcss);
  const c=sun.shadow.camera,fw=Math.max(1,c.right-c.left),dr=Math.max(1,c.far-c.near),res=+P.shadowRes||2048,n=Math.round(clamp(+L.samples||16,4,64)),k=Math.max(0.001,L.size)*0.04;
  const key=on?['pcss',n,k.toFixed(4),fw,dr,res].join('_'):'';
  if(key===GFX.pcssKey)return;GFX.pcssKey=key;
  if(!on)THREE.ShaderChunk.shadowmap_pars_fragment=GFX_SHADOW_CHUNK;
  else{const f=v=>Number(v).toFixed(6),search=Math.min(0.06,k*30/fw),minUV=1.5/res;
    const code=`
#define GFX_PCSS_N ${n}
vec2 gfxPcssO(int i,float ca,float sa){float fi=float(i)+.5,a=fi*2.39996,r=sqrt(fi/float(GFX_PCSS_N));vec2 o=vec2(cos(a),sin(a))*r;return vec2(o.x*ca-o.y*sa,o.x*sa+o.y*ca);}
float gfxPcss(sampler2D sm,vec4 sc){float zr=sc.z,a0=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.2831,ca=cos(a0),sa=sin(a0),zb=0.,nb=0.;
  for(int i=0;i<GFX_PCSS_N;i++){float z=unpackRGBAToDepth(texture2D(sm,sc.xy+gfxPcssO(i,ca,sa)*${f(search)}));if(z<zr){zb+=z;nb+=1.;}}
  if(nb<.5)return 1.;zb/=nb;float pen=clamp((zr-zb)*${f(dr*k/fw)},${f(minUV)},${f(search)}),s=0.;
  for(int i=0;i<GFX_PCSS_N;i++)s+=step(zr,unpackRGBAToDepth(texture2D(sm,sc.xy+gfxPcssO(i,ca,sa)*pen)));
  return s/float(GFX_PCSS_N);}
`;
    THREE.ShaderChunk.shadowmap_pars_fragment=GFX_SHADOW_CHUNK.replace('float getShadow(',code+'float getShadow(').replace('if ( frustumTest ) {','if ( frustumTest ) {\n\t\t\treturn gfxPcss( shadowMap, shadowCoord );');}
  gfxAllMaterials(m=>{m.needsUpdate=true;});}
// ---------------- light probes (baked, or live like DDGI) ----------------
// A grid of probes over the table. A probe renders a small cube map of the room (moving objects hidden) and the GPU turns
// it into 9 spherical-harmonic colours, one row of a 9 x N float texture (no read back). Lit materials blend the 8 probes
// around a point, weighted toward the probes the surface faces (as DDGI does), for soft directional room light.
// Baked: data/probes.json (Distal > Graphics > Bake probes), or baked here a few probes a frame when there is no file for
// this grid. Live (DDGI): the grid keeps refreshing (probes per second, hysteresis), so a light change shows.
const GFX_PR_U={tProbes:{value:null},uPrMin:{value:new THREE.Vector3()},uPrMax:{value:new THREE.Vector3(1,1,1)},uPrN:{value:new THREE.Vector3(1,1,1)},uPrCount:{value:1},uPrStr:{value:0},uPrKeep:{value:1}};
const GFX_PR_GLSL=`uniform sampler2D tProbes;uniform vec3 uPrMin,uPrMax,uPrN;uniform float uPrCount,uPrStr,uPrKeep;
vec3 gfxShC(float i,float idx){return texture2D(tProbes,vec2((i+.5)/9.,(idx+.5)/uPrCount)).rgb;}
vec3 gfxShE(float idx,vec3 n){return 3.14159265*.282095*gfxShC(0.,idx)+2.0943951*.488603*(gfxShC(1.,idx)*n.y+gfxShC(2.,idx)*n.z+gfxShC(3.,idx)*n.x)
  +.78539816*(1.092548*(gfxShC(4.,idx)*n.x*n.y+gfxShC(5.,idx)*n.y*n.z+gfxShC(7.,idx)*n.x*n.z)+.315392*gfxShC(6.,idx)*(3.*n.z*n.z-1.)+.546274*gfxShC(8.,idx)*(n.x*n.x-n.y*n.y));}
vec3 gfxProbeE(vec3 p,vec3 n){vec3 N1=max(uPrN-1.,vec3(1.)),g=clamp((p-uPrMin)/max(uPrMax-uPrMin,vec3(1e-3))*N1,vec3(0.),uPrN-1.),g0=floor(g),f=g-g0,s=vec3(0.);float ws=0.;
  for(int i=0;i<8;i++){float fi=float(i);vec3 o=vec3(mod(fi,2.),mod(floor(fi/2.),2.),floor(fi/4.)),c=min(g0+o,uPrN-1.),tw=mix(1.-f,f,o);
    vec3 pp=uPrMin+c/N1*(uPrMax-uPrMin),dr=normalize(pp-p+vec3(1e-4));float bf=(dot(dr,n)+1.)*.5,w=tw.x*tw.y*tw.z*(bf*bf+.2);
    s+=max(gfxShE(c.x+c.y*uPrN.x+c.z*uPrN.x*uPrN.y,n),0.)*w;ws+=w;}
  return ws>0.?s/ws:vec3(0.);}
`;
// lit materials (standard, physical, phong): irradiance = scene ambient x keep + probes x intensity
function gfxProbePatch(m){if(m.userData.gfxProbe)return;m.userData.gfxProbe=1;m.userData.prOn={value:1};const prev=m.onBeforeCompile,pk=m.customProgramCacheKey;
  m.onBeforeCompile=function(sh,r){if(prev)prev.call(this,sh,r);if(sh.fragmentShader.indexOf('#include <lights_fragment_begin>')<0)return;
    Object.assign(sh.uniforms,GFX_PR_U);sh.uniforms.uPrOn=m.userData.prOn;
    sh.vertexShader='varying vec3 vGfxW;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n{vec4 gw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\ngw=instanceMatrix*gw;\n#endif\nvGfxW=(modelMatrix*gw).xyz;}');
    sh.fragmentShader='varying vec3 vGfxW;uniform float uPrOn;\n'+GFX_PR_GLSL+sh.fragmentShader.replace('#include <lights_fragment_begin>','#include <lights_fragment_begin>\n#if defined( RE_IndirectDiffuse )\nif(uPrStr*uPrOn>0.){irradiance=irradiance*uPrKeep+gfxProbeE(vGfxW,normalize((vec4(normal,0.)*viewMatrix).xyz))*uPrStr;}\n#endif');};
  m.customProgramCacheKey=function(){return (pk?pk.call(this):'')+'|gfxprobe';};m.needsUpdate=true;}
function gfxMoving(){const L=[];try{figGroups.forEach(g=>L.push(g));kFig.forEach(g=>L.push(g));L.push(ballMesh);}catch(e){}return L;}
function gfxProbeScope(){const P=GFX.P;if(!P||P.probes==='Off'||!GFX.pr)return;const all=GFX.L.probes.scope==='Everything',mv=new Set();
  gfxMoving().forEach(g=>g.traverse(o=>{if(o.isMesh&&o.material)[].concat(o.material).forEach(m=>mv.add(m));}));
  scene.traverse(o=>{if(!o.isMesh||!o.material||o.userData.noPick)return;[].concat(o.material).forEach(m=>{const inS=mv.has(m)||all&&!m.isShaderMaterial;
    if(inS&&!m.userData.gfxProbe&&(m.isMeshStandardMaterial||m.isMeshPhongMaterial||m.isMeshToonMaterial))gfxProbePatch(m);if(m.userData.prOn)m.userData.prOn.value=inS?1:0;});});}
function gfxPrGrid(){const L=GFX.L.probes,nx=Math.round(clamp(+L.nx||12,2,32)),ny=Math.round(clamp(+L.ny||3,1,8)),nz=Math.round(clamp(+L.nz||8,2,32));
  const y0=ny>1?1.2:3,min=new THREE.Vector3(-(WALLX-1.5),y0,-(WALLZ-1.5)),max=new THREE.Vector3(WALLX-1.5,ny>1?Math.max(y0+1,+L.top||12):y0,WALLZ-1.5);
  const r2=v=>v.toArray().map(x=>Math.round(x*100)/100);
  return {nx,ny,nz,N:nx*ny*nz,min,max,sig:JSON.stringify([nx,ny,nz,r2(min),r2(max)])};}
function gfxPrPos(i,G,v){const x=i%G.nx,y=Math.floor(i/G.nx)%G.ny,z=Math.floor(i/(G.nx*G.ny));
  return v.set(G.min.x+(G.max.x-G.min.x)*x/Math.max(1,G.nx-1),G.min.y+(G.max.y-G.min.y)*y/Math.max(1,G.ny-1),G.min.z+(G.max.z-G.min.z)*z/Math.max(1,G.nz-1));}
function gfxPrCaps(){const R=renderer;if(!R.capabilities.isWebGL2)return null;
  return R.extensions.has('EXT_color_buffer_float')?THREE.FloatType:gfxHalfFloat()?THREE.HalfFloatType:null;}
const GFX_PRPROJ={defines:{FN:16},uniforms:{tCube:{value:null},tOld:{value:null},row:{value:0},count:{value:1},hyst:{value:0}},vertexShader:GFX_VS,
  fragmentShader:`uniform samplerCube tCube;uniform sampler2D tOld;uniform float row,count,hyst;varying vec2 vUv;
void main(){float i=floor(gl_FragCoord.x);vec3 acc=vec3(0.);float ws=0.;
  for(int f=0;f<6;f++)for(int u=0;u<FN;u++)for(int v=0;v<FN;v++){vec2 ab=(vec2(float(u),float(v))+.5)/float(FN)*2.-1.;vec3 d;
    if(f==0)d=vec3(1.,ab.y,ab.x);else if(f==1)d=vec3(-1.,ab.y,ab.x);else if(f==2)d=vec3(ab.x,1.,ab.y);else if(f==3)d=vec3(ab.x,-1.,ab.y);else if(f==4)d=vec3(ab.x,ab.y,1.);else d=vec3(ab.x,ab.y,-1.);
    float t=1.+dot(ab,ab),dw=1./(t*sqrt(t));vec3 n=normalize(d);float y;
    if(i<.5)y=.282095;else if(i<1.5)y=.488603*n.y;else if(i<2.5)y=.488603*n.z;else if(i<3.5)y=.488603*n.x;else if(i<4.5)y=1.092548*n.x*n.y;
    else if(i<5.5)y=1.092548*n.y*n.z;else if(i<6.5)y=.315392*(3.*n.z*n.z-1.);else if(i<7.5)y=1.092548*n.x*n.z;else y=.546274*(n.x*n.x-n.y*n.y);
    acc+=textureCube(tCube,n).rgb*y*dw;ws+=dw;}
  acc*=12.566371/ws;vec3 old=texture2D(tOld,vec2((i+.5)/9.,(row+.5)/count)).rgb;gl_FragColor=vec4(mix(acc,old,hyst),1.);}`};
function gfxPrFree(){const S=GFX.pr;if(!S)return;try{S.at.forEach(t=>t.dispose());S.cube.dispose();S.projM.dispose();S.copyM.dispose();if(S.dbg){scene.remove(S.dbg);S.dbg.geometry.dispose();S.dbg.material.dispose();}}catch(e){}GFX.pr=null;GFX_PR_U.uPrStr.value=0;}
function gfxPrEnsure(){const type=gfxPrCaps();if(!type)return null;const G=gfxPrGrid(),res=+GFX.L.probes.res||32;let S=GFX.pr;
  if(S&&S.sig===G.sig&&S.res===res&&S.fileV===GFX.prFileV)return S;
  const keepDbg=S&&S.dbg&&S.dbg.visible;gfxPrFree();
  const mk=()=>new THREE.WebGLRenderTarget(9,G.N,{type,format:THREE.RGBAFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false,stencilBuffer:false});
  const cube=new THREE.WebGLCubeRenderTarget(res,{type:gfxHalfFloat()?THREE.HalfFloatType:THREE.UnsignedByteType,format:THREE.RGBAFormat,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  const projM=new THREE.ShaderMaterial(GFX_PRPROJ);projM.uniforms=THREE.UniformsUtils.clone(GFX_PRPROJ.uniforms);
  const copyM=new THREE.ShaderMaterial(THREE.CopyShader);copyM.uniforms=THREE.UniformsUtils.clone(THREE.CopyShader.uniforms);
  S=GFX.pr={...G,res,type,at:[mk(),mk()],cur:0,cube,cam:new THREE.CubeCamera(0.3,900,cube),projM,copyM,projQ:new THREE.FullScreenQuad(projM),copyQ:new THREE.FullScreenQuad(copyM),
    next:0,done:0,ready:false,acc:0,fromFile:false,fileV:GFX.prFileV,dbg:null,v:new THREE.Vector3()};
  const r=renderer,prevRT=r.getRenderTarget();
  r.setRenderTarget(S.at[0]);r.setClearColor(0x000000,0);r.clear();r.setRenderTarget(S.at[1]);r.clear();
  const F=GFX.prFile;
  if(F&&F.grid&&F.grid.sig===G.sig&&Array.isArray(F.sh)&&F.sh.length>=G.N*27){const a=new Float32Array(9*G.N*4);
    for(let p=0;p<G.N;p++)for(let i=0;i<9;i++){const o=(p*9+i)*4,s=(p*9+i)*3;a[o]=+F.sh[s]||0;a[o+1]=+F.sh[s+1]||0;a[o+2]=+F.sh[s+2]||0;a[o+3]=1;}
    const dt=new THREE.DataTexture(a,9,G.N,THREE.RGBAFormat,THREE.FloatType);dt.minFilter=dt.magFilter=THREE.NearestFilter;dt.needsUpdate=true;
    copyM.uniforms.tDiffuse.value=dt;S.at.forEach(t=>{r.setRenderTarget(t);S.copyQ.render(r);});dt.dispose();S.ready=true;S.fromFile=true;S.done=G.N;}
  r.setRenderTarget(prevRT);
  GFX_PR_U.tProbes.value=S.at[0].texture;GFX_PR_U.uPrMin.value.copy(G.min);GFX_PR_U.uPrMax.value.copy(G.max);GFX_PR_U.uPrN.value.set(G.nx,G.ny,G.nz);GFX_PR_U.uPrCount.value=G.N;
  if(keepDbg||GFX.prDebug)gfxProbeDebug(true);
  return S;}
// render n probes (round robin) into the atlas; hyst = how much of the old value each keeps
function gfxPrUpdate(n,hyst){const S=GFX.pr,r=renderer;if(!S||n<=0)return;
  const prevRT=r.getRenderTarget(),au=r.shadowMap.autoUpdate,hid=gfxHideFx(),mv=gfxMoving().filter(o=>o.visible),dbgV=S.dbg&&S.dbg.visible;
  mv.forEach(o=>o.visible=false);if(S.dbg)S.dbg.visible=false;r.shadowMap.autoUpdate=false;
  try{const A=S.at[S.cur],B=S.at[1-S.cur];S.copyM.uniforms.tDiffuse.value=A.texture;r.setRenderTarget(B);S.copyQ.render(r);
    const U=S.projM.uniforms;U.tOld.value=A.texture;U.count.value=S.N;U.tCube.value=S.cube.texture;
    for(let k=0;k<n;k++){const i=S.next;S.next=(S.next+1)%S.N;
      gfxPrPos(i,S,S.cam.position);S.cam.updateMatrixWorld(true);S.cam.update(r,scene);
      U.row.value=i;U.hyst.value=S.ready?hyst:0;B.viewport.set(0,i,9,1);B.scissor.set(0,i,9,1);B.scissorTest=true;r.setRenderTarget(B);S.projQ.render(r);
      B.viewport.set(0,0,9,S.N);B.scissorTest=false;
      if(!S.ready&&++S.done>=S.N)S.ready=true;}
    S.cur=1-S.cur;GFX_PR_U.tProbes.value=S.at[S.cur].texture;
  }finally{B_restore();}
  function B_restore(){r.setRenderTarget(prevRT);r.shadowMap.autoUpdate=au;mv.forEach(o=>o.visible=true);hid();if(S.dbg)S.dbg.visible=dbgV;}}
function gfxPrTick(dt){const P=GFX.P,mode=P&&P.probes;
  if(!mode||mode==='Off'||!P.post||GFX.broken){GFX_PR_U.uPrStr.value=0;if(GFX.pr&&GFX.pr.dbg)GFX.pr.dbg.visible=false;return;}
  const S=gfxPrEnsure();if(!S){GFX_PR_U.uPrStr.value=0;return;}const L=GFX.L.probes;
  let n=0;if(!S.ready)n=Math.max(2,Math.ceil(S.N/90));                 // first bake: about 1.5 s at 60 fps
  else if(mode==='Live (DDGI)'){S.acc+=L.rate*Math.min(dt||0.016,0.1);n=Math.floor(S.acc);S.acc-=n;}
  if(n>0)gfxPrUpdate(Math.min(n,S.N,64),L.hyst);
  GFX_PR_U.uPrStr.value=S.ready?L.intensity:0;GFX_PR_U.uPrKeep.value=L.keep;if(S.dbg)S.dbg.visible=!!GFX.prDebug;}
// Distal: bake every probe now and return data/probes.json (or a reason it can't)
function gfxBake(){if(!gfxPrCaps())return {error:'This browser cannot render float textures (WebGL2 with EXT_color_buffer_float needed).'};
  if(!GFX.P.post||GFX.broken)return {error:'Post effects are off in the preset the viewport shows (Low): preview another preset to bake.'};
  GFX.prFile=null;GFX.prFileV=(GFX.prFileV||0)+1;const S=gfxPrEnsure();if(!S)return {error:'No probe buffers.'};
  S.ready=false;S.done=0;S.next=0;const t0=performance.now();gfxPrUpdate(S.N,0);S.ready=true;
  if(S.type!==THREE.FloatType)return {error:'Baked in the viewport, but this GPU keeps probes in half floats, so they cannot be saved. Bake on a PC.'};
  const px=new Float32Array(9*S.N*4);renderer.readRenderTargetPixels(S.at[S.cur],0,0,9,S.N,px);const sh=[];
  for(let p=0;p<S.N;p++)for(let i=0;i<9;i++){const o=(p*9+i)*4;sh.push(+px[o].toFixed(4),+px[o+1].toFixed(4),+px[o+2].toFixed(4));}
  const out={version:1,baked:new Date().toISOString(),ms:Math.round(performance.now()-t0),grid:{nx:S.nx,ny:S.ny,nz:S.nz,min:S.min.toArray(),max:S.max.toArray(),sig:S.sig},sh};
  GFX.prFile=out;S.fromFile=true;return out;}
function gfxProbeInfo(){const S=GFX.pr,G=gfxPrGrid();return {can:!!gfxPrCaps(),mode:GFX.P?GFX.P.probes:'Off',count:G.N,grid:[G.nx,G.ny,G.nz],ready:!!(S&&S.ready),done:S?S.done:0,fromFile:!!(S&&S.fromFile),
  file:!!(GFX.prFile&&GFX.prFile.grid&&GFX.prFile.grid.sig===G.sig),fileOther:!!(GFX.prFile&&GFX.prFile.grid&&GFX.prFile.grid.sig!==G.sig),debug:!!GFX.prDebug};}
// debug view: a small sphere at every probe, lit by that probe alone
function gfxProbeDebug(on){GFX.prDebug=!!on;const S=GFX.pr;if(!S)return GFX.prDebug;
  if(on&&!S.dbg){const g=new THREE.SphereGeometry(0.9,16,10),idx=new Float32Array(S.N);for(let i=0;i<S.N;i++)idx[i]=i;g.setAttribute('pidx',new THREE.InstancedBufferAttribute(idx,1));
    const m=new THREE.ShaderMaterial({uniforms:GFX_PR_U,vertexShader:`attribute float pidx;varying float vI;varying vec3 vN;void main(){vI=pidx;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader:GFX_PR_GLSL+`varying float vI;varying vec3 vN;void main(){gl_FragColor=vec4(max(gfxShE(vI,normalize(vN)),0.)/3.14159265,1.);}`});
    const im=new THREE.InstancedMesh(g,m,S.N),M=new THREE.Matrix4();for(let i=0;i<S.N;i++){M.makeTranslation(...gfxPrPos(i,S,S.v).toArray());im.setMatrixAt(i,M);}
    im.instanceMatrix.needsUpdate=true;im.name='FX_Probes';im.frustumCulled=false;im.userData.noPick=1;S.dbg=im;scene.add(im);}
  if(S.dbg)S.dbg.visible=!!on;return GFX.prDebug;}
onDataFile('probes',o=>{GFX.prFile=o&&o.grid&&Array.isArray(o.sh)?o:null;GFX.prFileV=(GFX.prFileV||0)+1;});
// ---------------- the post chain ----------------
// dust, felt, puffs and the probe spheres stay out of the normals/depth and reflection draws; returns the function that shows them again
function gfxHideFx(){const L=[GFX.dust,GFX.felt,GFX.puff&&GFX.puff.pts,GFX.pr&&GFX.pr.dbg].filter(o=>o&&o.visible);L.forEach(o=>o.visible=false);return ()=>L.forEach(o=>o.visible=true);}
function gfxHalfFloat(){const r=renderer;return !!(r.capabilities.isWebGL2&&(r.extensions.has('EXT_color_buffer_float')||r.extensions.has('EXT_color_buffer_half_float')));}
function gfxDispose(){const B=GFX.built;if(!B)return;try{B.composer.renderTarget1.dispose();B.composer.renderTarget2.dispose();
  [B.gRT,B.lRT,B.cRT,B.lumRT,B.red8RT,B.red1RT].concat(B.taaRT,B.aeRT).forEach(t=>t&&t.dispose());
  B.composer.passes.forEach(p=>{try{p.dispose&&p.dispose();}catch(e){}});Object.values(B.hb).forEach(m=>m.dispose());[B.csM,B.lcM,B.taaM,B.copyM,B.lumM,B.redM,B.aeM].forEach(m=>m&&m.dispose());}catch(e){}GFX.built=null;}
const GFX_JIT=[[0.5,0.333],[0.25,0.667],[0.75,0.111],[0.125,0.444],[0.625,0.778],[0.375,0.222],[0.875,0.556],[0.0625,0.889]];
function gfxBuild(){
  gfxDispose();const R=renderer,P=GFX.P;
  if(!THREE.EffectComposer)throw new Error('lib/three-post.js is missing');
  const ms=P.aa==='MSAA 4x'&&R.capabilities.isWebGL2,half=gfxHalfFloat();
  const opt={minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:half?THREE.HalfFloatType:THREE.UnsignedByteType};
  const rt=ms?new THREE.WebGLMultisampleRenderTarget(4,4,opt):new THREE.WebGLRenderTarget(4,4,opt);if(ms)rt.samples=4;
  const composer=new THREE.EffectComposer(R,rt);
  // normals + depth, shared by indirect light, contact shadows, TAA and depth of field (one extra draw of the scene)
  const dt=new THREE.DepthTexture();dt.type=THREE.UnsignedIntType;dt.minFilter=dt.magFilter=THREE.NearestFilter;
  const gRT=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,format:THREE.RGBAFormat,depthTexture:dt,depthBuffer:true});
  const nMat=new THREE.MeshNormalMaterial();
  const B={composer,gRT,nMat,ms,half,need:false,lite:false,hb:{},frame:0,th:0,taaValid:0,ae:0,aeReset:1,prevVP:new THREE.Matrix4(),curVP:new THREE.Matrix4()};
  const pass=fn=>{const p=new THREE.Pass();p.render=fn;return p;};
  const sm=(def)=>{const m=new THREE.ShaderMaterial(def);m.uniforms=THREE.UniformsUtils.clone(def.uniforms);return m;};
  const lin={minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:false};
  B.gbuf=pass(function(r){if(!B.need)return;const ov=scene.overrideMaterial,bg=scene.background,hid=gfxHideFx();
    scene.overrideMaterial=nMat;scene.background=null;
    const oc=r.getClearColor(new THREE.Color()),oa=r.getClearAlpha();r.setClearColor(0x7f7fff,1);r.setRenderTarget(gRT);r.clear();r.render(scene,camera);
    r.setClearColor(oc,oa);scene.overrideMaterial=ov;scene.background=bg;hid();});
  B.gbuf.needsSwap=false;
  B.render=new THREE.RenderPass(scene,camera);
  B.ssr=new THREE.SSRPass({renderer:R,scene,camera,width:4,height:4,selects:[],encoding:THREE.LinearEncoding});
  try{B.ssr.beautyRenderTarget.texture.type=opt.type;}catch(e){}
  B.ssr.enabled=false;{const r0=B.ssr.render.bind(B.ssr);B.ssr.render=function(...a){const hid=gfxHideFx();try{r0(...a);}finally{hid();}};}
  // indirect light: GTAO / GI (one horizon pass) and contact shadows into small buffers, then blurred onto the picture
  B.lRT=new THREE.WebGLRenderTarget(4,4,Object.assign({},lin,{type:half?THREE.HalfFloatType:THREE.UnsignedByteType}));
  B.cRT=new THREE.WebGLRenderTarget(4,4,lin);
  B.lQuad=new THREE.FullScreenQuad(null);B.csM=sm(GFX_CONTACT);B.cQuad=new THREE.FullScreenQuad(B.csM);B.lcM=sm(GFX_LCOMP);B.lcQuad=new THREE.FullScreenQuad(B.lcM);
  B.light=pass(function(r,w,rd){const L=GFX.L,cm=camera,on=B.lon;
    if(on.ao||on.gi){const m=B.hbM,U=m.uniforms;U.tDepth.value=dt;U.tNormal.value=gRT.texture;U.tColor.value=rd.texture;U.invProj.value.copy(cm.projectionMatrixInverse);U.proj.value.copy(cm.projectionMatrix);
      U.near.value=cm.near;U.far.value=cm.far;U.radius.value=L.ao.radius;U.giRadius.value=L.gi.radius;U.frame.value=B.taa.enabled?B.frame%64:0;U.fullRes.value.set(B.W,B.H);
      B.lQuad.material=m;r.setRenderTarget(B.lRT);B.lQuad.render(r);}
    if(on.cs){const U=B.csM.uniforms;U.tDepth.value=dt;U.tNormal.value=gRT.texture;U.invProj.value.copy(cm.projectionMatrixInverse);U.proj.value.copy(cm.projectionMatrix);U.near.value=cm.near;U.far.value=cm.far;
      U.L.value.copy(sun.position).sub(sun.target.position).normalize().transformDirection(cm.matrixWorldInverse);U.len.value=L.contact.length;U.thick.value=L.contact.thickness;U.frame.value=B.taa.enabled?B.frame%64:0;
      r.setRenderTarget(B.cRT);B.cQuad.render(r);}
    const V=B.lcM.uniforms;V.tDiffuse.value=rd.texture;V.tL.value=B.lRT.texture;V.tCS.value=B.cRT.texture;V.tDepth.value=dt;V.near.value=cm.near;V.far.value=cm.far;V.res.value.set(B.lRT.width,B.lRT.height);
    V.aoOn.value=on.ao?1:0;V.aoK.value=L.ao.intensity;V.bounce.value=L.ao.bounce;V.csOn.value=on.cs?1:0;V.csK.value=L.contact.intensity;V.giOn.value=on.gi?1:0;V.giK.value=L.gi.intensity;
    r.setRenderTarget(this.renderToScreen?null:w);B.lcQuad.render(r);});
  // TAA: blend with the history, keep the result as the next history, pass it on
  B.taaRT=[0,1].map(()=>new THREE.WebGLRenderTarget(4,4,Object.assign({},lin,{type:opt.type})));
  B.taaM=sm(GFX_TAA);B.taaQ=new THREE.FullScreenQuad(B.taaM);B.copyM=sm(THREE.CopyShader);B.copyQ=new THREE.FullScreenQuad(B.copyM);
  B.taa=pass(function(r,w,rd){const U=B.taaM.uniforms,L=GFX.L.taa;U.tColor.value=rd.texture;U.tHist.value=B.taaRT[B.th].texture;U.tDepth.value=dt;
    U.invProjJ.value.copy(camera.projectionMatrixInverse);U.camWorld.value.copy(camera.matrixWorld);U.curVP.value.copy(B.curVP);U.prevVP.value.copy(B.prevVP);
    U.res.value.set(B.W,B.H);U.blend.value=L.blend;U.clampK.value=L.clamp;U.valid.value=B.taaValid;
    r.setRenderTarget(B.taaRT[1-B.th]);B.taaQ.render(r);B.th=1-B.th;B.taaValid=1;
    B.copyM.uniforms.tDiffuse.value=B.taaRT[B.th].texture;r.setRenderTarget(this.renderToScreen?null:w);B.copyQ.render(r);});
  B.dof=new THREE.ShaderPass(GFX_DOF,'tColor');
  // auto exposure: measure only (the tone map pass uses the result)
  const aeT=half?THREE.HalfFloatType:THREE.UnsignedByteType,small=s=>new THREE.WebGLRenderTarget(s,s,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,format:THREE.RGBAFormat,type:aeT,depthBuffer:false});
  B.lumRT=new THREE.WebGLRenderTarget(64,64,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:aeT,depthBuffer:false});B.red8RT=small(8);B.red1RT=small(1);B.aeRT=[small(1),small(1)];
  B.lumM=sm(GFX_LUM);B.redM=sm(GFX_LUMRED);B.aeM=sm(GFX_AE);B.aeQ=new THREE.FullScreenQuad(B.lumM);
  B.aeP=pass(function(r,w,rd,delta){const A=GFX.L.autoexp,q=B.aeQ;
    q.material=B.lumM;B.lumM.uniforms.tDiffuse.value=rd.texture;B.lumM.uniforms.centre.value=A.centre;r.setRenderTarget(B.lumRT);q.render(r);
    q.material=B.redM;B.redM.uniforms.tIn.value=B.lumRT.texture;B.redM.uniforms.inRes.value.set(64,64);r.setRenderTarget(B.red8RT);q.render(r);
    B.redM.uniforms.tIn.value=B.red8RT.texture;B.redM.uniforms.inRes.value.set(8,8);r.setRenderTarget(B.red1RT);q.render(r);
    const d=Math.min(+delta||0.016,0.25),U=B.aeM.uniforms;q.material=B.aeM;U.tCur.value=B.red1RT.texture;U.tPrev.value=B.aeRT[B.ae].texture;U.kUp.value=1-Math.exp(-d*A.up);U.kDown.value=1-Math.exp(-d*A.down);U.reset.value=B.aeReset;
    r.setRenderTarget(B.aeRT[1-B.ae]);q.render(r);B.ae=1-B.ae;B.aeReset=0;B.out.uniforms.tAE.value=B.aeRT[B.ae].texture;});
  B.aeP.needsSwap=false;
  B.bloom=new THREE.UnrealBloomPass(new THREE.Vector2(4,4),0.25,0.4,1);
  B.out=new THREE.ShaderPass(GFX_OUT);
  B.lens=new THREE.ShaderPass(GFX_LENS);
  B.film=new THREE.ShaderPass(GFX_FILM);
  B.fxaa=new THREE.ShaderPass(THREE.FXAAShader);
  B.smaa=new THREE.SMAAPass(4,4);
  B.rcas=new THREE.ShaderPass(GFX_RCAS);
  [B.gbuf,B.render,B.ssr,B.light,B.taa,B.dof,B.aeP,B.bloom,B.out,B.lens,B.fxaa,B.smaa,B.rcas,B.film].forEach(p=>composer.addPass(p));
  GFX.built=B;gfxSize();return B;}
// the quality step of the indirect light pass: GI quality when GI is on, else AO quality
function gfxLq(){const P=GFX.P;return Math.round(clamp(P.ssgi?+P.ssgiQ||1:+P.gtaoQ||1,1,3));}
function gfxSize(){const B=GFX.built;if(!B)return;const R=renderer,v=R.getDrawingBufferSize(new THREE.Vector2()),W=Math.max(1,v.x),H=Math.max(1,v.y),P=GFX.P;
  B.composer.setPixelRatio(1);B.composer.setSize(W,H);B.gRT.setSize(W,H);
  const a=gfxLq()>=3?1:0.5;B.lRT.setSize(Math.max(1,Math.round(W*a)),Math.max(1,Math.round(H*a)));B.cRT.setSize(B.lRT.width,B.lRT.height);
  B.taaRT.forEach(t=>t.setSize(W,H));B.taaValid=0;
  if(P.bloomQ<2)B.bloom.setSize(Math.round(W/2),Math.round(H/2));
  const q=[0,0.5,0.75,1][P.ssrQ]||0.5;B.ssr.setSize(Math.round(W*q),Math.round(H*q));
  B.fxaa.uniforms.resolution.value.set(1/W,1/H);B.lens.uniforms.resolution.value.set(W,H);B.rcas.uniforms.res.value.set(W,H);
  B.dof.uniforms.aspect.value=W/H;B.W=W;B.H=H;}
// which surfaces reflect: glossy enough (roughness at most look.ssr.maxRough)
function gfxSsrSelects(){const B=GFX.built;if(!B)return;const lim=GFX.L.ssr.maxRough,sel=[];
  scene.traverse(o=>{if(!o.isMesh||!o.visible)return;const m=Array.isArray(o.material)?o.material[0]:o.material;if(m&&m.roughness!=null&&m.roughness<=lim&&!m.transparent)sel.push(o);});
  B.ssr.selects=sel;B.ssr.selective=true;B.ssrT=performance.now();}
// how strong the cinematic depth of field is now: title screen, kick-off fly-in, a goal
function gfxCineK(now){let k=0;
  if(typeof TITLE!=='undefined'){if(TITLE.on)k=1;else if(TITLE.leaving){const d=TITLE.dur||1300;k=Math.max(0,1-(now-TITLE.leaving)/d);}}
  if(GFX.cine){const t=(now-GFX.cine)/1000;if(t<2.6)k=Math.max(k,t<0.25?t/0.25:t>2?1-(t-2)/0.6:1);else GFX.cine=0;}
  return k;}
function gfxCine(focus){GFX.cine=performance.now();GFX.cineFocus=focus||null;}
const GFX_V=new THREE.Vector3();
// view depth (distance along the camera's look) of a point on the table
function gfxDepth(x,y,z){GFX_V.set(x,y,z).applyMatrix4(camera.matrixWorldInverse);return -GFX_V.z;}
// the focus and the sharp zone right now: [focus, half depth of the zone], before smoothing
function gfxFocusRaw(){const L=GFX.L.dof,t=L.target;
  if(typeof TITLE!=='undefined'&&(TITLE.on||TITLE.leaving))return [gfxDepth(0,0,0),L.range];
  if(t==='Fixed distance')return [L.focus,L.range];
  if(t==='Camera target'&&typeof cam!=='undefined'&&cam.look)return [gfxDepth(cam.look.x,0,cam.look.z),L.range];
  const fig=typeof sel!=='undefined'&&sel>=0?sel:typeof aimShow!=='undefined'&&aimShow&&aimShow.fig>=0?aimShow.fig:-1;
  const bz=gfxDepth(ball.x,ball.hy||1,ball.z),useFig=fig>=0&&bodies[fig]&&!(GFX.cine&&GFX.cineFocus==='ball');
  if(t==='Ball'||!useFig)return [bz,L.range];
  const fz=gfxDepth(bodies[fig].x,1.5,bodies[fig].z);
  if(t==='Selected player')return [fz,L.range];
  return [(bz+fz)/2,Math.abs(bz-fz)/2+L.range];}
function gfxFocus(dt){const f=gfxFocusRaw(),k=GFX.focusS?1-Math.exp(-(dt||0.016)*GFX.L.dof.speed):1;
  GFX.focusS=GFX.focusS||f.slice();GFX.focusS[0]+=(f[0]-GFX.focusS[0])*k;GFX.focusS[1]+=(f[1]-GFX.focusS[1])*k;return GFX.focusS;}
// set every pass from the effective preset and the look (cheap: call on every change)
function gfxPasses(){const B=GFX.built;if(!B)return;const P=GFX.P,L=GFX.L,lite=B.lite;
  const ssr=P.ssr&&!lite;
  B.render.enabled=!ssr;B.ssr.enabled=ssr;
  if(ssr){B.ssr.opacity=L.ssr.intensity;B.ssr.maxDistance=L.ssr.distance;B.ssr.thickness=0.6;B.ssr.blur=P.ssrQ<3;B.ssr.fresnel=true;B.ssr.distanceAttenuation=true;if(!B.ssrT||performance.now()-B.ssrT>2000)gfxSsrSelects();}
  B.lon={ao:P.gtao&&!lite&&L.ao.intensity>0,gi:P.ssgi&&!lite&&L.gi.intensity>0,cs:P.contact&&P.shadows&&!lite&&L.contact.intensity>0};
  B.light.enabled=B.lon.ao||B.lon.gi||B.lon.cs;
  if(B.lon.ao||B.lon.gi){const q=gfxLq(),key=q+(B.lon.gi?'g':'a');if(!B.hb[key])B.hb[key]=gfxHbilMat([2,3,4][q-1],[4,6,8][q-1],B.lon.gi);B.hbM=B.hb[key];}
  if(B.lq!==gfxLq()){B.lq=gfxLq();gfxSize();}
  const taa=P.aa==='TAA'&&!lite;if(taa&&!B.taa.enabled)B.taaValid=0;B.taa.enabled=taa;
  B.aeP.enabled=!!P.autoExp&&!lite;if(!B.aeP.enabled)B.aeReset=1;
  B.bloom.enabled=P.bloom&&L.bloom.strength>0;B.bloom.strength=L.bloom.strength;B.bloom.radius=L.bloom.radius;B.bloom.threshold=L.bloom.threshold;
  const O=B.out.uniforms,A=L.agx,Gr=L.grade,AE=L.autoexp;O.tone.value=Math.max(0,GFX_TONES.indexOf(L.tone));
  O.agxContrast.value=A.contrast;O.agxToe.value=A.toe;O.agxShoulder.value=A.shoulder;O.agxPivot.value=A.pivot;O.agxMid.value=A.mid;O.agxSat.value=A.saturation;O.agxSlope.value=A.slope;O.agxOffset.value=A.offset;O.agxPower.value=A.power;
  O.sat.value=Gr.saturation;O.con.value=Gr.contrast;O.temp.value=Gr.temperature;O.tint.value=Gr.tint;O.lift.value=Gr.lift;O.gain.value=Gr.gain;
  O.aeOn.value=B.aeP.enabled?1:0;O.aeKey.value=Math.max(0.001,AE.key);O.aeMin.value=AE.min;O.aeMax.value=AE.max;O.aeComp.value=AE.comp;
  const Ln=L.lens,V=L.vhs,U=B.lens.uniforms,on=P.lens;
  U.ca.value=on?Ln.ca:0;U.vignette.value=on?Ln.vignette:0;U.vignetteSoft.value=Ln.vignetteSoft;U.softness.value=on?Ln.softness:0;
  U.vTrack.value=on?V.tracking:0;U.vBleed.value=on?V.bleed:0;U.vDesat.value=on?V.desat:0;U.vTint.value=on?V.tint:0;U.vLift.value=on?V.lift:0;U.vScan.value=on?V.scanlines:0;U.vNoise.value=on?V.noise:0;
  B.lens.enabled=on;B.film.enabled=on&&Ln.grain>0;B.film.uniforms.amount.value=Ln.grain;B.film.uniforms.size.value=Ln.grainSize;
  B.fxaa.enabled=P.aa==='FXAA';B.smaa.enabled=P.aa==='SMAA';
  B.rcas.enabled=!!P.rcas&&L.sharpen.amount>0;B.rcas.uniforms.sharp.value=Math.pow(2,-(1-clamp(L.sharpen.amount,0,1))*2);}
// ---------------- apply ----------------
function gfxToneSync(){const P=GFX.P,want=P&&P.post&&!GFX.broken?THREE.NoToneMapping:({ACES:THREE.ACESFilmicToneMapping,Reinhard:THREE.ReinhardToneMapping,Cineon:THREE.CineonToneMapping,Linear:THREE.LinearToneMapping,None:THREE.NoToneMapping})[GFX.L&&GFX.L.tone]??THREE.ACESFilmicToneMapping;
  if(renderer.toneMapping!==want){renderer.toneMapping=want;scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{m.needsUpdate=true;});});}}
function gfxShadows(){const P=GFX.P,sig=[P.shadows,P.shadowRes,P.shadowSoft].join();if(sig===GFX.shadowSig)return;GFX.shadowSig=sig;
  const R=renderer,type=P.shadowSoft?THREE.PCFSoftShadowMap:THREE.PCFShadowMap,sz=+P.shadowRes||2048;
  R.shadowMap.enabled=!!P.shadows;R.shadowMap.type=type;sun.castShadow=!!P.shadows;
  if(sun.shadow.mapSize.x!==sz){sun.shadow.mapSize.set(sz,sz);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
  scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{m.needsUpdate=true;});});}
function gfxApply(){
  const old=GFX.P;gfxEffective();const P=GFX.P;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,P.dpr)*P.scale/100);
  gfxShadows();gfxPcssSync();
  if(!GFX.dust){GFX.dust=gfxDust();scene.add(GFX.dust);}
  const D=GFX.L.dust;GFX.dust.visible=!!P.dust&&D.amount>0;GFX.dust.geometry.setDrawRange(0,Math.round(1400*Math.min(1,D.amount)));
  GFX.dust.material.uniforms.uSize.value=D.size;GFX.dust.material.uniforms.uBright.value=D.brightness;
  gfxFeltApply();gfxClothApply();
  if(P.probes==='Off'||!P.post){if(GFX.pr)gfxPrFree();}else{try{gfxPrEnsure();gfxProbeScope();}catch(e){console.warn('[graphics] probes',e);}}
  if(P.post&&!GFX.broken){try{if(!GFX.built||(P.aa==='MSAA 4x')!==GFX.built.ms)gfxBuild();gfxPasses();}catch(e){gfxFail(e);}}
  else if(GFX.built&&old&&old.post!==P.post)gfxDispose();
  gfxToneSync();resize();
  if(typeof gfxUiSync==='function')gfxUiSync();}
function gfxFail(e){if(!GFX.warned)console.error('[graphics] post effects switched off:',e);GFX.warned=true;GFX.broken=true;gfxDispose();gfxToneSync();}
// the table, every frame (js/loop.js): straight, or through the post chain
function gfxRender(dt){
  const now=performance.now(),P=GFX.P||gfxEffective();
  try{gfxPuffTick(dt);}catch(e){if(!GFX.puffWarn)console.warn('[graphics] puffs',e);GFX.puffWarn=1;}
  if(now-(GFX.texT||0)>1000){GFX.texT=now;try{gfxTexScan();gfxAllMaterials();gfxProbeScope();}catch(e){}}
  if(P.fps>0&&now-GFX.lastDraw<1000/P.fps-2)return;GFX.lastDraw=now;
  if(GFX.dust&&GFX.dust.visible){const U=GFX.dust.material.uniforms;U.uTime.value=(now/1000)%1000;U.uPR.value=renderer.getPixelRatio();}
  if(!P.post||GFX.broken||!GFX.built){const x=renderer.toneMappingExposure;renderer.toneMappingExposure=x*(GFX.L?GFX.L.exposure:1);renderer.render(scene,camera);renderer.toneMappingExposure=x;return;}
  let jit=false;const asp=camera.aspect,unjit=()=>{camera.clearViewOffset();if(camera.aspect!==asp){camera.aspect=asp;camera.updateProjectionMatrix();}};
  try{const B=GFX.built,L=GFX.L;
    const lite=!!(window.DISTAL&&DISTAL.active&&DISTAL.active!=='match');if(lite!==B.lite){B.lite=lite;gfxPasses();}
    if(!lite){try{gfxPrTick(dt);}catch(e){if(!GFX.prWarn)console.warn('[graphics] probes',e);GFX.prWarn=1;GFX_PR_U.uPrStr.value=0;}}else GFX_PR_U.uPrStr.value=0;
    if(B.ssr.enabled&&now-B.ssrT>2000)gfxSsrSelects();
    const k=P.dof==='Always'?1:P.dof==='Cinematic'?gfxCineK(now):0;
    B.dof.enabled=!lite&&k>0.01&&L.dof.aperture>0;
    if(B.dof.enabled){const U=B.dof.uniforms,F=gfxFocus(dt);U.tDepth.value=B.gRT.depthTexture;U.focus.value=F[0];U.range.value=F[1];U.aperture.value=L.dof.aperture*0.0001*k;U.maxblur.value=L.dof.maxblur*0.002*k;U.nearClip.value=camera.near;U.farClip.value=camera.far;}else GFX.focusS=null;
    B.need=B.light.enabled||B.dof.enabled||B.taa.enabled;
    B.out.uniforms.exposure.value=renderer.toneMappingExposure*L.exposure;
    const t=(now/1000)%100;B.lens.uniforms.time.value=t;B.film.uniforms.time.value=t;
    B.frame=(B.frame+1)%1024;
    if(B.taa.enabled){camera.updateMatrixWorld();B.curVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      const j=GFX_JIT[B.frame%8];camera.setViewOffset(B.W,B.H,j[0]-0.5,j[1]-0.5,B.W,B.H);jit=true;}
    B.composer.render(dt);
    if(jit){unjit();jit=false;B.prevVP.copy(B.curVP);}
  }catch(e){if(jit)unjit();gfxFail(e);renderer.render(scene,camera);}}
// ---------------- hooks into the game ----------------
{const baseResize=resize;resize=function(){baseResize();gfxSize();};window.addEventListener('resize',()=>gfxSize());}
applyGraphics=function(){gfxApply();document.body.classList.toggle('calm',!!SET.calm);};
// the scene's own tone mapping (Scene > Environment) gives way to the Graphics look; exposure is kept and multiplied
{const baseScene=applySceneData;applySceneData=function(prev){const r=baseScene(prev);try{gfxToneSync();}catch(e){}return r;};}
{const baseGoal=scoreGoal;scoreGoal=function(){try{gfxCine('ball');}catch(e){}return baseGoal.apply(this,arguments);};}
onDataFile('graphics',o=>{GFX.data=gfxClean(o);gfxApply();});
// ---------------- Settings > Graphics ----------------
// the Graphics box scrolls inside the settings frame (many rows); ui.js scrolls the focused control into view
function gfxUiCss(){if(document.getElementById('gfx-css'))return;const st=document.createElement('style');st.id='gfx-css';
  st.textContent='[data-panel=settings] .set-grid.sub-one>.col{height:100%;min-height:0;display:flex;flex-direction:column}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"]{max-height:100%;min-height:0;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--mus,#e8b13a) rgba(0,0,0,.25);padding-right:10px}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"]{overflow-x:hidden}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"] .srow{margin-right:-10px;grid-template-columns:minmax(110px,1fr) minmax(0,max-content)}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"] .srow>label,[data-panel=settings] .cardbox[data-sub="gfx"] .srow>.sl{min-width:0;overflow-wrap:anywhere}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"] .srow>.seg{justify-content:flex-end;min-width:0}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"] .srow>.rng{min-width:0;width:400px;max-width:100%;justify-content:flex-end}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"] .srow>.rng input[type=range]{width:auto;flex:1 1 340px;max-width:340px;min-width:80px}'+
    '[data-panel=settings] .cardbox[data-sub="gfx"]>.h:first-child{position:sticky;top:-12px;z-index:2;margin:-12px -10px 10px -16px!important;padding:12px 10px 8px 16px!important;background:var(--grain,none),rgba(15,34,64,.97)!important}';
  document.head.appendChild(st);}
function gfxUiBuild(){
  gfxUiCss();const box=document.querySelector('.cardbox[data-sub="gfx"]');if(!box)return;
  ['gfx-preset','gfx-scale','gfx-shadows'].forEach(id=>{const e=document.getElementById(id);const row=e&&e.closest('.srow');if(row)row.remove();});
  let w=document.getElementById('gfx-rows');if(!w){w=document.createElement('div');w.id='gfx-rows';const h=box.querySelector('.h');h.after(w);}
  const D=GFX.data,pl=gfxPlayer(),P=GFX.P||gfxEffective(),list=GFX_PRESETS.filter(p=>p!=='deck'||GFX.deck||D.expose.deckPreset);
  const cur=pl.p==='auto'?'auto':pl.p,custom=Object.keys(pl.o).some(k=>D.expose[k]);
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let h=`<div class="srow" title="Sets every graphics option at once. Auto picks one for this device."><span class="sl">Quality</span><div class="seg" id="gfx-q">`+
    `<button class="chip" data-gq="auto" aria-pressed="${cur==='auto'}">Auto</button>`+list.map(p=>`<button class="chip" data-gq="${p}" aria-pressed="${cur===p}">${GFX_PNAME[p]}</button>`).join('')+`</div></div>`;
  h+=`<p class="note" id="gfx-note" style="margin:2px 0 6px">${esc((cur==='auto'?'Auto: ':'')+GFX_PNAME[GFX.preset]+(custom?' with your changes':''))}</p>`;
  GFX_PCAT.forEach(([k,lab,help,type,a,b,st])=>{if(!D.expose[k])return;const v=P[k],id='gfxo-'+k,t=help?` title="${esc(help)}"`:'';
    if(type==='toggle')h+=`<div class="srow"${t}><label for="${id}">${esc(lab)}</label><span class="tog"><input type="checkbox" id="${id}" data-gk="${k}" ${v?'checked':''}><i></i></span></div>`;
    else if(type==='range')h+=`<div class="srow"${t}><label for="${id}">${esc(lab)}</label><div class="rng"><input type="range" id="${id}" data-gk="${k}" min="${a}" max="${b}" step="${st}" value="${v}"><output>${k==='scale'?v+'%':v}</output></div></div>`;
    else h+=`<div class="srow"${t}><span class="sl">${esc(lab)}</span><div class="seg">${a.map(o=>`<button class="chip" data-gk="${k}" data-gv="${esc(o)}" aria-pressed="${String(o)===String(v)}">${esc(k==='fps'?(o?o:'Off'):o)}</button>`).join('')}</div></div>`;});
  if(Object.keys(pl.o).length)h+=`<div class="srow"><span class="sl"></span><button class="chip" id="gfx-reset" type="button">Reset to ${esc(GFX_PNAME[GFX.preset])}</button></div>`;
  w.innerHTML=h;}
function gfxSet(k,v){const pl=gfxPlayer();const def=gfxGet(GFX.data.presets,(GFX.force||(pl.p==='auto'?gfxAuto():pl.p))+'.'+k);
  if(String(def)===String(v))delete pl.o[k];else pl.o[k]=v;saveSet();gfxApply();}
function gfxUiSync(){if(document.getElementById('gfx-rows')&&!GFX.uiLock)gfxUiBuild();}
document.addEventListener('click',e=>{const q=e.target.closest('#gfx-rows [data-gq]');if(q){const pl=gfxPlayer();pl.p=q.dataset.gq;pl.o={};saveSet();gfxApply();return;}
  const c=e.target.closest('#gfx-rows .chip[data-gk]');if(c){const k=c.dataset.gk,cat=GFX_PCAT.find(x=>x[0]===k);let v=c.dataset.gv;if(cat&&typeof cat[4][0]==='number')v=+v;gfxSet(k,v);return;}
  if(e.target.closest('#gfx-reset')){gfxPlayer().o={};saveSet();gfxApply();}});
document.addEventListener('change',e=>{const i=e.target.closest('#gfx-rows input[data-gk]');if(!i)return;gfxSet(i.dataset.gk,i.type==='checkbox'?i.checked:+i.value);});
document.addEventListener('input',e=>{const i=e.target.closest('#gfx-rows input[type=range][data-gk]');if(!i)return;const o=i.parentNode.querySelector('output');if(o)o.textContent=i.dataset.gk==='scale'?i.value+'%':i.value;});
// ---------------- Distal ----------------
function gfxMeta(){return {pcat:GFX_PCAT,lcat:GFX_LCAT,groups:GFX_GROUPS,probes:gfxProbeInfo(),tones:GFX_TONES,presets:GFX_PRESETS,names:GFX_PNAME,def:JSON.parse(JSON.stringify(GFX_DEF)),data:JSON.parse(JSON.stringify(GFX.data)),
  active:GFX.preset,force:GFX.force,broken:GFX.broken,caps:{webgl2:renderer.capabilities.isWebGL2,halfFloat:gfxHalfFloat(),maxSamples:renderer.capabilities.maxSamples||0},deck:GFX.deck,touch:GFX.touch};}
function gfxPreview(id){GFX.force=GFX_PRESETS.includes(id)?id:'';GFX.broken=false;GFX.warned=false;gfxApply();return GFX.preset;}
gfxUiBuild();gfxApply();
