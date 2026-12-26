// 水と場の班の共通 GLSL。色はすべて線形で出し、最後の post.js だけが sRGB にする。
export const NOISE = /* glsl */`
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.1,9.3); a*=0.5; } return s; }
`;
// いつもあるゆるい波。戻り値 (高さ, d/dx, d/dz)
export const SWELL = /* glsl */`
vec3 swellWave(vec2 p, float t, vec2 dir, float k, float w, float a){
  float ph = dot(p,dir)*k + t*w;
  return vec3(a*sin(ph), a*k*cos(ph)*dir.x, a*k*cos(ph)*dir.y);
}
vec3 swell(vec2 p, float t){
  vec2 q = p + 0.35*vec2(sin(p.y*0.9+t*0.31), sin(p.x*1.1-t*0.27));
  return swellWave(q,t,vec2(0.80,0.60),1.7, 1.10,0.0100)
       + swellWave(q,t,vec2(-0.55,0.83),2.6,1.55,0.0060)
       + swellWave(q,t,vec2(0.20,-0.98),4.3,2.10,0.0028)
       + swellWave(q,t,vec2(-0.93,-0.36),6.9,2.90,0.0012);
}
`;
export const WORLD_VERT = /* glsl */`
varying vec3 vW; varying vec3 vN;
void main(){
  vec4 w = modelMatrix * vec4(position,1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
