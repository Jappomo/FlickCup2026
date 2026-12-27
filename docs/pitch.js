/* The opening shot: night grass and the studio logo, a gust, then FLICK CUP painted into the blades.
   Pull the player back and let go to flick him at the ball. */
(async () => {
  const body = document.body, intro = document.getElementById('intro'), canvas = document.getElementById('g'), grab = document.getElementById('grab');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, small = Math.min(innerWidth, innerHeight) < 700;
  const flat = () => { body.classList.add('flat', 'on'); };            // no 3D: a plain title
  if (!window.THREE) return flat();
  let R; try { R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return flat(); }
  let ratio = Math.min(devicePixelRatio || 1, small ? 1.75 : 1.75);
  R.setPixelRatio(ratio); R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .92;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(17, 1, .1, 120), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t, a, b) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  try { await Promise.race([document.fonts.load('400 100px Anton', 'FLICK CUP'), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}

  /* ---- grass: an endless field that follows the page scroll ---- */
  const PITCH = 43 * Math.PI / 180, SEG = 4, base = [], idx = [];
  for (let i = 0; i < SEG; i++) { const y = i / SEG, w = 1 - y * .8; base.push(-.5 * w, y, 0, .5 * w, y, 0); }
  base.push(0, 1, 0);
  for (let i = 0; i < SEG - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  { const l = (SEG - 1) * 2; idx.push(l, l + 1, SEG * 2); }
  const COUNT = small ? 120000 : 240000, off = new Float32Array(COUNT * 2), dat = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) { off[i * 2] = Math.random() * 2 - 1; off[i * 2 + 1] = Math.random() * 2 - 1; dat[i * 4] = Math.random() * 6.283; dat[i * 4 + 1] = .09 + Math.random() * .09; dat[i * 4 + 2] = .7 + Math.random() * .6; dat[i * 4 + 3] = Math.random(); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3)); g.setIndex(idx);
  g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 2)); g.setAttribute('data', new THREE.InstancedBufferAttribute(dat, 4)); g.instanceCount = COUNT;
  const TRAIL = 12, trail = Array.from({ length: TRAIL }, () => V3(999, 999, 0)), OBS = [V3(999, 999, .01), V3(999, 999, .01)];
  const maskCv = document.createElement('canvas'); maskCv.width = 2048; maskCv.height = 1024; const mask = new THREE.CanvasTexture(maskCv); mask.generateMipmaps = false; mask.minFilter = THREE.LinearFilter;
  const U = { uTime: { value: 0 }, uWind: { value: calm ? 0 : 1 }, uTrail: { value: trail }, uObs: { value: OBS }, uField: { value: new THREE.Vector2(6, 5) }, uC: { value: 0 }, uW: { value: .025 },
    uMask: { value: mask }, uRef: { value: new THREE.Matrix4() }, uPaint: { value: 0 }, uNight: { value: 1 }, uGust: { value: -9 } };
  const MOW = 'float mow(vec2 p){return mix(.8,1.,smoothstep(-.1,.1,sin(p.x*2.4+.8)));}';
  const LIGHT = 'uniform float uNight;vec3 light(vec3 c){vec3 n=vec3(dot(c,vec3(.3,.6,.1)))*vec3(.16,.27,.22);return mix(c,n,uNight);}';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShaderMaterial({ uniforms: U,
    vertexShader: 'varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec2 p;${MOW}${LIGHT}void main(){gl_FragColor=vec4(light(vec3(.07,.17,.035)*mow(p)),1.);}` }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const grass = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 off; attribute vec4 data; uniform float uTime,uWind,uC,uW,uPaint,uGust; uniform vec2 uField; uniform mat4 uRef; uniform sampler2D uMask; uniform vec3 uTrail[${TRAIL}],uObs[2];
      varying float vY,vR,vS,vP,vG,vL,vD,vM; ${MOW}
      void main(){
        float D=2.*uField.y; vec2 o=vec2(off.x*uField.x, off.y*uField.y); o.y=uC+mod(o.y-uC+uField.y,D)-uField.y;
        float rot=data.x,h=data.y,w=data.z*uW,r=data.w,y=position.y,c=y*y,cs=cos(rot),sn=sin(rot);
        vec4 rp=uRef*vec4(o.x,.05,o.y,1.); vec2 q=rp.xy/rp.w*.5+.5; vec4 mk=texture2D(uMask,q);   // the title is projected from the camera, so it stands upright
        float inside=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.), grown=smoothstep(0.,.08,uPaint*1.3-q.x-r*.16);
        vL=smoothstep(.35,.6,mk.r)*inside*grown; vD=mk.g*inside*grown; h*=1.-.25*vL;
        float t=uTime*1.15, gust=sin(t*.9+o.x*.8+o.y*.6)*.5+.5; gust*=gust;
        float big=exp(-pow((o.x-uGust)*1.1,2.));                                      // the gust that opens the show
        vec2 wind=(vec2(.8,.2)*(gust*.9+sin(t*2.3+o.x*2.+r*6.)*.22)+vec2(1.5,.35)*big)*h*uWind;
        vec2 lean=vec2(cos(rot*1.7+r*6.),sin(rot*1.3+r*4.))*.3*h, push=vec2(0.); float press=0.;
        for(int i=0;i<${TRAIL};i++){vec2 d=o-uTrail[i].xy;float L=length(d),f=(1.-smoothstep(0.,.42,L))*uTrail[i].z;push+=d/(L+.05)*f*.9*h;press=max(press,f);}
        for(int i=0;i<2;i++){vec2 d=o-uObs[i].xy;float L=length(d),f=1.-smoothstep(uObs[i].z*.8,uObs[i].z+.1,L);push+=d/(L+.05)*f*h;press=max(press,f*1.3);}
        vec2 b=(lean+wind+push)*c; float hh=h*(1.-min(press,1.3)*.6);
        vec3 p=vec3(o.x+position.x*w*cs+b.x, y*hh-length(b)*.35*y, o.y-position.x*w*sn+b.y);
        vY=y; vR=r; vP=min(press,1.); vG=max(gust,big*1.4)*uWind; vM=mow(o); vS=.6+.4*abs(dot(vec3(sn,0.,cs),normalize(vec3(.5,.9,.35))));
        // soft shadows, falling away from the light
        for(int i=0;i<2;i++){vec2 d=(o-uObs[i].xy-vec2(uObs[i].z*.75,uObs[i].z*.22))/vec2(uObs[i].z*1.75,uObs[i].z*1.15);vP=max(vP,(1.-smoothstep(.45,1.,length(d)))*2.2);}
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `varying float vY,vR,vS,vP,vG,vL,vD,vM; ${LIGHT}
      void main(){
        vec3 tip=mix(vec3(.25,.50,.12),vec3(.40,.62,.18),vR);
        vec3 col=mix(vec3(.05,.13,.025),tip,smoothstep(0.,.9,vY))*vS*vM; col+=vec3(.15,.16,.04)*vG*vY*vY;
        col*=1.-.5*vD*(1.-vL);
        vec3 paint=vec3(1.02,.97,.85)*(.80+.20*vY)*(.80+.24*vS)+vec3(.05)*vG*vY; col=mix(col,paint,vL);
        col*=1.-min(vP,2.2)*.27; gl_FragColor=vec4(light(col),1.);
      }` }));
  grass.frustumCulled = false; scene.add(grass);

  /* ---- light for the plastic: warm window left, lamp right ---- */
  {
    const room = new THREE.Scene(), add = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    room.background = new THREE.Color(0x3a3f30); add(0xfff0d6, 7, -5, 6, 3, 4, 3); add(0xffd9a0, 3, 6, 4, -2, 2, 4); add(0x2f5a1c, 1, 0, -5, 0, 20, 20); add(0xdfe8ff, 1.6, 0, 7, -5, 7, 2);
    const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(room, .03).texture; pm.dispose();
  }
  const sun = new THREE.DirectionalLight(0xffe6bf, 1.5); sun.position.set(-4, 6, 3); scene.add(sun);

  /* ---- player and ball ---- */
  const FIG_H = 1.42; let S = 1;
  const F = { x: 0, z: 0, vx: 0, vz: 0, hx: 0, hz: 0, r: .5, r0: .5, m: 2.2 }, B = { x: 0, z: 0, vx: 0, vz: 0, hx: 0, hz: 0, r: .22, r0: .22, m: 1 };
  const dye = (tex, fn) => {
    const im = tex.image, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const c = cv.getContext('2d'); c.drawImage(im, 0, 0); const d = c.getImageData(0, 0, cv.width, cv.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const a = Math.max(p[i], p[i + 1], p[i + 2]), b = Math.min(p[i], p[i + 1], p[i + 2]); if (a && (a - b) / a > .22) continue; const q = fn(a); if (q) { p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; } }
    c.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; t.encoding = tex.encoding; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 8; return t;
  };
  const kit = a => a > 150 ? [172, 18, 14] : null, pin = a => a > 110 ? [134, 16, 12] : [236, 228, 208];
  const load = b64 => new Promise((ok, no) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); new THREE.GLTFLoader().parse(u.buffer, '', ok, no); });
  try {
    const [p, b] = await Promise.all([load(window.FC_PIN), load(window.FC_BALL)]), box = new THREE.Box3(), size = V3(0, 0, 0), seen = new Map();
    const o = p.scene, fig = o.getObjectByName('Figure'); if (fig) fig.position.y += .0099;
    o.traverse(m => { if (!m.isMesh || !m.material.map) return; const t = m.material.map, isKit = m.material.name === 'Mat_Pin_Player_A'; if (!seen.has(t)) seen.set(t, dye(t, isKit ? kit : pin)); m.material.map = seen.get(t);
      m.material.roughness = .42; m.material.roughnessMap = null; m.material.envMapIntensity = .8;
      if (isKit) m.material.onBeforeCompile = sh => {             // white shorts: the red between waist and thighs
        sh.vertexShader = 'varying float vH,vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=(-position.z-.9)/2.9;vB=position.y;');
        sh.fragmentShader = 'varying float vH,vB;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif(diffuseColor.r>diffuseColor.g*6.&&vH>.335&&vH<.555&&vB>-.3)diffuseColor.rgb=vec3(.84,.79,.68);');
      }; });
    box.setFromObject(o).getSize(size); const unit = FIG_H / size.y; o.scale.setScalar(unit); o.updateMatrixWorld(true);
    box.setFromObject(o.getObjectByName('SM_Pin_001_Classic') || o).getSize(size); F.r0 = Math.max(size.x, size.z) / 2; const c = box.getCenter(V3(0, 0, 0)); o.position.set(-c.x, -box.min.y, -c.z);
    F.turn = new THREE.Group(); F.turn.add(o); F.o = new THREE.Group(); F.o.add(F.turn); scene.add(F.o);
    const q = b.scene; q.scale.setScalar(unit); q.traverse(m => { if (m.isMesh) { m.material.envMapIntensity = .8; } }); box.setFromObject(q); const cc = box.getCenter(V3(0, 0, 0)); box.getSize(size); B.r0 = size.y / 2; q.position.sub(cc); B.o = new THREE.Group(); B.o.add(q); scene.add(B.o);
  } catch (e) { console.warn(e); }

  /* ---- aim: a straight line that stops at the ring ---- */
  const aimGeo = new THREE.BufferGeometry(); aimGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); aimGeo.setIndex([0, 1, 2, 2, 1, 3]);
  const gold = o => new THREE.MeshBasicMaterial({ color: 0xF4B83E, transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
  const aim = new THREE.Mesh(aimGeo, gold(1)), ring = new THREE.Mesh(new THREE.RingGeometry(.84, 1, 48), gold(1)); aim.frustumCulled = false; aim.renderOrder = ring.renderOrder = 2; ring.rotation.x = -Math.PI / 2; aim.visible = ring.visible = false; scene.add(aim, ring);

  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), plane = new THREE.Plane(V3(0, 1, 0), 0), hit = V3(0, 0, 0);
  /* ---- layout: paint the title, stand the player in it ---- */
  let view = { w: 8, h: 4.5, d: 8 }, tall = false, dirty = 3;
  function layout() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight, a = cw / ch, k = 2 * Math.tan(8.5 * Math.PI / 180); tall = a < 1.05;
    R.setSize(cw, ch, false); cam.aspect = a; cam.updateProjectionMatrix();
    const d = tall ? Math.max(3.8 / (k * a), 6.9 / k) : Math.max(8 / (k * a), 4.1 / k); view = { w: k * d * a, h: k * d, d };
    U.uField.value.set(view.w * .5 * 1.22 + .4, view.h / Math.sin(PITCH) * .5 * 1.34 + .3); U.uW.value = .021 * Math.sqrt(U.uField.value.x * U.uField.value.y * 4 / 60) * Math.sqrt(240000 / g.instanceCount) * (tall ? 1 : 1.05);
    cam.position.set(0, Math.sin(PITCH) * d, Math.cos(PITCH) * d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); U.uRef.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const world = (x, y) => { ray.setFromCamera(nd.set(x / view.w * 2, -y / view.h * 2), cam); ray.ray.intersectPlane(plane, hit); return [hit.x, hit.z]; };   // from picture position to the pitch
    S = tall ? .74 : 1; F.r = F.r0 * S; B.r = B.r0 * S; if (F.o) { F.o.scale.setScalar(S); B.o.scale.setScalar(S); }
    const c = maskCv.getContext('2d'), W = maskCv.width, H = maskCv.height; c.setTransform(1, 0, 0, 1, 0, 0); c.font = '400 200px Anton,Impact,sans-serif'; const wF = c.measureText('FLICK').width / 200, wC = c.measureText('CUP').width / 200, CAP = .86;
    let em, words;
    if (tall) { em = Math.min(view.w * .86, 3.4) / wF; const x = -wF * em / 2, y = -view.h * .5 + view.h * .15 + em * CAP; words = [['FLICK', x, y], ['CUP', x, y + em * .98]];
      const px = x + wC * em + (wF - wC) * em / 2 + .06; [F.hx, F.hz] = world(px, y + em * .84); [B.hx, B.hz] = world(px - .95, y + em * 1.42); }
    else { const gap = 2.12 * F.r; em = Math.min((view.w * .88 - gap) / (wF + wC), view.h * .5); const tot = (wF + wC) * em + gap, y = em * CAP / 2 - view.h * .07, x = -tot / 2; words = [['FLICK', x, y], ['CUP', x + wF * em + gap, y]];
      const px = x + wF * em + gap / 2; [F.hx, F.hz] = world(px, y - F.r * .42); [B.hx, B.hz] = world(px + .82, y + .46); }
    const draw = (col, dx, dy) => { c.fillStyle = col; for (const [t, x, y] of words) { c.save(); c.translate(((x + dx) / view.w + .5) * W, ((y + dy) / view.h + .5) * H); c.scale(em / view.w * W / 200, em / view.h * H / 200); c.fillText(t, 0, 0); c.restore(); } };
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'; draw('#0f0', .06, .07); draw('#f00', 0, 0); mask.needsUpdate = true;
    Object.assign(F, { x: F.hx, z: F.hz, vx: 0, vz: 0 }); Object.assign(B, { x: B.hx, z: B.hz, vx: 0, vz: 0 }); if (F.turn) F.turn.rotation.y = Math.atan2(B.hx - F.hx, B.hz - F.hz); dirty = 3;
  }
  addEventListener('resize', layout); layout();

  /* ---- input ---- */
  const at = (x, y) => { nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(nd, cam); return ray.ray.intersectPlane(plane, hit); };
  let over = false, last = null, pull = null, idle = 0, played = false;
  addEventListener('pointermove', e => { if (pull || !at(e.clientX, e.clientY)) return; over = true; trail[0].set(hit.x, hit.z, 1);
    if (!last || Math.hypot(hit.x - last.x, hit.z - last.y) > .12) { for (let i = TRAIL - 1; i > 1; i--) trail[i].copy(trail[i - 1]); trail[1].set(hit.x, hit.z, 1); last = new THREE.Vector2(hit.x, hit.z); } }, { passive: true });
  document.addEventListener('pointerleave', () => { over = false; last = null; });
  const shoot = (dx, dz) => { F.vx = dx * 7; F.vz = dz * 7; idle = 0; played = true; body.classList.add('played'); dirty = 3; };
  const auto = () => { const dx = B.x - F.x, dz = B.z - F.z, l = Math.hypot(dx, dz) || 1; shoot(dx / l * .7, dz / l * .7); };
  grab.addEventListener('pointerdown', e => { if (!F.o) return; grab.setPointerCapture(e.pointerId); at(e.clientX, e.clientY); pull = { x: hit.x, z: hit.z, dx: 0, dz: 0 }; F.vx = F.vz = 0; });
  grab.addEventListener('pointermove', e => { if (!pull || !at(e.clientX, e.clientY)) return; const dx = pull.x - hit.x, dz = pull.z - hit.z, k = 1 / Math.max(1, Math.hypot(dx, dz)); pull.dx = dx * k; pull.dz = dz * k; dirty = 3; });
  grab.addEventListener('pointerup', () => { if (!pull) return; const p = pull; pull = null; Math.hypot(p.dx, p.dz) > .08 ? shoot(p.dx, p.dz) : auto(); });
  grab.addEventListener('pointercancel', () => { pull = null; });
  grab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); auto(); } });

  /* ---- movement ---- */
  const q = new THREE.Quaternion(), ax = V3(0, 0, 0); let tilt = 0;
  const roll = (x, z) => { const l = Math.hypot(x, z); if (l > 1e-5) { ax.set(z / l, 0, -x / l); B.o.quaternion.premultiply(q.setFromAxisAngle(ax, l / B.r)); } };
  function step(dt, t) {
    if (!F.o) return;
    for (const o of [F, B]) { o.x += o.vx * dt; o.z += o.vz * dt; if (o === B) roll(o.vx * dt, o.vz * dt); const f = Math.pow(o === F ? .1 : .4, dt); o.vx *= f; o.vz *= f;
      const lx = view.w / 2 - .3, lz = view.h * .52; if (Math.abs(o.x) > lx && o.x * o.vx > 0) o.vx *= -.7; if (Math.abs(o.z) > lz && o.z * o.vz > 0) o.vz *= -.7; }
    const dx = B.x - F.x, dz = B.z - F.z, d = Math.hypot(dx, dz) || 1, md = F.r + B.r * .8;
    if (d < md) { const nx = dx / d, nz = dz / d; B.x = F.x + nx * md; B.z = F.z + nz * md; const vn = (B.vx - F.vx) * nx + (B.vz - F.vz) * nz; if (vn < 0) { const j = -1.8 * vn / (1 / F.m + 1 / B.m); B.vx += j / B.m * nx; B.vz += j / B.m * nz; F.vx -= j / F.m * nx; F.vz -= j / F.m * nz; } }
    const fs = Math.hypot(F.vx, F.vz); idle = pull || fs > .1 || Math.hypot(B.vx, B.vz) > .1 ? 0 : idle + dt;
    if (played && idle > 1.4) for (const o of [F, B]) { const k = 1 - Math.pow(.04, dt), mx = (o.hx - o.x) * k, mz = (o.hz - o.z) * k; o.x += mx; o.z += mz; if (o === B) roll(mx, mz); }
    // entrance: the player lands with a wobble, the ball rolls in
    const land = clamp((t - 3.5) / .42, 0, 1), y = (1 - land * land) * 6, wob = land < 1 ? 0 : Math.exp(-(t - 3.92) * 3.6) * .15 * Math.sin((t - 3.92) * 15), roll0 = 1 - ease(t, 3.7, 4.9), bx = B.x + roll0 * (view.w * .7);
    if (roll0 > 0 && roll0 < 1) roll(-(lastRoll - roll0) * view.w * .7, 0); lastRoll = roll0;
    let tx = 0, tz = 0; if (pull) { tx = -pull.dx * TILT; tz = -pull.dz * TILT; } else { tilt += dt * 9; const a = Math.min(ROCK, fs * ROCK * .3); tx = F.vx / (fs || 1) * a * Math.cos(tilt); tz = F.vz / (fs || 1) * a * Math.cos(tilt); }
    const lk = 1 - Math.exp(-17 * dt); lean.x += (tz - lean.x) * lk; lean.z += (-tx - lean.z) * lk; F.o.rotation.set(lean.x, 0, lean.z + wob);
    F.o.position.set(F.x, y + .015, F.z); F.o.visible = t > 3.4; B.o.position.set(bx, B.r + .01, B.z); B.o.visible = t > 3.6;
    OBS[0].set(B.o.visible ? bx : 999, B.z, B.r * .85); OBS[1].set(y < .6 && F.o.visible ? F.x : 999, F.z, F.r * .84);
    const l = pull ? Math.hypot(pull.dx, pull.dz) : 0; aim.visible = ring.visible = l > .08;
    if (l > .08) { const nx = pull.dx / l, nz = pull.dz / l, L = F.r + .2 + l * 2.6, rr = .12 + l * .14, w = .022, end = L - rr * .92, a = aimGeo.attributes.position;
      [[F.r, w, 1], [F.r, w, -1], [end, w, 1], [end, w, -1]].forEach(([k, s, e], i) => a.setXYZ(i, F.x + nx * k - nz * s * e, .15, F.z + nz * k + nx * s * e)); a.needsUpdate = true; ring.position.set(F.x + nx * L, .15, F.z + nz * L); ring.scale.setScalar(rr); }
  }
  const TILT = .255, ROCK = .12;                 // radians: lean back at full pull (15 deg), rock after the flick (7 deg at most)
  let lastRoll = 1; const lean = { x: 0, z: 0 };

  /* ---- the show ---- */
  const inView = new Set(), eye = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? inView.add(e.target) : inView.delete(e.target))); document.querySelectorAll('.see').forEach(s => eye.observe(s));
  let T = calm || location.hash || scrollY > 40 ? 20 : 0, sc = scrollY / innerHeight, prev = 0, slow = 0, n = 0; const top = V3(0, 0, 0);
  const jump = () => { if (T < 2.5) T = 2.5; }; intro.addEventListener('click', jump); addEventListener('keydown', e => { if (e.key === 'Escape') jump(); }); addEventListener('scroll', () => { if (scrollY > 40 && T < 2.5) T = 2.5; }, { passive: true });
  if (T < 1) body.classList.add('show');
  function draw(dt) {
    U.uTime.value += dt; if (!over) trail[0].z *= .9; for (let i = 1; i < TRAIL; i++) trail[i].z *= .965;
    body.classList.toggle('gone', T > 2.3); body.classList.toggle('on', T > 4.2);
    U.uNight.value = 1 - ease(T, 2.5, 3.7); U.uPaint.value = ease(T, 2.6, 4.1); U.uGust.value = -view.w * .8 + clamp((T - 2.2) / 2, 0, 1) * view.w * 1.7;
    const z = sc * view.h / Math.sin(PITCH); U.uC.value = z; ground.position.z = z;
    const dolly = view.d * (1 + .06 * (1 - ease(T, 0, 4.6))), sway = calm ? 0 : Math.sin(U.uTime.value * .2) * .05;
    cam.position.set(sway, Math.sin(PITCH) * dolly, z + Math.cos(PITCH) * dolly); cam.lookAt(0, 0, z); step(dt, T); R.render(scene, cam);
    if (F.o) { top.set(F.x, FIG_H * S, F.z).project(cam); const y0 = (1 - top.y) / 2 * innerHeight, x0 = (top.x + 1) / 2 * innerWidth; top.set(F.x, 0, F.z + F.r).project(cam); const h = (1 - top.y) / 2 * innerHeight - y0 + 16, w = h * .8;
      if (!pull) { grab.style.transform = `translate(${x0 - w / 2}px,${y0 - 8}px)`; grab.style.width = w + 'px'; grab.style.height = h + 'px'; } grab.style.visibility = T > 4 && sc < .5 ? 'visible' : 'hidden'; }
  }
  function frame(now) {
    requestAnimationFrame(frame); const raw = (now - prev) / 1000, dt = Math.min(raw, .05); prev = now; T += dt;
    const target = scrollY / innerHeight, still = calm && target === sc && !dirty && !pull && !(played && idle < 4); sc = target;
    if (still) return; if (!inView.size || document.hidden) { grab.style.visibility = 'hidden'; return; } if (dirty) dirty--;
    draw(dt);
    if (raw < .25) { slow += raw; if (++n === 45) { if (slow / n > .026 && ratio > .85) { ratio = Math.max(.85, ratio * .8); R.setPixelRatio(ratio); g.instanceCount = Math.max(70000, g.instanceCount * .75 | 0); const s = [F.x, F.z, B.x, B.z]; layout(); [F.x, F.z, B.x, B.z] = s; } n = slow = 0; } }
  }
  requestAnimationFrame(frame);
  window.FC = { F, B, cam, shoot, set T(v) { T = v; }, get T() { return T; }, pullTo(dx, dz) { pull = { x: 0, z: 0, dx, dz }; }, free() { pull = null; } };
})();
