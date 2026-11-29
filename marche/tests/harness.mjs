// 共通テストの道具: import { test, eq, ok, near } from './harness.mjs'
export const TESTS = [];
export const test = (name, fn) => TESTS.push({ name, fn });
const fmt = v => JSON.stringify(v);
export const ok = (c, msg = '') => { if (!c) throw new Error('ok 失敗 ' + msg); };
export const eq = (a, b, msg = '') => { if (fmt(a) !== fmt(b)) throw new Error(`eq 失敗 ${msg}: ${fmt(a)} !== ${fmt(b)}`); };
export const near = (a, b, tol = 1e-6, msg = '') => { if (Math.abs(a - b) > tol) throw new Error(`near 失敗 ${msg}: ${a} vs ${b}`); };
