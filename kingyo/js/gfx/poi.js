// ポイ。輪(半径 1)・持ち手・和紙。水面で切って、下は屈折する側・上はそのまま描く。
import * as THREE from '../../vendor/three.min.js';
import { NOISE, WORLD_VERT } from './glsl.js';
import { mergeMeshes } from './merge.js';

const col = (h) => new THREE.Color(h);
const PAPER_R = 0.95;

export function createPoi(theme, shared, color, opts = {}) {
  const STYLE = theme.style === 'real' ? 0 : theme.style === 'print' ? 1 : 2;
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const U = {
    uTime: shared.uTime, uWet: { value: 0 }, uBroken: { value: 0 }, uMoon: { value: 0 }, uSeed: { value: 3.7 },
    uColor: { value: col(color) }, uInk: { value: col(theme.ink ?? 0x1d1a1f) }, uKey: { value: col(theme.key.color) },
    uGold: { value: col(theme.fish.gold) }, uGoldL: { value: col(theme.fish.goldLight) },
    uWater: { value: col(theme.water.mid) },
  };

  const plasticFrag = /* glsl */`
    uniform float uClip, uMoon; uniform vec3 uColor, uKey, uInk, uGold; varying vec3 vW; varying vec3 vN;
    void main(){
      if(uClip > 0.5 && vW.y > 0.0) discard;
      if(uClip < -0.5 && vW.y < 0.0) discard;
      vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
      vec3 base = mix(uColor, uGold, uMoon);
      vec3 L = normalize(vec3(0.35,1.0,-0.45));
      float d = dot(N,L)*0.5+0.5;
    #if STYLE == 1
      vec3 c = base * mix(0.62, 1.0, step(0.72, d));
      c = mix(c, vec3(1.0,0.93,0.78), step(0.975, dot(N, normalize(vec3(-0.45,1.0,-0.35)))));
    #else
      vec3 c = base * (0.16 + 0.88*d*d*d);
      vec3 H = normalize(V+L);
      c += vec3(1.0,0.93,0.82) * pow(max(dot(N,H),0.0), 90.0) * 0.90;
      c += base * pow(1.0-abs(dot(N,V)), 3.0) * 0.5;
      c += uKey * pow(max(dot(N, normalize(vec3(-0.5,0.7,0.4))),0.0), 20.0)*0.2;
    #endif
      gl_FragColor = vec4(c, 1.0);
    }`;

  const paperFrag = /* glsl */`
    uniform float uTime, uWet, uBroken, uMoon, uSeed, uClip; uniform vec3 uColor, uInk, uGold, uGoldL, uWater, uKey;
    varying vec2 vP; varying vec3 vW;
    ${NOISE}
    // 破れの場。値が小さい所から穴になる
    float tearField(vec2 p){
      vec2 c = vec2(0.12, -0.08);
      vec2 q = p - c;
      float ang = atan(q.y, q.x);
      float jag = 0.30*(vnoise(vec2(ang*3.2+uSeed, 1.0))-0.5) + 0.16*(vnoise(vec2(ang*9.0, uSeed))-0.5);
      return length(q)*0.95 + jag + (fbm(p*3.3+uSeed)-0.5)*0.55 + (vnoise(p*17.0)-0.5)*0.09;
    }
    void main(){
      if(uClip > 0.5 && vW.y > 0.0) discard;
      if(uClip < -0.5 && vW.y < 0.0) discard;
      vec2 p = vP;                       // 半径 1 の中の位置
      float r = length(p);
      if(r > 1.0) discard;
      float aa = fwidth(p.x)*1.2;

      // ---- 穴 ----
      float holeEdge = 10.0;
      if(uBroken > 0.001){
        float f = tearField(p) - uBroken*1.02;
        if(f < 0.0) discard;
        holeEdge = f;
      }
      float wet = clamp(uWet, 0.0, 1.0);
      // 濡れすぎの紙には、小さなほつれ穴があく(あぶない合図)
      float pin = 10.0;
      if(wet > 0.70){
        float k = smoothstep(0.70, 1.0, wet);
        float n = fbm(p*4.6 + uSeed*2.0) + (vnoise(p*19.0)-0.5)*0.10;
        pin = (0.30 + 0.0*k) - n + (1.0-k)*0.10;
        pin = n - mix(0.20, 0.27, k);
        if(pin < 0.0) discard;
      }

      // ---- しわ ----
      vec2 wp = p + (vec2(fbm(p*2.3+1.0), fbm(p*2.3+8.0))-0.5)*0.55;
      float cr1 = 1.0 - abs(vnoise(wp*vec2(2.6,6.5) + uSeed)*2.0-1.0);
      float cr2 = 1.0 - abs(vnoise(mat2(0.6,-0.8,0.8,0.6)*wp*vec2(2.2,7.5) + 5.0)*2.0-1.0);
      float fold = pow(max(cr1, cr2), 9.0);
      float ang = atan(p.y,p.x);
      float radial = pow(1.0-abs(vnoise(vec2(ang*7.0, r*2.0))*2.0-1.0), 7.0) * smoothstep(0.35, 0.95, r);
      float wr = (fold + radial*1.0) * smoothstep(0.12, 0.85, wet);

      // ---- 濡れじみ ----
      float n = fbm(p*1.9 + uSeed) * 0.78 + fbm(p*5.5 - uSeed)*0.22;
      n += 0.10*r;                                   // ふちから染みる
      float th = 0.99 - wet*0.90;                    // 濡れるほど下がる
      float soak = smoothstep(th - 0.015, th + 0.015, n) * step(0.04, wet);
      float tide = exp(-pow((n - th)/0.022, 2.0)) * step(0.04, wet) * (1.0 - smoothstep(0.85, 1.0, wet));

      float fiber = vnoise(mat2(0.8,0.6,-0.6,0.8)*p*vec2(42.0,9.0)) * vnoise(mat2(0.3,-0.95,0.95,0.3)*p*vec2(48.0,10.0));

      vec3 dry = vec3(0.92, 0.89, 0.80) * (0.93 + 0.22*fiber);
      // 長い繊維(こうぞ)
      vec2 fp = p + 0.05*vec2(vnoise(p*7.0), vnoise(p*7.0+4.0));
      float strand = pow(1.0-abs(vnoise(mat2(0.94,0.34,-0.34,0.94)*fp*vec2(5.0,26.0))*2.0-1.0), 14.0)
                   + pow(1.0-abs(vnoise(mat2(0.26,0.97,-0.97,0.26)*fp*vec2(5.0,24.0)+9.0)*2.0-1.0), 14.0);
      dry = mix(dry, dry*0.80, clamp(strand,0.0,1.0)*0.7);
      dry *= 0.90 + 0.18*fbm(p*4.5+uSeed);
      float dryA = 0.95 - 0.14*(1.0-fiber) - 0.30*wet*wet;
    #if STYLE == 2
      dry = vec3(0.95,0.96,0.95) * (0.95 + 0.14*fiber);
    #endif
      vec3 damp = mix(uWater, vec3(0.55,0.58,0.54), 0.55) * (0.72+0.55*fiber + 0.5*strand*0.3);
      float dampA = mix(0.52, 0.30, wet);
      damp *= 1.0 - 0.25*smoothstep(0.6,0.95,wet)*smoothstep(0.35,0.7,fbm(p*3.1+uSeed+3.0));
      vec3 c = mix(dry, damp, soak);
      float a = mix(dryA, dampA, soak);
      // しみの縁は濃い線になる
      c = mix(c, vec3(0.20,0.19,0.15), tide*0.70);
      a = max(a, tide*0.66);
      // しわは光と影の筋
      float side = vnoise(wp*8.0+2.0);
      c = mix(c, side > 0.5 ? vec3(1.0,0.99,0.94) : vec3(0.20,0.24,0.26), clamp(wr*1.1,0.0,1.0)*0.85);
      a = max(a, wr*0.78);
      // 輪に貼った所は白く残る
      float glue = smoothstep(0.86, 0.95, r/1.0);
      c = mix(c, dry*0.92, glue*0.55); a = max(a, glue*0.55);
    #if STYLE == 1
      c *= vec3(0.99,0.97,0.91);
      float edgeInk = exp(-pow((n-th)/0.012, 2.0)) * step(0.04,wet) * (1.0-smoothstep(0.85,1.0,wet));
      c = mix(c, uInk, edgeInk*0.6); a = max(a, edgeInk*0.7);
    #endif

      // ほつれ穴と破れ目の線
      if(pin < 0.05){ float e = 1.0 - smoothstep(0.004, 0.014, pin); c = mix(c, vec3(0.97,0.95,0.88), e); a = max(a, e*0.95);
        float e2 = 1.0-smoothstep(0.014, 0.030, abs(pin-0.022)); c = mix(c, uInk, e2*0.35); }
      if(uBroken > 0.001){
        // 破れの筋
        float crack = pow(1.0-abs(vnoise(vec2(ang*5.0 + vnoise(p*6.0)*1.5, uSeed+2.0))*2.0-1.0), 24.0);
        crack *= 1.0 - smoothstep(0.0, 0.42*uBroken, holeEdge);
        c = mix(c, uInk, crack*0.85); a = max(a, crack*0.9);
        float curl = 1.0 - smoothstep(0.045, 0.075, holeEdge);      // めくれた白い端
        float shade = exp(-pow((holeEdge-0.095)/0.03, 2.0));
        c = mix(c, vec3(1.0,0.98,0.92), curl); a = max(a, curl*0.97);
        c = mix(c, vec3(0.22,0.22,0.20), shade*0.55); a = max(a, shade*0.6);
        c = mix(c, uInk, (1.0-smoothstep(0.006,0.018,holeEdge))*0.6);
      }
      // ---- 満月の金紙 ----
      if(uMoon > 0.001){
        float sh = 0.5+0.5*sin((p.x*0.7+p.y)*5.0 - uTime*2.2);
        vec3 g = mix(uGold, uGoldL, pow(sh,3.0)*0.8 + 0.25*fiber);
        float md = 1.0 - smoothstep(0.40-aa, 0.40+aa, r);
        g = mix(g, vec3(1.15,1.08,0.78), md*(0.65+0.35*fbm(p*5.0)));
        float rays = pow(0.5+0.5*cos(ang*12.0 + uTime*0.6), 8.0) * smoothstep(0.45,0.6,r)*(1.0-smoothstep(0.8,0.93,r));
        g += uGoldL*rays*0.45;
        float spark = step(0.985, vnoise(p*26.0 + floor(uTime*5.0)*7.3)*1.0);
        g += vec3(0.8)*spark;
        c = mix(c, g, uMoon); a = mix(a, 0.93, uMoon);
      }
    #if STYLE == 0
      // 夜の灯り。左上が暖かい
      c *= mix(vec3(0.60,0.63,0.68), vec3(0.88,0.81,0.70), clamp(0.55 - p.y*0.35 + p.x*0.15, 0.0, 1.0));
      c *= mix(1.0, 1.25, uMoon);
    #endif
      if(uClip > 0.5){ c = mix(c, uWater, 0.07); }
      gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
    }`;

  const paperVert = /* glsl */`
    uniform float uWet; varying vec2 vP; varying vec3 vW;
    void main(){
      vP = position.xz / ${PAPER_R.toFixed(2)};
      vec3 q = position; float r = length(vP);
      q.y -= (1.0 - r*r) * 0.10 * uWet;        // 濡れるとたわむ
      vec4 w = modelMatrix * vec4(q,1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;

  const torus = keep(new THREE.TorusGeometry(1.0, 0.062, 14, 80)); torus.rotateX(Math.PI / 2);
  const inner = keep(new THREE.TorusGeometry(0.952, 0.018, 8, 80)); inner.rotateX(Math.PI / 2);
  // 持ち手: 輪から手前へ、少し持ち上がる平たい柄
  const hs = new THREE.Shape();
  hs.moveTo(-0.40, 0.93); hs.quadraticCurveTo(-0.11, 1.12, -0.095, 1.55);
  hs.bezierCurveTo(-0.09, 2.1, -0.17, 2.5, -0.165, 2.88); hs.quadraticCurveTo(-0.15, 3.08, 0, 3.08);
  hs.quadraticCurveTo(0.15, 3.08, 0.165, 2.88); hs.bezierCurveTo(0.17, 2.5, 0.09, 2.1, 0.095, 1.55);
  hs.quadraticCurveTo(0.11, 1.12, 0.40, 0.93); hs.quadraticCurveTo(0, 1.10, -0.40, 0.93);
  const hole = new THREE.Path();
  hole.moveTo(0, 1.10); hole.quadraticCurveTo(0.06, 1.14, 0, 1.30); hole.quadraticCurveTo(-0.06, 1.14, 0, 1.10);
  hs.holes.push(hole);
  const handle = keep(new THREE.ExtrudeGeometry(hs, { depth: 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 12 }));
  handle.rotateX(Math.PI / 2);                     // shape の y → +z
  {
    const a = handle.attributes.position;
    for (let i = 0; i < a.count; i++) { const z = a.getZ(i); a.setY(i, a.getY(i) + Math.max(0, z - 1.0) * 0.30 + 0.035); }
    handle.computeVertexNormals();
  }
  const paper = keep(new THREE.RingGeometry(0.0001, PAPER_R, 48, 8)); paper.rotateX(-Math.PI / 2);

  const build = (clip) => {
    const uClip = { value: clip };
    const plastic = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip }, defines: { STYLE }, vertexShader: WORLD_VERT, fragmentShader: plasticFrag }));
    const pm = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip }, defines: { STYLE }, vertexShader: paperVert, fragmentShader: paperFrag, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
    const g = new THREE.Group();
    const pmesh = new THREE.Mesh(paper, pm); pmesh.renderOrder = 5;
    g.add(pmesh, new THREE.Mesh(torus, plastic), new THREE.Mesh(inner, plastic), new THREE.Mesh(handle, plastic));
    if (STYLE === 1) {
      const hm = keep(new THREE.ShaderMaterial({
        uniforms: { ...U, uClip }, side: THREE.BackSide,
        vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position + normal*0.032, 1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `uniform float uClip; uniform vec3 uInk; varying vec3 vW; void main(){ if(uClip>0.5&&vW.y>0.0) discard; if(uClip<-0.5&&vW.y<0.0) discard; gl_FragColor=vec4(uInk,1.0); }`,
      }));
      g.add(new THREE.Mesh(torus, hm), new THREE.Mesh(handle, hm));
    }
    return g;
  };
  const under = build(1), top = build(-1);
  if (opts.hand) {                                   // 客の手と袖(持ち手の端をにぎる)
    const skin = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip: { value: -1 }, uColor: { value: col(0xc98a68) }, uMoon: { value: 0 } }, defines: { STYLE }, vertexShader: WORLD_VERT, fragmentShader: plasticFrag }));
    const cloth = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip: { value: -1 }, uColor: { value: col(color).multiplyScalar(0.35) }, uMoon: { value: 0 } }, defines: { STYLE }, vertexShader: WORLD_VERT, fragmentShader: plasticFrag }));
    const cap = keep(new THREE.CapsuleGeometry(0.13, 0.36, 4, 10));
    const hand = [];
    const put = (m, x, y, z, rx, rz, sx = 1, sy = 1, sz = 1) => { const e = new THREE.Mesh(cap, m); e.position.set(x, y, z); e.rotation.set(rx, 0, rz); e.scale.set(sx, sy, sz); hand.push(e); top.add(e); };
    // 画面の幅に手が入るように、客の柄は半分の長さにする
    for (const e of top.children) if (e.geometry === handle) { e.scale.z = 0.5; e.position.z = 0.465; }
    for (const e of under.children) if (e.geometry === handle) { e.scale.z = 0.5; e.position.z = 0.465; }
    put(skin, 0.02, 0.32, 1.98, 1.42, 0, 2.2, 0.9, 1.4);                    // 甲
    for (let i = 0; i < 3; i++) put(skin, -0.16, 0.36 - i * 0.02, 1.62 + i * 0.23, 0, 1.45, 0.85, 0.9, 0.85);   // 指
    put(skin, 0.20, 0.36, 1.66, 1.2, -0.45, 0.95, 0.85, 0.95);              // 親指
    put(cloth, 0.16, 0.36, 2.78, 1.52, -0.12, 2.6, 1.7, 2.0);               // 袖
    mergeMeshes(top, hand, keep);
  }

  const state = { x: 0, z: 2, depth: 0, wet: 0, tilt: 0, broken: 0, moon: 0, yaw: 0, visible: true };
  const apply = () => {
    const y = 0.85 - state.depth * 1.3;
    for (const g of [under, top]) {
      g.position.set(state.x, y, state.z);
      g.scale.setScalar(1 + Math.max(0, y) * 0.09);   // 持ち上げると少し大きく
      g.rotation.set(-state.tilt * 0.5, state.yaw, state.tilt * 0.22, 'YXZ');
      g.visible = state.visible;
    }
    U.uWet.value = state.wet; U.uBroken.value = state.broken; U.uMoon.value = state.moon;
    under.visible = state.visible && y < 1.0;
  };
  apply();
  return {
    under, top, state,
    get y() { return 0.85 - state.depth * 1.3; },
    set(o) { Object.assign(state, o); apply(); },
    reseed(s) { U.uSeed.value = s; },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}
