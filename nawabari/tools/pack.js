// tools/raw/*.txt(gen.js の出力)を、章ごとの15面と「はてなし」用に分けて js/puzzles.js に書く。1問ずつ答えの数と解けることも確かめる
const fs = require('fs'), E = require('../js/engine.js'), dir = process.argv[2], rd = k => fs.readdirSync(dir).filter(f => f.startsWith(k + '_') && f.endsWith('.txt')).flatMap(f => fs.readFileSync(dir + '/' + f, 'utf8').trim().split('\n'));
const sc = s => +s.split('|')[6], out = {};
const all8 = s => { const p = E.unpack(s); return [0, 1, 2, 3, 4, 5, 6, 7].every(t => E.solve(E.turn(p, t)).ok); };
const split = (list, m) => { list = [...new Set(list)].filter(all8).sort((a, b) => sc(a) - sc(b)); const st = Array.from({ length: m }, (_, i) => list[Math.round(i * (list.length - 1) / (m - 1))]); return [st, list.filter(x => !st.includes(x))]; };
for (const c of ['c1', 'c2', 'c3', 'c4', 'c5']) { const [stage, free] = split(rd(c), 15); out[c] = { stage, free }; }
const six = ['c6a', 'c6b', 'c6c'].map(k => split(rd(k), 5)); out.c6 = { stage: [0, 1, 2, 3, 4].flatMap(i => six.map(s => s[0][i])), free: six.flatMap(s => s[1]) };
fs.writeFileSync(__dirname + '/../js/puzzles.js', '/* 自動で作られたファイル(tools/gen.js → tools/pack.js)。大きさ|匹数|なわばり|答え|足あと|霧|むずかしさ */\nwindow.PUZZLES = ' + JSON.stringify(out, null, 0).replace(/","/g, '",\n"') + ';\n');
for (const c in out) console.log(c, out[c].stage.length, out[c].free.length, out[c].stage.map(sc).join(' '));
