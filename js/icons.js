// Flick Cup 2026 · js/icons.js (20 Nov 2026)
// The interface icons, one SVG file each in img/ui/icons/ (listed in data/icons.json, edited in Distal > Assets > UI Library).
// uiIcon(name, cls, attrs) gives the markup of an icon; static HTML uses <svg data-ic="name"></svg> and is filled here.
// Every <svg data-ic> on the page is filled (and refilled when the icons change), also when it is added later.
// data/icons.json: { version, rev, style: { mono, stroke, colors: {from: to} }, icons: { name: { file, group, label, tint, mono, colors } },
//   glyphs: { on, sets: { xbox: { "A": "img/ui/glyphs/xbox/a.svg", ... }, ps, deck, switch } } }
// glyphs.on shows the controller button pictures instead of the drawn letters (Settings > Controls, prompts).
// Also: the wireframe theme (css/wire.css) is on with html.ui-wire: data/ui.json "theme": "wire", or ?wire in the address.
// Loaded right after core.js (the files after it call uiIcon while they load), as a classic script: every file shares one scope.
'use strict';
const ICON_NAMES=['badge','pad','plus','shield','chevron-down','drill-3v3','drill-kickoff','drill-foul','drill-corner','drill-throw','drill-rondo','drill-shoot','reset','pin','star-line','hobby','mode-solo','person','mode-online','mode-local','mode-tutorial','mode-training','kick-taker','kick-partner','view-player','view-keeper','sound','trophy','check-bold','card-lock','card-tag','reward-pack','reward-card','reward-ball','reward-crest','reward-pattern','reward-music','star','cup','stadium','check-white','lock','part-table','part-field','part-borders','part-legs','part-goals','part-trinket','part-banner','part-ball','check','cup-final'];
const ICONS={data:null,parsed:{},txt:{},ver:0,seq:0,ready:false,wireUrl:/[?&]wire\b/.test(location.search)};
// the default list when data/icons.json is missing: the files named after the icons
function iconsDefault(){const o={version:1,rev:0,style:{},icons:{}};ICON_NAMES.forEach(n=>{o.icons[n]={file:'img/ui/icons/'+n+'.svg'};});return o;}
function iconsClean(o){o=o&&typeof o==='object'?o:{};const d=iconsDefault(),I=o.icons&&typeof o.icons==='object'?o.icons:{};
  const icons={};Object.keys(d.icons).concat(Object.keys(I)).forEach(n=>{if(!/^[\w-]+$/.test(n)||icons[n])return;const x=Object.assign({},d.icons[n]||{},I[n]||{});if(x.file)icons[n]=x;});
  return {version:1,rev:+o.rev||0,style:Object.assign({mono:false,stroke:1,colors:{}},o.style||{}),icons,glyphs:o.glyphs&&typeof o.glyphs==='object'?o.glyphs:{on:false,sets:{}},_svg:o._svg||{}};}
