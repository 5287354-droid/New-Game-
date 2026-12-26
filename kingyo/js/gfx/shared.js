// 水の班と生き物の班のあいだの取り決め。ここは総監督が持つ。
//
// 座標: x -4..4(右+)、z -6.5..6.5(手前+)、y 水面 0・底 FLOOR_Y
// 生き物の向き h: 進む向き = (sin h, cos h) を (x, z) に。モデルの前は +Z、group.rotation.y = h
//
// 生き物: makeCreature(kind, theme, { seed, size }) が返す物
//   .group   THREE.Group  呼ぶ側が position / rotation.y を決める
//   .shadow  THREE.Object3D  呼ぶ側が同じ scene に足す。update() が group に合わせて底へ落とす
//   .update(dt, { speed, turn, alert })  speed は単位/秒、turn はラジアン/秒、alert は 0..1
//   .dispose()
//
// SHARED は全部のシェーダーが同じ物を指す uniforms。毎フレーム水の班が time を進める。
export const FLOOR_Y = -2;
export const SHARED = { uTime: { value: 0 }, uFloorY: { value: FLOOR_Y } };

// 底と魚の背に落ちる光の網。p は世界の xz、戻り値 0..1 くらい
export const CAUSTIC_GLSL = /* glsl */`
float causticLayer(vec2 p, float t){
  // 2 枚の動くボロノイの境目を重ねて、細い光の網を作る
  vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g = vec2(float(x),float(y));
    vec2 o = fract(sin(vec2(dot(i+g,vec2(127.1,311.7)),dot(i+g,vec2(269.5,183.3))))*43758.5453);
    o = 0.5 + 0.42*sin(t + 6.2831*o);
    float d = length(g + o - f);
    if(d < a){ b = a; a = d; } else if(d < b){ b = d; }
  }
  return 1.0 - smoothstep(0.0, 0.34, b - a);
}
float caustic(vec2 p, float t, float scale, float sharp){
  vec2 w = 0.22*vec2(sin(p.y*1.3+t*0.9), cos(p.x*1.1-t*0.7));
  float c = causticLayer((p+w)*scale*2.2, t) * 0.6 + causticLayer((p-w)*scale*3.1+7.3, -t*1.2) * 0.4;
  return pow(clamp(c,0.0,1.0), sharp) * 1.8;
}
`;
