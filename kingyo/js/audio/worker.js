// 音を裏で作る(画面を止めないため)。使えない環境では audio.js が自分で作る
import { renderSfx } from './sfx.js';
import { renderLoop } from './ambience.js';
import { renderNote } from './music.js';

onmessage = (e) => {
  const { kind, key, args } = e.data;
  try {
    const data = kind === 'sfx' ? renderSfx(...args) : kind === 'loop' ? renderLoop(...args) : renderNote(...args);
    postMessage({ kind, key, data }, [data.buffer]);
  } catch { postMessage({ kind, key, data: null }); }
};
