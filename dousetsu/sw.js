/* 同接勇者 オフライン用 Service Worker。
 * 守ること(ミチクサ鉄道のルート sw.js が他フォルダを上書きした事故を繰り返さない):
 *  - 受け持つのは dousetsu/ だけ。範囲(scope)は SW の置き場所 = dousetsu/ で、fetch でも範囲外の URL には respondWith しない
 *  - キャッシュ名は必ず 'dousetsu-' で始める。古い版を消すときも 'dousetsu-' で始まるものだけ(他のアプリのキャッシュは触らない)
 *  - 版(VERSION)は中身のハッシュ。tools/build_sw.mjs が下の生成部分を作る(手で書きかえない)
 * 更新:新しい版の sw.js が見つかると install で先読み → waiting で待つ。いまのページは古い版のまま動き、
 *       アプリを閉じて開き直した「次の起動」で activate して切り替わる(遊んでいる最中に素材が入れかわらない)。
 *       ただし index/css/js は「ネット優先」なので、オンラインなら次の起動で必ず最新が読まれる。 */
/*GEN-BEGIN*/
const VERSION = '7fc29f97a25b';
const CORE = ["assets/swap/index.json","index.html","js/assets.js","js/audio.js","js/battle.js","js/chapters.js","js/comments.js","js/core.js","js/data/atlas.js","js/data/ch1/enemies.js","js/data/ch1/equip.js","js/data/ch1/flow.js","js/data/ch1/index.js","js/data/ch1/items.js","js/data/ch1/kikaku.js","js/data/ch1/maps.js","js/data/ch1/odai.js","js/data/ch1/story.js","js/data/enemyart.js","js/data/templates.js","js/flame.js","js/live.js","js/main.js","js/mapkit.js","js/maps.js","js/odai.js","js/params.js","js/registry.js","js/render.js","js/rng.js","js/save.js","js/settle.js","js/solver.js","js/ui.js","style.css"];
const ASSETS = ["assets/maou/maou_game_battle01.ogg","assets/maou/maou_game_boss01.ogg","assets/maou/maou_game_dangeon01.ogg","assets/maou/maou_game_field01.ogg","assets/maou/maou_game_village01.ogg","assets/na/Actor/Animal/Frog/SpriteSheet.png","assets/na/Actor/Boss/GiantFrog/Faceset.png","assets/na/Actor/Boss/GiantSlime/Faceset.png","assets/na/Actor/Boss/GiantSlime/Idle.png","assets/na/Actor/Character/Boy/Faceset.png","assets/na/Actor/Character/Boy/SpriteSheet.png","assets/na/Actor/Character/Child/Faceset.png","assets/na/Actor/Character/Child/SpriteSheet.png","assets/na/Actor/Character/Inspector/Faceset.png","assets/na/Actor/Character/Inspector/SpriteSheet.png","assets/na/Actor/Character/Monk/Faceset.png","assets/na/Actor/Character/Monk/SpriteSheet.png","assets/na/Actor/Character/Noble/Faceset.png","assets/na/Actor/Character/Noble/SpriteSheet.png","assets/na/Actor/Character/OldMan2/Faceset.png","assets/na/Actor/Character/OldMan2/SpriteSheet.png","assets/na/Actor/Character/OldWoman/Faceset.png","assets/na/Actor/Character/OldWoman/SpriteSheet.png","assets/na/Actor/Character/Pig/SpriteSheet.png","assets/na/Actor/Character/Spirit/Faceset.png","assets/na/Actor/Character/Spirit/SpriteSheet.png","assets/na/Actor/Character/Villager/Faceset.png","assets/na/Actor/Character/Villager/SpriteSheet.png","assets/na/Actor/Character/Villager2/Faceset.png","assets/na/Actor/Character/Villager2/SpriteSheet.png","assets/na/Actor/Character/Villager3/Faceset.png","assets/na/Actor/Character/Villager3/SpriteSheet.png","assets/na/Actor/Character/Villager4/Faceset.png","assets/na/Actor/Character/Villager4/SpriteSheet.png","assets/na/Actor/Character/Woman/Faceset.png","assets/na/Actor/Character/Woman/SpriteSheet.png","assets/na/Actor/Monster/BlueBat/Faceset.png","assets/na/Actor/Monster/BlueBat/SpriteSheet.png","assets/na/Actor/Monster/Mushroom/Faceset.png","assets/na/Actor/Monster/Mushroom/mushroom.png","assets/na/Actor/Monster/Owl2/Faceset.png","assets/na/Actor/Monster/Owl2/Owl2.png","assets/na/Actor/Monster/Racoon/Faceset.png","assets/na/Actor/Monster/Racoon/SpriteSheet.png","assets/na/Actor/Monster/Reptile2/Faceset.png","assets/na/Actor/Monster/Reptile2/Reptile2.png","assets/na/Actor/Monster/Skull/Faceset.png","assets/na/Actor/Monster/Skull/SpriteSheet.png","assets/na/Actor/Monster/Slime3/Faceset.png","assets/na/Actor/Monster/Slime3/Slime3.png","assets/na/Audio/Jingles/GameOver.wav","assets/na/Audio/Jingles/LevelUp1.wav","assets/na/Audio/Jingles/Secret1.wav","assets/na/Audio/Jingles/Success1.wav","assets/na/Audio/Musics/1 - Adventure Begin.ogg","assets/na/Audio/Musics/10 - Dark Castle.ogg","assets/na/Audio/Musics/27 - Chill.ogg","assets/na/Audio/Musics/38 - Intro.ogg","assets/na/Audio/Musics/4 - Village.ogg","assets/na/Audio/Sounds/Alert/Alert.wav","assets/na/Audio/Sounds/Alert/Alert3.wav","assets/na/Audio/Sounds/Bonus/Bonus.wav","assets/na/Audio/Sounds/Bonus/Coin.wav","assets/na/Audio/Sounds/Bonus/Gold1.wav","assets/na/Audio/Sounds/Bonus/PowerUp1.wav","assets/na/Audio/Sounds/Elemental/Explosion.wav","assets/na/Audio/Sounds/Elemental/Fire.wav","assets/na/Audio/Sounds/Hit & Impact/Hit1.wav","assets/na/Audio/Sounds/Hit & Impact/Hit5.wav","assets/na/Audio/Sounds/Hit & Impact/Impact.wav","assets/na/Audio/Sounds/Jump & Bounce/Bounce.wav","assets/na/Audio/Sounds/Magic & Skill/Heal.wav","assets/na/Audio/Sounds/Magic & Skill/Magic1.wav","assets/na/Audio/Sounds/Menu/Accept.wav","assets/na/Audio/Sounds/Menu/Cancel.wav","assets/na/Audio/Sounds/Menu/Move1.wav","assets/na/Backgrounds/Animated/Waterfall/BottomSheet16x16.png","assets/na/Backgrounds/Animated/Waterfall/MiddleSheet16x16.png","assets/na/Backgrounds/Animated/Waterfall/TopSheet16x16.png","assets/na/Backgrounds/Tilesets/Interior/TilesetInteriorFloor.png","assets/na/Backgrounds/Tilesets/Interior/TilesetWallSimple.png","assets/na/Backgrounds/Tilesets/TilesetDungeon.png","assets/na/Backgrounds/Tilesets/TilesetElement.png","assets/na/Backgrounds/Tilesets/TilesetFloor.png","assets/na/Backgrounds/Tilesets/TilesetHouse.png","assets/na/Backgrounds/Tilesets/TilesetNature.png","assets/na/Backgrounds/Tilesets/TilesetWater.png","assets/na/Backgrounds/Tilesets/tileset_bed.png","assets/na/Backgrounds/Tilesets/tileset_camp.png","assets/na/FX/Attack/Cut/SpriteSheet.png","assets/na/FX/Elemental/Flam/SpriteSheet.png","assets/na/FX/Magic/Spark/SpriteSheet.png","assets/na/Ui/Arrow.png","assets/na/Ui/Dialog/DialogBox.png","assets/na/Ui/Dialog/FacesetBox.png","assets/na/Ui/Emote/emote21.png","assets/na/Ui/Emote/emote22.png","assets/na/Ui/Emote/emote23.png","assets/na/Ui/Font/font24x30.png","assets/swap/enjo_bat/Faceset.png","assets/swap/enjo_bat/SpriteSheet.png","assets/swap/kosan_ghost/Faceset.png","assets/swap/kosan_ghost/SpriteSheet.png","assets/swap/osusume_god/Faceset.png","assets/swap/osusume_god/Hit.png","assets/swap/osusume_god/Idle.png","assets/swap/osusume_god/Sprite.png","assets/swap/osusume_god/Walk.png","assets/swap/romsen_king/Faceset.png","assets/swap/romsen_king/Slime3.png","assets/swap/sand_serpent/Body1.png","assets/swap/sand_serpent/Body2.png","assets/swap/sand_serpent/BodyEnd.png","assets/swap/sand_serpent/Faceset.png","assets/swap/sand_serpent/Head.png","assets/swap/tensai_karasu/Faceset.png","assets/swap/tensai_karasu/Owl2.png"];
/*GEN-END*/
const PREFIX = 'dousetsu-';
const CACHE = PREFIX + VERSION;
const SCOPE = new URL(self.registration ? self.registration.scope : './', self.location.href).pathname;   // 例 /dousetsu/

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE);                                                                  // これが入らなければ、この版は入れない
    await Promise.all(ASSETS.map(f => c.add(f).catch(() => { /* 素材は 1 つ欠けても入れる。実行時に取りにいく */ })));
  })());
  // skipWaiting しない:次の起動で切り替わる
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);   // 自分のものだけ消す
    await self.clients.claim();
  })());
});
const mine = u => u.origin === self.location.origin && u.pathname.startsWith(SCOPE);
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (!mine(u)) return;                                         // dousetsu/ の外は一切さわらない
  const code = r.mode === 'navigate' || /\.(html|js|css|json)$/.test(u.pathname) || u.pathname === SCOPE;
  if (code) {                                                                              // 画面と処理:ネット優先(古いまま残さない)、だめならキャッシュ
    e.respondWith((async () => {
      try { const res = await fetch(r, { cache: 'no-cache' }); if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r.mode === 'navigate' ? 'index.html' : r, cp)); } return res; }
      catch (err) { return (await caches.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? await caches.match('index.html') : null) || Response.error(); }
    })());
    return;
  }
  e.respondWith((async () => {                                                             // 絵・音:キャッシュ優先
    const hit = await caches.match(r); if (hit) return hit;
    const res = await fetch(r); if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res;
  })());
});
