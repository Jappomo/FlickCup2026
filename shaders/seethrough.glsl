// Dither: the threshold a pixel's mask must pass to be dropped (Bayer 4x4, 0..1).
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
