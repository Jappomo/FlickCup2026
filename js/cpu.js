// Flick Cup 2026 · js/cpu.js
// The computer opponent.
// Loaded by index.html as a classic script, in order: every file shares one scope, so names from earlier files work here.
'use strict';
/* ================= CPU ================= */
let cpuPlan=null;
function blockedPath(fid,x0,z0,x1,z1){
  const dx=x1-x0,dz=z1-z0,L2=dx*dx+dz*dz||1;
  for(const b of bodies){if(b.id===fid||b.ball||b.off)continue;const t=clamp(((b.x-x0)*dx+(b.z-z0)*dz)/L2,0,1),px=x0+dx*t,pz=z0+dz*t;if(Math.hypot(b.x-px,b.z-pz)<RF+b.r+0.3)return true;}
  return false;
}
let cpuTakeT=0;
function cpuAttack(team){
  const d=dirOf(team),gx=d*HX,inArea=inAttArea(team,ball.x),ok=keepers[1-team],P=cpuStyle(team);
  let tx,tz;
  if(inArea){const side=ok.z>0?-1:1;tx=gx+d*2;tz=side*(GOAL-2.4)+(Math.random()-0.5)*1.5;}
  else{tx=ball.x+d*P.pass;tz=clamp(ball.z*0.55+(Math.random()-0.5)*P.spread,-HZ+6,HZ-6);}
  // bank pass: play the ball off a team-mate's pin so it runs on towards goal (Tiki-Taka loves it)
  let bank=null;
  if(!inArea&&!S.setupKind&&Math.random()<(P.bank!=null?P.bank:0.1)){bank=cpuBankTarget(team);if(bank){tx=bank.x;tz=bank.z;}}
  let ddx=tx-ball.x,ddz=tz-ball.z;const dl=Math.hypot(ddx,ddz)||1;ddx/=dl;ddz/=dl;
  const ix=ball.x-ddx*(RF+RB-0.05),iz=ball.z-ddz*(RF+RB-0.05);
  if(S.setupKind==='called')return cpuReposition(team,ddx,ddz);
  let best=null;
  for(let i=0;i<10;i++){
    const id=team*10+i;if(!eligible(id))continue;if(S.taker>=0&&id!==S.taker)continue;if(bank&&id===bank.id)continue;const b=bodies[id];
    const ax=ix-b.x,az=iz-b.z,D=Math.hypot(ax,az);if(D<0.3||D>70)continue;
    const cos=(ax*ddx+az*ddz)/D;if(cos<0.4)continue;
    const cost=D*(1+(1-cos)*3)+(blockedPath(id,b.x,b.z,ix,iz)?200:0);
    if(!best||cost<best.cost)best={id,cost,ax,az,D,cos};
  }
  // no figure lines up cleanly behind the ball: a Positional Flick would help
  const poor=!best||best.cost>=200||best.D>40;
  if(!best){let bd=1e9;for(let i=0;i<10;i++){const id=team*10+i;if(!eligible(id))continue;const b=bodies[id],D=Math.hypot(ball.x-b.x,ball.z-b.z);if(D<bd){bd=D;best={id,ax:ball.x-b.x,az:ball.z-b.z,D,cos:1};}}}
  if(!best)return{fig:null};
  let want=inArea?95:Math.sqrt(2*(BALL_DEC+8)*clamp(dl,14,P.pass>30?P.pass+4:34));
  // bank pass: enough to reach the pin, lose some on it, and run on
  if(bank)want=Math.min(90,Math.sqrt(2*(BALL_DEC+8)*(dl+14))*1.35);
  const vc=Math.min(90,want/(1.36*Math.max(0.5,best.cos)));
  const v0=Math.sqrt(vc*vc+2*(FIG_DEC+FIG_DRAG*vc*0.6)*best.D);
  let p=clamp(Math.pow(clamp((v0-VMIN)/(VMAX-VMIN),0,1),1/1.15),0.12,1);
  if(P.power)p=clamp(p*(1+(Math.random()-0.5)*2*P.power),0.12,1);
  const err=(Math.random()-0.5)*(inArea?0.05:0.07)*P.aim,c=Math.cos(err),s=Math.sin(err);
  return{fig:best.id,dx:best.ax*c-best.az*s,dz:best.ax*s+best.az*c,p,poor};
}
// a team-mate pin to bounce the ball off: {id,x,z} (the spot the ball's centre must reach) or null. The ball hits the
// pin at the point whose normal splits the way in and the way out, so it runs on towards goal.
function cpuBankTarget(team){
  const d=dirOf(team),gx=d*HX,rr=RF+RB;let best=null;
  for(let i=0;i<10;i++){const id=team*10+i,f=bodies[id];if(f.off)continue;
    const fx=f.x-ball.x,fz=f.z-ball.z,D=Math.hypot(fx,fz);
    // a pin a little ahead of the ball, not too far
    if(D<8||D>34||fx*d<2)continue;
    // the way out: on towards the goal, a little to the middle
    let ox=gx-f.x,oz=-f.z*0.6;const ol=Math.hypot(ox,oz)||1;ox/=ol;oz/=ol;
    let cx=f.x,cz=f.z,ix=0,iz=0;
    for(let k=0;k<4;k++){ix=cx-ball.x;iz=cz-ball.z;const il=Math.hypot(ix,iz)||1;ix/=il;iz/=il;let nx=ox-ix,nz=oz-iz;const nl=Math.hypot(nx,nz)||1;cx=f.x+nx/nl*rr;cz=f.z+nz/nl*rr;}
    // no glancing blows, no sending it backwards
    const turn=Math.abs(Math.atan2(ix*oz-iz*ox,ix*ox+iz*oz));
    if(turn<0.35||turn>1.25||ox*d<0.3)continue;
    if(blockedPath(id,ball.x,ball.z,cx,cz))continue;
    const score=D*0.5+turn*8-fx*d*0.4;
    if(!best||score<best.score)best={id,x:cx,z:cz,score};}
  return best;
}
// the CPU's own Positional Flick: slide the best placed figure to a spot just behind the ball, on the line of the pass
// it wants, without touching the ball
function cpuReposition(team,ddx,ddz){
  const back=RF+RB+3,sx=ball.x-ddx*back,sz=ball.z-ddz*back;let best=null;
  for(let i=0;i<10;i++){const id=team*10+i;if(!eligible(id))continue;const b=bodies[id];
    const ax=sx-b.x,az=sz-b.z,D=Math.hypot(ax,az);if(D<1||D>60)continue;
    // the path must stay clear of the ball
    const t=clamp(((ball.x-b.x)*ax+(ball.z-b.z)*az)/(D*D),0,1);
    if(Math.hypot(ball.x-(b.x+ax*t),ball.z-(b.z+az*t))<RF+RB+0.6)continue;
    const cost=D+(blockedPath(id,b.x,b.z,sx,sz)?200:0);
    if(!best||cost<best.cost)best={id,cost,ax,az,D};}
  if(!best){
    // nothing to line up: nudge the figure furthest from the ball, so the turn still passes
    let far=-1;for(let i=0;i<10;i++){const id=team*10+i;if(!eligible(id))continue;const b=bodies[id],bd=Math.hypot(b.x-ball.x,b.z-ball.z);if(bd>far){far=bd;best={id,ax:b.x-ball.x,az:b.z-ball.z};}}
    return best?{fig:best.id,dx:best.ax,dz:best.az,p:0.05}:{fig:null};}
  const v0=Math.sqrt(2*(FIG_DEC+FIG_DRAG*12)*best.D*0.92);
  const p=clamp(Math.pow(clamp((v0-VMIN)/(VMAX-VMIN),0,1),1/1.15),0.05,1);
  return{fig:best.id,dx:best.ax,dz:best.az,p};
}
function cpuDefend(team){
  if(S.setupKind==='penalty')return{fig:null,kz:clamp((Math.random()*2-1)*K_RANGE*0.7,-K_RANGE,K_RANGE)};
  const P=cpuStyle(team),gx=-dirOf(team)*HX;let ux=gx-ball.x,uz=-ball.z;const L=Math.hypot(ux,uz)||1;ux/=L;uz/=L;
  const tx=ball.x+ux*P.press,tz=ball.z+uz*P.press,kz=clamp(ball.z*0.35,-K_RANGE,K_RANGE);
  // sit back: some playstyles let the ball run while it is in their attacking half
  if(P.sit&&ball.x*dirOf(team)>0&&Math.random()<P.sit)return{fig:null,kz};
  for(let i=0;i<10;i++){const b=bodies[team*10+i];if(b.off)continue;if(Math.hypot(b.x-tx,b.z-tz)<3.5)return{fig:null,kz};}
  // only figures allowed to block now: not the one resting after three blocks in a row, not the one that touched the ball last block
  let best=null;
  for(let i=0;i<10;i++){const id=team*10+i,b=bodies[id];if(b.off||!eligible(id))continue;const D=Math.hypot(tx-b.x,tz-b.z);if(D<1||D>P.reach)continue;
    const dx=tx-b.x,dz=tz-b.z,t=clamp(((ball.x-b.x)*dx+(ball.z-b.z)*dz)/(D*D),0,1),px=b.x+dx*t,pz=b.z+dz*t;
    if(Math.hypot(ball.x-px,ball.z-pz)<RF+RB+1.2)continue;
    if(!best||D<best.D)best={id,D,dx,dz};}
  if(!best)return{fig:null,kz};
  const v0=Math.sqrt(2*(FIG_DEC+FIG_DRAG*12)*best.D*0.92);
  const p=clamp(Math.pow(clamp((v0-VMIN)/(VMAX-VMIN),0,1),1/1.15),0.05,1);
  return{fig:best.id,dx:best.dx,dz:best.dz,p,kz};
}
function cpuTick(dt){
  if((S.mode==='cpu'||S.mode==='practice'||S.mode==='tutorial')&&S.running&&!S.paused&&!sim.running&&S.phase==='take'&&S.active===cpuTeam){if(!cpuTakeT)cpuTakeT=performance.now();if(performance.now()-cpuTakeT>900){cpuTakeT=0;placeAtSpot(1,-1);}return;}
  if(S.mode==='tutorial'&&(TUT[DR.step].wait==='next'||TUT[DR.step].wait==='end'))return;
  if(DR.noBlocks&&S.running&&!S.paused&&!sim.running&&S.phase==='defend'&&S.active===cpuTeam&&(S.mode==='practice'||S.mode==='tutorial')){skipDefend();return;}
  if(!(S.mode==='cpu'||S.mode==='practice'||S.mode==='tutorial')||!S.running||S.paused||sim.running||!(S.phase==='attack'||S.phase==='defend')||S.active!==cpuTeam){if(cpuPlan&&cpuPlan.seq!==S.seq)cpuPlan=null;return;}
  if(!cpuPlan||cpuPlan.seq!==S.seq){
    if(S.mode==='cpu'&&S.bar[cpuTeam]>=BAR_MAX&&momentOk(cpuTeam)&&!inAttArea(cpuTeam,ball.x)&&(cpuStyle(cpuTeam).moment>=1||Math.random()<cpuStyle(cpuTeam).moment)){activateMoment(cpuTeam);return;}
    cpuPlan=S.phase==='attack'?cpuAttack(cpuTeam):cpuDefend(cpuTeam);
    // no clean pass on: call the Positional Flick (once per possession) and line one figure up first
    {const st=cpuStyle(cpuTeam),use=(st.position!=null?st.position:0.35)*(cpuPlan.poor?1:0.33);
      if(S.mode==='cpu'&&S.phase==='attack'&&posCallOk(cpuTeam)&&!inAttArea(cpuTeam,ball.x)&&Math.random()<use){cpuPlan=null;callPositional(cpuTeam);return;}}cpuPlan.seq=S.seq;cpuPlan.t=0;cpuPlan.k0=keepers[cpuTeam].z;
  }
  if(cpuPlan.done)return;
  cpuPlan.t+=dt;
  if(cpuPlan.kz!=null){const k=keepers[cpuTeam];k.z=k.target=lerp(cpuPlan.k0,cpuPlan.kz,clamp(cpuPlan.t/0.8,0,1));}
  if(cpuPlan.fig!=null){sel=cpuPlan.fig;const k=clamp((cpuPlan.t-0.45)/0.75,0,1);aimShow=k>0?{fig:cpuPlan.fig,dx:cpuPlan.dx,dz:cpuPlan.dz,p:cpuPlan.p*k,snap:false}:null;}
  if(cpuPlan.t>1.45){cpuPlan.done=true;aimShow=null;if(cpuPlan.fig==null)skipDefend();else startFlick(cpuPlan.fig,cpuPlan.dx,cpuPlan.dz,cpuPlan.p,S.phase,cpuPlan.p<=SOFT);}
}

