// Flick Cup 2026 · js/seethrough.js
// See-through stadium (25 Nov 2026), like Baldur's Gate 3: a soft round hole is cut in whatever stands between the
// camera and the ball or the selected figure (stands, table frame, banners, Distal's added things), and anything right
// next to the camera fades out instead of being clipped by the near plane.
//   Hole: a circle on screen around each focus point; its size is in world units, so it grows as you zoom in. Only
//   surfaces nearer to the camera than the focus AND outside the table walls (WALLX, WALLZ) are cut, and only where the
//   view behind them lands on the table top, so figures, ball and pitch never are and no hole opens into the table.
//   Near camera: surfaces above the table top closer than Look > See-through > near fade start fade out.
//   Both are an ordered dither with discard: no transparency sorting, depth still written; TAA smooths it.
//   Shadows are untouched (the shadow pass uses three's depth material), so the stands still shade the pitch.
//   The g-buffer material of graphics.js (normals + depth for GTAO, SSGI, contact shadows, TAA, DOF) gets the same
//   cut, so no AO or ghosting from a wall you see through.
// Distal:
//   Scene > Graphics > See-through: switches per preset (seethrough, nearFade) and the Look values (look.see), saved
//   in data/graphics.json. The keys are added to graphics.js's tables from here (GFX_PCAT, GFX_LCAT, GFX_GROUPS, GFX_DEF).
//   Code > Shaders > seethrough: the GLSL (stDither and stMask), shaders/seethrough.glsl, recompiles live.
// Patched: the table look (modelVis.look), Distal's added things in the match (SCENERY.built.match), and the figures,
// keepers and ball (near-camera fade only). Off in the menu previews, in light-probe captures and bakes, and in
// Distal's preview scenes. STH.on = false fades it out at run time (e.g. for a cinematic).
// Loaded by index.html after graphics.js, as a classic script.
'use strict';
const STH_MAX=4;
const STH_LOOK_DEF={ball:16,fig:11,keep:1,soft:0.4,margin:3,fade:10,top:4,nearIn:10,nearOut:3,speed:5};
const STH={
  on:true,        // run-time switch (cinematics); the per-preset switches are in Distal > Scene > Graphics
  strength:0,near:0,y:0,
  // focus points: radius from Look (key), lift on y; get() gives a position or null
  points:[
    {key:'ball',lift:2,get:()=>typeof ballMesh!=='undefined'&&ballMesh?ballMesh.position:null},
    {key:'fig',lift:3,get:()=>typeof sel!=='undefined'&&sel>=0&&bodies[sel]&&!bodies[sel].off?{x:bodies[sel].x,y:0,z:bodies[sel].z}:null}
  ],
  slots:[],scanT:0,mats:new Set(),gMat:null,
  u:{stFocus:{value:[]},stAspect:{value:1},stCam:{value:new THREE.Vector3()},stBox:{value:new THREE.Vector2()},
     stParams:{value:new THREE.Vector4()},stNear:{value:new THREE.Vector2()},stY:{value:0},stSoftW:{value:4}}
};
for(let i=0;i<STH_MAX;i++){STH.u.stFocus.value.push(new THREE.Vector4());STH.slots.push({p:new THREE.Vector3(),a:0,has:false});}

// ---------------- Distal > Scene > Graphics ----------------
GFX_PCAT.push(
  ['seethrough','See-through stadium','A soft round hole in whatever stands between the camera and the ball or the selected figure (banners, rails, stands), like Baldur\'s Gate 3.','toggle'],
  ['nearFade','Near-camera fade','Things right in front of the camera fade out instead of being sliced by the near plane.','toggle']);
