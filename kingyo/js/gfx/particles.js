// 水の上の小さな物を 1 描画でまとめる: 笹の葉・短冊・ほたる・紙吹雪・金の粉・紙片・葉の輪
import * as THREE from '../../vendor/three.min.js';
import { VENUE_GLSL } from './venue.js';

export const P = { SASA: 0, TANZAKU: 1, GLOW: 2, CONFETTI: 3, STAR: 4, SHARD: 5, LEAF: 6, RING: 7, BLOT: 8 };
const N = 320;

export function createParticles(shared, venue) {
  const quad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const aPos = attr('iPos', 3), aBox = attr('iBox', 4), aCol = attr('iCol', 3), aMeta = attr('iMeta', 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...venue.uniforms, uTime: shared.uTime },
    vertexShader: /* glsl */`
      attribute vec3 iPos, iCol; attribute vec4 iBox; attribute vec2 iMeta;   // iBox: 幅, 長さ, 回転, 濃さ / iMeta: 形, 場(-1 はどこでも)
      varying vec2 vUv; varying vec3 vCol, vW; varying float vA; flat varying int vShape, vOnly;
      void main(){
        float c = cos(iBox.z), s = sin(iBox.z);
        vec2 q = position.xy*iBox.xy;
        vec3 w = iPos + vec3(c*q.x - s*q.y, 0.0, s*q.x + c*q.y);
        vUv = position.xy; vCol = iCol; vA = iBox.w; vW = w; vShape = int(iMeta.x+0.5); vOnly = int(floor(iMeta.y+0.5));
        gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv; varying vec3 vCol, vW; varying float vA; flat varying int vShape, vOnly;
      ${VENUE_GLSL}
      void main(){
        if(vOnly >= 0 && venueAt(vW.xz, uTime) != vOnly) discard;
        vec2 p = vUv; float a = 0.0; vec3 c = vCol; float add = 0.0;
        float aa = fwidth(p.x) + 0.001;
        if(vShape == 0){           // 笹の葉
          float w = (1.0 - p.y*p.y)*(0.85 - 0.35*p.y);
          a = smoothstep(0.0, aa*1.5, w - abs(p.x));
          c *= 0.75 + 0.45*step(0.0, p.x);
          c += vec3(0.25,0.35,0.08)*exp(-pow(p.x*14.0,2.0));
          c *= 0.9 + 0.15*sin(abs(p.x)*9.0 - p.y*26.0);
        } else if(vShape == 1){    // 短冊
          a = step(abs(p.x), 0.96)*step(abs(p.y), 0.98);
          float ink = step(abs(p.x - 0.10*sin(p.y*11.0)), 0.13)*step(abs(p.y+0.08), 0.62)*step(0.0, sin(p.y*17.0)+0.55);
          c = mix(c, vec3(0.03,0.02,0.02), ink);
          c = mix(c, vec3(0.9,0.65,0.2), step(0.80, abs(p.y)));
        } else if(vShape == 2){    // 光の点
          float d = length(p); a = 0.0; add = exp(-d*d*9.0)*1.4 + exp(-d*d*80.0)*2.5;
          add *= smoothstep(1.0, 0.7, d);
        } else if(vShape == 3){    // 紙吹雪
          a = step(abs(p.x), 0.9)*step(abs(p.y), 0.9); c *= 0.8 + 0.4*p.x;
        } else if(vShape == 4){    // きらめき
          add = (exp(-abs(p.x)*16.0)*exp(-abs(p.y)*3.5) + exp(-abs(p.y)*16.0)*exp(-abs(p.x)*3.5))*1.6;
          add *= max(1.0 - length(p), 0.0)*1.8;
        } else if(vShape == 5){    // 紙片
          float e = abs(p.x) + abs(p.y)*0.8 + 0.22*sin(p.x*13.0)*sin(p.y*11.0);
          a = 1.0 - smoothstep(0.80, 0.86, e); c *= 0.85 + 0.2*p.y; c = mix(c, vec3(1.0), smoothstep(0.62,0.80,e));
        } else if(vShape == 7){    // ひろがる輪
          float d = length(p); add = (exp(-pow((d - 0.86)/0.055, 2.0)) + 0.22*exp(-pow((d - 0.78)/0.17, 2.0)))*step(d, 1.0);
        } else if(vShape == 8){    // ぼんやりした丸(墨・餌・玉)
          a = 1.0 - smoothstep(0.35, 1.0, length(p));
        } else {                   // 丸い葉(切れ込みつき)
          float d = length(p); float an = atan(p.y, p.x);
          a = (1.0 - smoothstep(0.94-aa, 0.94+aa, d)) * step(0.22, abs(an - 1.57) + max(0.25-d, 0.0));
          c *= 0.7 + 0.5*d + 0.25*pow(abs(cos(an*7.0)), 12.0);
        }
        a *= vA;
        if(a + add*vA < 0.004) discard;
        gl_FragColor = vec4(c*a + vCol*add*vA, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 18;
  const list = [];
  const col = new THREE.Color();
  return {
    mesh,
    /** o: {shape,x,y,z,vx,vy,vz,sx,sy,rot,vr,color,alpha,life,delay,only,group,gravity,drag,float,wrap,sway,blink} */
    add(o) {
      if (list.length >= N) { const i = list.findIndex((p) => p.life !== Infinity); if (i < 0) return null; list.splice(i, 1); }
      col.set(o.color ?? 0xffffff);
      const p = { y: 0.05, vx: 0, vy: 0, vz: 0, sx: 0.1, sy: 0.1, rot: 0, vr: 0, alpha: 1, life: Infinity, delay: 0, only: -1, age: 0, seed: Math.random() * 100, ...o, r: col.r, g: col.g, b: col.b };
      list.push(p); return p;
    },
    clear(group) { for (let i = list.length - 1; i >= 0; i--) if (list[i].group === group) list.splice(i, 1); },
    fadeOut(group, sec = 0.6) { for (const p of list) if (p.group === group && p.life === Infinity) { p.life = p.age + sec; p.group = null; } },
    update(dt) {
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        if (p.delay > 0) { p.delay -= dt; continue; }
        p.age += dt;
        if (p.age >= p.life) { list.splice(i, 1); continue; }
        if (p.gravity) { p.vy -= p.gravity * dt; if (p.y <= 0.04 && p.vy < 0) { p.y = 0.04; p.vy = 0; p.vx *= 0.9; p.vz *= 0.9; p.vr *= 0.9; } }
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; if (p.gravity) p.vy *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
        if (p.grow) { p.sx += p.grow * dt; p.sy += p.grow * dt; }
        if (p.wrap) { if (p.x < -3.8) p.x += 7.6; if (p.x > 3.8) p.x -= 7.6; if (p.z < -6.2) p.z += 12.4; if (p.z > 6.2) p.z -= 12.4; }
        let x = p.x, z = p.z, alpha = p.alpha;
        if (p.sway) { x += Math.sin(p.age * 0.7 + p.seed) * p.sway; z += Math.cos(p.age * 0.9 + p.seed * 1.7) * p.sway; }
        if (p.blink) alpha *= Math.max(0, 0.45 + 0.75 * Math.sin(p.age * p.blink + p.seed));
        alpha *= Math.min(1, p.age * 4) * (p.life === Infinity ? 1 : Math.min(1, (p.life - p.age) * 3));
        aPos.array.set([x, p.y, z], n * 3); aBox.array.set([p.sx, p.sy, p.rot, alpha], n * 4);
        aCol.array.set([p.r, p.g, p.b], n * 3); aMeta.array.set([p.shape, p.only], n * 2);
        n++;
      }
      geo.instanceCount = n; mesh.visible = n > 0;
      for (const a of [aPos, aBox, aCol, aMeta]) a.needsUpdate = true;
    },
    dispose() { geo.dispose(); quad.dispose(); mat.dispose(); },
  };
}