// <svg ...>inner</svg> -> {attrs, inner}; the root's own class, id, size and aria are left to the page
function iconParse(t){
  t=String(t||'').replace(/<\?xml[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<!--[\s\S]*?-->|<metadata\b[\s\S]*?<\/metadata>/gi,'').trim();
  const m=/^<svg\b([^>]*)>([\s\S]*)<\/svg>$/i.exec(t);if(!m)return null;const attrs={};
  m[1].replace(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g,(_,k,q,a,b)=>{if(!/^(class|id|width|height|style|version|x|y|xmlns(:[\w-]+)?|aria-[\w-]+|data-[\w-]+|role)$/i.test(k))attrs[k]=a!=null?a:b;return '';});
  if(!attrs.viewBox){const w=/\bwidth\s*=\s*["']([\d.]+)/.exec(m[1]),h=/\bheight\s*=\s*["']([\d.]+)/.exec(m[1]);if(w&&h)attrs.viewBox='0 0 '+w[1]+' '+h[1];}
  return {attrs,inner:m[2].trim()};}
const ICON_COL=/(fill|stroke|stop-color|color)(\s*=\s*["']|\s*:\s*)(#[0-9a-f]{3,8}|rgba?\([^)]*\)|white|black)/gi;
function iconLow(c){c=String(c).trim().toLowerCase();if(/^#[0-9a-f]{3}$/.test(c))c='#'+c[1]+c[1]+c[2]+c[2]+c[3]+c[3];return c==='white'?'#ffffff':c==='black'?'#000000':c;}
// the icon as drawn with the library's style: colour swaps (all icons, then this one), one colour (mono), line width
function iconLook(name,p){
  const D=ICONS.data||iconsDefault(),S=D.style||{},I=(D.icons||{})[name]||{};
  const swaps=Object.assign({},S.colors||{},I.colors||{}),mono=I.mono!=null?!!I.mono:!!S.mono,k=+S.stroke||1;
  const fix=s=>{s=s.replace(ICON_COL,(all,a,b,c)=>{if(mono)return a+b+'currentColor';const to=swaps[iconLow(c)];return to?a+b+to:all;});
    if(k!==1)s=s.replace(/(stroke-width\s*=\s*["'])([\d.]+)/g,(a,b,v)=>b+(+v*k).toFixed(2).replace(/\.?0+$/,''));return s;};
  const attrs={};Object.entries(p.attrs).forEach(([a,v])=>{attrs[a]=fix(a+'="'+v+'"').replace(/^[^=]*="|"$/g,'');});
  if(k!==1&&attrs['stroke-width'])attrs['stroke-width']=String(+attrs['stroke-width']*k);
  let inner=fix(p.inner);
  // ids inside an icon (clip paths, gradients) get a number per copy on the page
  const ids=[...inner.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
  if(ids.length){const sfx='-ic'+(++ICONS.seq);ids.forEach(id=>{const e=id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');inner=inner.replace(new RegExp('(id="|#)'+e+'(?=["\')])','g'),'$1'+id+sfx);});}
  return {attrs,inner};}
function iconAttr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');}
// the markup of one icon: uiIcon('hobby','hb-ic') ; attrs: {width:10,height:11}
function uiIcon(name,cls,attrs){
  const a=['data-ic="'+name+'"'];if(cls)a.push('class="'+cls+'"');a.push('aria-hidden="true"');
  if(attrs)Object.entries(attrs).forEach(([k,v])=>a.push(k+'="'+iconAttr(v)+'"'));
  const p=ICONS.parsed[name];if(!p)return '<svg '+a.join(' ')+'></svg>';
  const L=iconLook(name,p),keys=Object.keys(L.attrs).filter(k=>!attrs||!(k in attrs));
  keys.forEach(k=>a.push(k+'="'+iconAttr(L.attrs[k])+'"'));a.push('data-icv="'+ICONS.ver+'"','data-ica="'+keys.join(' ')+'"');
  return '<svg '+a.join(' ')+'>'+L.inner+'</svg>';}
// fill one <svg data-ic> on the page with the current drawing
function iconFill(el){
  const name=el.getAttribute('data-ic'),p=ICONS.parsed[name];if(!p||el.getAttribute('data-icv')===String(ICONS.ver))return;
  (el.getAttribute('data-ica')||'').split(' ').filter(Boolean).forEach(k=>el.removeAttribute(k));
  const L=iconLook(name,p),keys=[];Object.entries(L.attrs).forEach(([k,v])=>{if(el.hasAttribute(k)&&!/^(viewBox|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|preserveAspectRatio)$/.test(k))return;el.setAttribute(k,v);keys.push(k);});
  el.innerHTML=L.inner;el.setAttribute('data-icv',ICONS.ver);el.setAttribute('data-ica',keys.join(' '));}
function iconFillAll(root){if(!ICONS.ready)return;(root||document).querySelectorAll('svg[data-ic]').forEach(iconFill);}
// the style sheet the library writes: one tint per icon, the controller button pictures
function iconCss(){
  const D=ICONS.data;if(!D)return;let st=document.getElementById('ui-icons-css');
  if(!st){st=document.createElement('style');st.id='ui-icons-css';document.head.appendChild(st);}
  const q=v=>'"'+String(v).replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"',out=['svg[data-ic]:empty{visibility:hidden;max-width:1em;max-height:1em}'];
  Object.entries(D.icons).forEach(([n,x])=>{if(x.tint)out.push('svg[data-ic="'+n+'"]{color:'+String(x.tint).replace(/[;{}<>]/g,'')+'}');});
  const g=D.glyphs||{},rev=D.rev||0;document.documentElement.classList.toggle('glyph-pics',!!g.on);
  if(g.on)Object.entries(g.sets||{}).forEach(([fam,set])=>Object.entries(set||{}).forEach(([lab,file])=>{const data=/^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/.test(file||'');if(!file||!data&&!/^[\w./-]+\.(svg|png|webp)$/i.test(file)||!/^\w+$/.test(fam))return;
    out.push('html.glyph-pics[data-dev=pad][data-pad='+fam+'] .glyph[data-gl='+q(lab)+']{background:url('+q(data?file:file+'?r='+rev)+') center/contain no-repeat!important;color:transparent!important;border-color:transparent!important;box-shadow:none!important;text-shadow:none!important}');}));
  st.textContent=out.join('\n');}
// each .glyph carries the button it shows (data-gl), so the pictures above can follow the pad in use
function iconGlyphs(root){(root||document).querySelectorAll('.glyph').forEach(el=>{const t=el.textContent.trim();if(el.getAttribute('data-gl')!==t)el.setAttribute('data-gl',t);});}
// load (or live-update from Distal) the list, then every file; files already read are kept unless the revision changed
function iconsApply(o){
  const D=ICONS.data=iconsClean(o),live=D._svg||{},rev=D.rev||0;
  return Promise.all(Object.entries(D.icons).map(([n,x])=>{
    if(live[n]!=null)return Promise.resolve([n,live[n]]);
    const key=x.file+'?r='+rev;if(ICONS.txt[key]!=null)return Promise.resolve([n,ICONS.txt[key]]);
    return fetch(key,{cache:rev?'default':'no-store'}).then(r=>r.ok?r.text():'').catch(()=>'').then(t=>{ICONS.txt[key]=t;return [n,t];});
  })).then(L=>{const P={};L.forEach(([n,t])=>{const p=iconParse(t);if(p)P[n]=p;});ICONS.parsed=P;ICONS.ver++;ICONS.ready=true;iconCss();iconFillAll();iconGlyphs();});}
// wireframe theme: data/ui.json "theme": "wire" (Distal > UI Library > Theme) or ?wire in the address
function uiTheme(t){document.documentElement.classList.toggle('ui-wire',t==='wire'||ICONS.wireUrl);}
uiTheme('');
new MutationObserver(ms=>{let g=false;for(const m of ms){if(m.type==='characterData'){g=true;continue;}
  for(const n of m.addedNodes){if(n.nodeType!==1){if(n.nodeType===3)g=true;continue;}g=true;if(!ICONS.ready)continue;
    if(n.matches&&n.matches('svg[data-ic]'))iconFill(n);else if(n.querySelector&&n.querySelector('svg[data-ic]'))iconFillAll(n);}}
  if(g&&!ICONS.gT)ICONS.gT=setTimeout(()=>{ICONS.gT=0;iconGlyphs();},60);}).observe(document.documentElement,{subtree:true,childList:true,characterData:true});
fetch('data/icons.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(o=>iconsApply(o||iconsDefault()));
// Distal sends live edits through the data hooks (js/data.js)
addEventListener('DOMContentLoaded',()=>{if(typeof DATA_HOOKS!=='undefined')DATA_HOOKS.icons=iconsApply;});