GFX_LCAT.push(['See-through',[
  ['see.ball','Hole round the ball','Radius in world units (a figure base is about 3 across).','range',0,40,0.5],
  ['see.fig','Hole round the selected figure','Radius in world units. 0 = no hole there.','range',0,40,0.5],
  ['see.keep','Strength','How much is removed in the middle: 1 = all, lower leaves a light stipple.','range',0,1,0.01],
  ['see.soft','Soft edge','Share of the radius that fades (bigger = softer).','range',0.05,1,0.01],
  ['see.margin','Margin','A surface must be this much nearer to the camera than the ball or figure to be cut.','range',0,20,0.5],
  ['see.fade','Depth fade','Then the cut fades in over this distance.','range',0.5,40,0.5],
  ['see.top','Table edge softness','Soft edge where the hole meets the table border (world units).','range',0.5,15,0.5],
  ['see.nearIn','Near fade start','Distance from the camera where things start to fade.','range',1,40,0.5],
  ['see.nearOut','Near fade end','Distance from the camera where they are gone.','range',0,20,0.5],
  ['see.speed','Fade speed','How fast the hole opens, closes and follows.','range',0.5,20,0.1]]]);
GFX_GROUPS.push({id:'see',name:'See-through',info:'BG3-style hole in the stadium and near-camera fade. The shader is in Code > Shaders > seethrough.',keys:['seethrough','nearFade'],look:['See-through']});
GFX_DEF.look.see=Object.assign({},STH_LOOK_DEF);
GFX_PRESETS.forEach(p=>{GFX_DEF.presets[p].seethrough=true;GFX_DEF.presets[p].nearFade=true;});
GFX.data=gfxClean(GFX.data);gfxEffective(); // the file may have loaded already: merge the new keys in

// ---------------- Distal > Code > Shaders ----------------
// The fixed part (uniforms, varyings) is written by sthPatch; the editable part is stDither() and stMask().
// stMask() returns how much of this pixel goes (0 = keep, 1 = gone); a pixel is dropped when stMask() > stDither().
const STH_SRC=`// Dither: the threshold a pixel's mask must pass to be dropped (Bayer 4x4, 0..1).
#define ST_B2(a) fract(dot(floor(a),vec2(0.5,floor(a).y*0.75)))
float stDither(vec2 p){return ST_B2(0.5*p)*0.25+ST_B2(p)+0.03125;}
// How much of this pixel goes: 0 = keep, 1 = gone.
float stMask(){
  float m=0.0;
  // near camera: only what stands above the table top (the pitch under a low camera stays)
  if(stNear.x>stNear.y&&vSTw.y>stY+0.4)m=1.0-smoothstep(stNear.y,stNear.x,distance(vSTw,stCam));
  // the hole: never inside the walls (figures, ball, pitch)
  if(stParams.x<=0.0||(abs(vSTw.x)<stBox.x-1.0&&abs(vSTw.z)<stBox.y-1.0))return m;
  // only where the view behind this pixel lands on the table top (no holes into the table's inside)
  vec3 rd=vSTw-stCam;
  if(rd.y>-1e-4)return m;
  float t=(stY-stCam.y)/rd.y;
  if(t<=1.0)return m;
  vec3 h=stCam+rd*t;
  float top=smoothstep(0.0,stSoftW,min(stBox.x-abs(h.x),stBox.y-abs(h.z)));
  if(top<=0.0)return m;
  vec2 ndc=vSTclip.xy/vSTclip.w;
  for(int i=0;i<ST_MAX;i++){
    vec4 f=stFocus[i];
    if(f.w<=0.0)continue;
    float front=f.z-stParams.z-vSTdepth;            // > 0 when this surface is in front of the focus
    if(front<=0.0)continue;
    vec2 d=ndc-f.xy;d.x*=stAspect;
    float c=1.0-smoothstep(f.w*(1.0-stParams.y),f.w,length(d));
    c*=clamp(front/max(stParams.w,0.001),0.0,1.0);
    m=max(m,c*top*stParams.x);
  }
  return m;
}
`;
SHADER_DEF.seethrough={kind:'stadium',stage:'fragment',
  hook:'start of main() in the stadium, figure and g-buffer materials of the match: if(stMask() > stDither(gl_FragCoord.xy)) discard;',
  about:'See-through stadium: the BG3-style hole around the ball and the selected figure, and the near-camera fade. Values in Scene > Graphics > See-through.',
  names:'vSTw (world position), vSTclip (clip position), vSTdepth (view depth), stCam (camera position), stFocus[ST_MAX] (xy NDC, z view depth, w radius in NDC-y; w 0 = unused), stAspect, stBox (WALLX, WALLZ), stParams (strength, soft, margin, depth fade), stNear (fade start, end), stY (table top), stSoftW (table edge softness), ST_MAX',
  src:STH_SRC};
SHADERS.seethrough={kind:'stadium',stage:'fragment',hook:SHADER_DEF.seethrough.hook,about:SHADER_DEF.seethrough.about,names:SHADER_DEF.seethrough.names,src:STH_SRC,file:false,gen:0};
// shaders.js has already looked for its files: fetch this one here
fetch('shaders/seethrough.glsl',{cache:'no-store'}).then(r=>r.ok?r.text():null).catch(()=>null).then(t=>{if(t!=null)setShader('seethrough',t);});

const STH_VS_HEAD='varying vec3 vSTw;\nvarying vec4 vSTclip;\nvarying float vSTdepth;\n';
const STH_VS_BODY=`
{vec4 stW=vec4(transformed,1.0);
#ifdef USE_INSTANCING
stW=instanceMatrix*stW;
#endif
vSTw=(modelMatrix*stW).xyz;
vSTclip=gl_Position;
vSTdepth=-mvPosition.z;}
`;
const STH_FS_HEAD=`
#define ST_MAX ${STH_MAX}
uniform vec4 stFocus[ST_MAX];
uniform float stAspect;
uniform vec3 stCam;
uniform vec2 stBox;
uniform vec4 stParams;
uniform vec2 stNear;
uniform float stY;
uniform float stSoftW;
varying vec3 vSTw;
varying vec4 vSTclip;
varying float vSTdepth;
`;
function sthPatch(m){
  if(!m||m.isShaderMaterial||m.isRawShaderMaterial||m.userData.sth)return;
  m.userData.sth=1;STH.mats.add(m);
  // a change in Code > Shaders recompiles it (js/shaders.js shaderChanged)
  m.userData.shaders=(m.userData.shaders||[]).concat('seethrough');SHADER_USERS.add(m);
  const prev=m.onBeforeCompile,pk=m.customProgramCacheKey;
  m.onBeforeCompile=function(sh,r){
    if(prev)prev.call(this,sh,r); // keeps the probe, PCSS and kit patches
    Object.assign(sh.uniforms,STH.u);
    sh.vertexShader=STH_VS_HEAD+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+STH_VS_BODY);
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',STH_FS_HEAD+shaderSrc('seethrough')+'\nvoid main() {\nif(stMask()>stDither(gl_FragCoord.xy))discard;\n');
  };
  m.customProgramCacheKey=function(){return (pk?pk.call(this):'')+'|sth5|'+shaderKey('seethrough');};
  m.needsUpdate=true;
}
function sthPatchTree(root){if(!root)return;root.traverse(o=>{if(!o.isMesh)return;(Array.isArray(o.material)?o.material:[o.material]).forEach(sthPatch);});}
// the look is rebuilt when the player picks another table, and Distal's additions load later: look again twice a second
function sthScan(){
  sthPatchTree(modelVis.look);
  const B=typeof SCENERY!=='undefined'&&SCENERY.built&&SCENERY.built.match;
  if(B)Object.values(B).forEach(b=>b&&b.o&&sthPatchTree(b.o));
  // figures, keepers and ball get only the near-camera fade (they are inside the walls, so never in the hole)
  [].concat(typeof figGroups!=='undefined'?figGroups:[],typeof kFig!=='undefined'?kFig:[],typeof keeperGroups!=='undefined'?keeperGroups:[],typeof ballMesh!=='undefined'?[ballMesh]:[]).forEach(sthPatchTree);
  const G=typeof GFX!=='undefined'&&GFX.built;
  if(G&&G.nMat&&G.nMat!==STH.gMat){STH.gMat=G.nMat;sthPatch(G.nMat);}
}
const _sthV=new THREE.Vector3();
function seeThroughUpdate(dt,cam){
  cam=cam||camera;dt=dt||0.016;
  const P=GFX.P||{},L=Object.assign({},STH_LOOK_DEF,(GFX.L&&GFX.L.see)||{});
  const lite=!!(window.DISTAL&&DISTAL.active&&DISTAL.active!=='match'),k=Math.min(1,dt*L.speed);
  const holeOn=STH.on&&!lite&&P.seethrough!==false,nearOn=!lite&&P.nearFade!==false;
  STH.strength+=((holeOn?1:0)-STH.strength)*k;
  STH.near+=((nearOn?1:0)-STH.near)*k;
  STH.scanT-=dt;if(STH.scanT<=0){STH.scanT=0.5;try{sthScan();}catch(e){console.warn('[seethrough]',e);}}
  cam.updateMatrixWorld();
  const U=STH.u,tanH=Math.tan(cam.fov*Math.PI/360)/(cam.zoom||1);
  U.stCam.value.setFromMatrixPosition(cam.matrixWorld);
  // each slot glides to its point and fades in / out, so the hole moves and grows smoothly (no pop when sel changes)
  for(let i=0;i<STH_MAX;i++){const s=STH.slots[i],Pt=STH.points[i],w=Pt&&Pt.get&&Pt.get(),r=Pt?+(Pt.r!=null?Pt.r:L[Pt.key])||0:0;
    if(w){const lift=Pt.lift||0;if(!s.has)s.p.set(w.x,(w.y||0)+lift,w.z);else s.p.lerp(_sthV.set(w.x,(w.y||0)+lift,w.z),Math.min(1,dt*10));s.has=true;}
    s.a+=((w&&r>0?1:0)-s.a)*k;const f=U.stFocus.value[i];f.set(0,0,0,0);
    if(!s.has||s.a<0.01||r<=0)continue;
    _sthV.copy(s.p).applyMatrix4(cam.matrixWorldInverse);const depth=-_sthV.z;if(depth<=0.5)continue;
    _sthV.copy(s.p).project(cam);f.set(_sthV.x,_sthV.y,depth,r*s.a/(depth*tanH));}
  U.stAspect.value=cam.aspect;
  U.stBox.value.set(WALLX,WALLZ);
  U.stParams.value.set(STH.strength>0.001?STH.strength*L.keep:0,L.soft,L.margin,L.fade);
  // near fade: the start distance shrinks toward the end as it switches off, so it fades out smoothly
  U.stNear.value.set(STH.near>0.001?L.nearOut+(L.nearIn-L.nearOut)*STH.near:0,L.nearOut);
  U.stY.value=STH.y;U.stSoftW.value=L.top;
}
function sthOff(fn){return function(){const p=STH.u.stParams.value,n=STH.u.stNear.value,x=p.x,a=n.x;p.x=0;n.x=0;try{return fn.apply(this,arguments);}finally{p.x=x;n.x=a;}};}
// hooks: on for the match draw only; off after it (menu previews share the table materials) and in probe captures
{const baseRender=gfxRender;
  gfxRender=function(dt){seeThroughUpdate(dt,camera);try{return baseRender.apply(this,arguments);}finally{STH.u.stParams.value.x=0;STH.u.stNear.value.x=0;}};
  if(typeof gfxPrTick==='function')gfxPrTick=sthOff(gfxPrTick);
  if(typeof gfxBake==='function')gfxBake=sthOff(gfxBake);}
