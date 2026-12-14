#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ihatov x リンドウ スペキュロス型 生成スクリプト (SPEC.md v1)

    python3 make_mold.py            # すべて作る (out/ に出力)
    python3 make_mold.py --art      # 高さ地図とプレビューだけ (速い)

数値は下の PARAMS を変えれば作り直せる。座標は mm、クッキーを真上から見た向き
(x=右, y=上)。スタンプはそれを左右反転して作る。
"""
import os, sys, json, math, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from scipy.interpolate import splprep, splev
import shapely
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')

# ----------------------------------------------------------------------------
# パラメータ (SPEC.md の数値)
# ----------------------------------------------------------------------------
PARAMS = dict(
    # クッキー外形
    diameter=50.0,          # 山の先の直径
    lobes=18,               # 山の数
    valley_depth=1.5,       # 谷の深さ
    valley_fillet=0.8,      # 谷の角の丸め R
    dough=5.0,              # 生地の厚さ
    # 模様
    D=1.5,                  # 模様の深さ (ふち・文字の高さ)
    rim_w=2.0,              # 外周のふち幅
    h_dot=0.8, dot_d=1.2,   # 点
    h_frame=1.0,            # 文字枠
    h_petal=1.25, h_stamen=1.5, h_bud=1.3, h_leaf=1.0, h_vine=0.7, h_star=0.8,
    groove=0.3,             # 花びら・葉の筋の深さ
    text='Ihatov', text_w=34.5, text_min_w=1.0, text_tracks=(0.9, 0.9, 0.9, 0.9, 0.9),   # 字間 (mm)
    font=os.path.join(HERE, 'fonts', 'Arvo-Bold.ttf'),   # Arvo Bold (SIL OFL), fonts/OFL.txt
    draft_deg=15.0,         # 抜き勾配 (垂直から)  -- 規則 (検査のしきい値)
    draft_design=15.0,      # 設計に使う勾配 (SPEC: h = min(H, d/tan15°))
    blur_mm=0.15,           # 角を丸めるぼかし
    px_per_mm=40,
    # 型
    clearance=0.30,         # スタンプ外形を抜き型内側より半径で小さく
    cutter_h=18.0, cutter_wall_root=2.0, cutter_wall_tip=0.8, cutter_chamfer_len=6.0,
    cutter_flange_w=4.0, cutter_flange_t=2.5,
    stamp_flange_t=3.0, stamp_flange_r=29.0,    # つば(円)
    stamp_ground_from_flange=14.5,              # つばの下面から地の面
    shim_t=0.5,
    knob_d=26.0, peg=7.0, peg_depth=6.0, peg_gap=0.15,
    vent_d=1.2, vent_n=(6, 10),
    grid_mm=0.05,           # メッシュ間隔
    max_stl_mb=60.0,
    simplify_tol=0.001,     # manifold の simplify: 面の誤差の上限 (mm)
)
P = PARAMS
S = P['px_per_mm']
HW = 26.5                              # キャンバス半幅 (mm)
N = int(round(2 * HW * S))
SS = 2                                 # 描画時のスーパーサンプリング
COT = 1.0 / math.tan(math.radians(P['draft_design']))   # 設計: dh/dd の上限
COT_RULE = 1.0 / math.tan(math.radians(P['draft_deg']))


def log(*a):
    print(*a, flush=True)


# ----------------------------------------------------------------------------
# 外形 (スカラップ)
# ----------------------------------------------------------------------------
def _scallop(cusp_r, R, n, fillet):
    """peak at 90deg. circle through peak (R) and cusp points (cusp_r at +-pi/n)."""
    half = math.pi / n
    vx, vy = cusp_r * math.cos(half), cusp_r * math.sin(half)
    # circle centre on axis at c:  (R-c)^2 = (vx-c)^2 + vy^2
    c = (R * R - vx * vx - vy * vy) / (2 * (R - vx))
    rr = R - c
    discs = []
    for k in range(n):
        a = math.pi / 2 + 2 * math.pi * k / n
        discs.append(Point(c * math.cos(a), c * math.sin(a)).buffer(rr, 256))
    core = Point(0, 0).buffer(c * 0.9, 256)
    g = unary_union(discs + [core])
    g = g.buffer(fillet, 128).buffer(-fillet, 128)          # 谷の角を R で丸める
    return g


def make_outline():
    R = P['diameter'] / 2
    n = P['lobes']
    target = R - P['valley_depth']
    lo, hi = target - 2.0, target
    fil = P['valley_fillet']
    for _ in range(40):
        mid = (lo + hi) / 2
        g = _scallop(mid, R, n, fil)
        # 谷 (角度 90+180/n) の半径
        a = math.pi / 2 + math.pi / n
        ray = LineString([(0, 0), (R * 2 * math.cos(a), R * 2 * math.sin(a))])
        r = ray.intersection(g.exterior).distance(Point(0, 0)) if not ray.intersection(g.exterior).is_empty else 0
        if r > target:
            hi = mid
        else:
            lo = mid
        if abs(r - target) < 1e-4:
            break
    g = _scallop((lo + hi) / 2, R, n, fil)
    return g.simplify(0.0015)


# ----------------------------------------------------------------------------
# ラスタ描画: 形を「窓」に描く
# ----------------------------------------------------------------------------
def spline(pts, step=0.04, closed=False):
    pts = np.asarray(pts, float)
    if len(pts) == 2:
        L = np.hypot(*(pts[1] - pts[0]))
        t = np.linspace(0, 1, max(2, int(L / step)))
        return pts[0] + (pts[1] - pts[0]) * t[:, None]
    k = min(3, len(pts) - 1)
    tck, _ = splprep([pts[:, 0], pts[:, 1]], s=0, k=k)
    u = np.linspace(0, 1, 2000)
    x, y = splev(u, tck)
    q = np.c_[x, y]
    seg = np.hypot(*np.diff(q, axis=0).T)
    s = np.r_[0, np.cumsum(seg)]
    m = max(2, int(s[-1] / step))
    ss = np.linspace(0, s[-1], m)
    return np.c_[np.interp(ss, s, q[:, 0]), np.interp(ss, s, q[:, 1])]


class Shape:
    """円の列と多角形の集まり (mm)"""
    def __init__(self):
        self.circ = []   # (x,y,r)
        self.polys = []

    def circle(self, x, y, r):
        self.circ.append((x, y, r)); return self

    def stroke(self, pts, widths):
        pts = np.asarray(pts, float)
        w = np.broadcast_to(np.asarray(widths, float), (len(pts),))
        for (x, y), ww in zip(pts, w):
            self.circ.append((x, y, ww / 2))
        return self

    def poly(self, pts):
        self.polys.append(np.asarray(pts, float)); return self

    def bbox(self):
        xs, ys = [], []
        for x, y, r in self.circ:
            xs += [x - r, x + r]; ys += [y - r, y + r]
        for p in self.polys:
            xs += list(p[:, 0]); ys += list(p[:, 1])
        return min(xs), min(ys), max(xs), max(ys)


def render_shapes(shapes, pad_mm=1.2):
    """shapes: [Shape,...] -> (list of bool arrays, ox, oy)  共通の窓。ox,oy はキャンバス上の画素位置"""
    bb = np.array([s.bbox() for s in shapes if (s.circ or s.polys)])
    x0, y0 = bb[:, 0].min() - pad_mm, bb[:, 1].min() - pad_mm
    x1, y1 = bb[:, 2].max() + pad_mm, bb[:, 3].max() + pad_mm
    ox = int(math.floor((x0 + HW) * S)); oy = int(math.floor((HW - y1) * S))
    ex = int(math.ceil((x1 + HW) * S)); ey = int(math.ceil((HW - y0) * S))
    ox = max(ox, 0); oy = max(oy, 0); ex = min(ex, N); ey = min(ey, N)
    w, h = ex - ox, ey - oy
    out = []
    for sh in shapes:
        im = Image.new('L', (w * SS, h * SS), 0)
        dr = ImageDraw.Draw(im)
        for x, y, r in sh.circ:
            cx = ((x + HW) * S - ox) * SS; cy = ((HW - y) * S - oy) * SS
            rr = r * S * SS
            dr.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=255)
        for p in sh.polys:
            q = [(((x + HW) * S - ox) * SS, ((HW - y) * S - oy) * SS) for x, y in p]
            dr.polygon(q, fill=255)
        im = im.resize((w, h), Image.BOX)
        out.append(np.asarray(im) >= 128)
    return out, ox, oy


def edt_mm(mask):
    d = ndi.distance_transform_edt(np.pad(mask, 2))[2:-2, 2:-2]
    return np.maximum(d - 0.5, 0) / S


class Elem:
    def __init__(self, shape, kind, H, w=1.0, layer=1, veins=None, name=''):
        """kind: round / flat.  veins: [(Shape, depth, halfwidth)]"""
        self.shape, self.kind, self.H, self.w, self.layer = shape, kind, H, w, layer
        self.veins = veins or []
        self.name = name
        self.mask = None


def elem_height(el):
    shapes = [el.shape] + [v[0] for v in el.veins]
    ms, ox, oy = render_shapes(shapes)
    m = ms[0]
    d = edt_mm(m)
    if el.kind == 'flat':
        h = np.minimum(el.H, d * COT)
    else:
        u = 1 - np.minimum(d, el.w) / el.w
        h = el.H * np.sqrt(np.clip(1 - u * u, 0, 1))
        h = np.minimum(h, d * COT)
    for (vs, depth, gw), vm in zip(el.veins, ms[1:]):
        gd = ndi.distance_transform_edt(~vm) / S
        g = depth * 0.5 * (1 + np.cos(np.pi * np.minimum(gd / gw, 1)))
        h = np.where(m, np.maximum(h - g, 0), 0)
    h = np.where(m, h, 0).astype(np.float32)
    return h, m, ox, oy


# ----------------------------------------------------------------------------
# 形のつくり方
# ----------------------------------------------------------------------------
def mirror_pts(p):
    p = np.asarray(p, float).copy(); p[..., 0] *= -1; return p


def leaf_profile(t, kind='leaf'):
    if kind == 'leaf':
        return np.sin(np.pi * np.clip(t, 0, 1) ** 0.72) ** 0.85
    if kind == 'petal':
        return np.sin(np.pi * np.clip(t, 0, 1) ** 0.62) ** 0.62
    if kind == 'bud':
        t = np.clip(t, 0, 1)
        a = np.sqrt(np.clip(1 - ((0.42 - t) / 0.42) ** 2, 0, 1))
        b = np.clip(1 - (t - 0.42) / 0.58, 0, 1) ** 0.8
        return np.where(t < 0.42, a, b)
    raise ValueError(kind)


def leaf_curve(base, ang, L, bend=0.0, n=None):
    a = math.radians(ang)
    d = np.array([math.cos(a), math.sin(a)]); pp = np.array([-d[1], d[0]])
    n = n or max(30, int(L / 0.04))
    t = np.linspace(0, 1, n)
    c = np.asarray(base, float) + d[None] * (L * t)[:, None] + pp[None] * (bend * L * t * t)[:, None]
    return t, c


def leaf_shape(base, ang, L, W, bend=0.0, kind='leaf', min_w=0.9, t0=0.0, t1=1.0):
    t, c = leaf_curve(base, ang, L, bend)
    wd = np.maximum(W * leaf_profile(t, kind), min_w)
    sh = Shape().stroke(c, wd)
    return sh, t, c


def leaf_elem(base, ang, L, W, bend=0.0, kind='leaf', H=None, w=0.9, layer=1, vein=True,
              depth=None, name='leaf', v0=0.10, v1=0.86):
    H = H if H is not None else P['h_leaf']
    depth = depth if depth is not None else P['groove']
    sh, t, c = leaf_shape(base, ang, L, W, bend, kind)
    veins = []
    if vein:
        i0, i1 = int(v0 * len(t)), int(v1 * len(t))
        veins.append((Shape().stroke(c[i0:i1], 0.10), depth, 0.42))
    return Elem(sh, 'round', H, w, layer, veins, name)


def vine_elem(pts, w0=1.1, w1=0.9, H=None, layer=0, name='vine', wprof=None):
    c = spline(pts)
    t = np.linspace(0, 1, len(c))
    wd = w0 + (w1 - w0) * t
    if wprof is not None:
        wd = wd * wprof(t)
    wd = np.maximum(wd, 0.9)
    return Elem(Shape().stroke(c, wd), 'round', H or P['h_vine'], 0.55, layer, None, name)


def curl_points(p0, heading, r0, r1, turns, cw=True, n=240):
    """直線の終わりから渦巻きに入る点列。heading=進行方向(度)。cw=右回り"""
    sgn = -1 if cw else 1
    a0 = math.radians(heading)
    nrm = np.array([-math.sin(a0), math.cos(a0)]) * (-sgn)   # 旋回中心の方向 (cw=右手側)
    # cw: 中心は進行方向の右手
    right = np.array([math.sin(a0), -math.cos(a0)])
    left = -right
    cen = np.asarray(p0, float) + (right if cw else left) * r0
    phi0 = math.atan2(*(np.asarray(p0, float) - cen)[::-1])
    t = np.linspace(0, 1, n)
    r = r0 + (r1 - r0) * t ** 1.0
    ph = phi0 + sgn * 2 * math.pi * turns * t
    return np.c_[cen[0] + r * np.cos(ph), cen[1] + r * np.sin(ph)]


def star_shape(cx, cy, Ro, Ri, rot=0.0):
    pts = []
    for k in range(8):
        a = math.radians(rot + 90 + 45 * k)
        r = Ro if k % 2 == 0 else Ri
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return Shape().poly(pts)


# ----------------------------------------------------------------------------
# 図案
# ----------------------------------------------------------------------------
def dilate_mm(m, r):
    return ndi.distance_transform_edt(~m) / S <= r


def erode_mm(m, r):
    return edt_mm(m) > r


def open_mm(m, r, tol=1.5 / S):
    return dilate_mm(erode_mm(m, r), r + tol)        # tol: 画素の丸め誤差ぶんの余裕


def close_mm(m, r, tol=1.5 / S):
    return erode_mm(dilate_mm(m, r), r + tol)


def _text_hi(size4):
    """文字を 4 倍の解像度 (160 px/mm) で1文字ずつ描いて、字間をあける。戻り値: (画像, 左端の x (4倍 px), 基線の y)"""
    f = ImageFont.truetype(P['font'], size4)
    tr = np.r_[0.0, np.cumsum(P['text_tracks'])] * S * 4
    xs = [f.getlength(P['text'][:i]) + tr[i] for i in range(len(P['text']))]
    wtot = int(xs[-1] + f.getbbox(P['text'][-1], anchor='ls')[2]) + 80
    h = int(size4 * 1.2)
    im = Image.new('L', (wtot, h), 0)
    dr = ImageDraw.Draw(im)
    base = int(size4 * 0.9)
    for ch, x in zip(P['text'], xs):
        dr.text((40 + x, base), ch, font=f, fill=255, anchor='ls')
    return im, base


def text_mask():
    """文字のマスク。ベクタの輪郭を 4 倍の解像度でラスタ化して縮小 (太らせない)。
    1.0mm より細い線があれば、そこだけ 一様に少し太らせる。"""
    lo, hi = 100, 3000
    for _ in range(14):                 # 幅 text_w になる大きさを二分探索
        mid = (lo + hi) // 2
        im, base = _text_hi(mid)
        cols = np.nonzero(np.asarray(im).any(0))[0]
        wmm = (cols[-1] - cols[0] + 1) / (4 * S)
        if wmm > P['text_w']:
            hi = mid
        else:
            lo = mid
    im, base = _text_hi(lo)
    a = np.asarray(im)
    cols = np.nonzero(a.any(0))[0]
    c0, c1 = cols[0], cols[-1] + 1
    a = a[:, c0:c1]
    # 4 倍 -> 1 倍 (面積平均)
    hh = (a.shape[0] // 4) * 4; ww = (a.shape[1] // 4) * 4
    small = Image.fromarray(a[:hh, :ww]).resize((ww // 4, hh // 4), Image.BOX)
    sm = np.asarray(small) >= 128
    # キャンバスに置く (中心 x=0, 基線 y=TEXT_BASE_Y)
    m = np.zeros((N, N), bool)
    x0 = int(round(N / 2 - sm.shape[1] / 2))
    y0 = int(round((HW - TEXT_BASE_Y) * S - base / 4))
    m[y0:y0 + sm.shape[0], x0:x0 + sm.shape[1]] = sm
    # 0.8mm より細いとがり (t の先など) は 開口 r=0.42 でまるめる (まっすぐな縁はそのまま)
    ys_, xs_ = np.nonzero(m)
    sl = (slice(ys_.min() - 30, ys_.max() + 30), slice(xs_.min() - 30, xs_.max() + 30))
    mc = m[sl]
    mc = erode_mm(mc, 0.2 - 0.5 / S)
    mc = dilate_mm(mc, 0.2)
    # 1.0mm より細い線が残っていれば、そこだけ 一様に少し太らせる
    thin = mc & ~open_mm(mc, P['text_min_w'] / 2 - 0.05)
    thin = ndi.binary_opening(thin, structure=np.ones((3, 3), bool), iterations=3)
    if thin.sum() > 20:
        mc = mc | (dilate_mm(thin, 0.09) & dilate_mm(mc, 0.09))
    m[sl] = mc
    return m


TEXT_BASE_Y = -3.5
FRAME_TOP = 5.9
FRAME_BOT = -5.8
C1 = (0.0, 13.9)          # 上のリンドウ
BC = (0.0, -14.3)         # 下のリンドウの根もと


def vine_leaf(c, t, side, off, L, W, bend=0.1, layer=1, **kw):
    """つる c (点列) の位置 t(0-1) から side=+1/-1 側へ出る葉"""
    i = int(t * (len(c) - 1))
    j = min(i + 3, len(c) - 1); k = max(i - 3, 0)
    tau = c[j] - c[k]
    a = math.degrees(math.atan2(tau[1], tau[0])) + side * off
    return leaf_elem(c[i], a, L, W, -side * bend, 'leaf', layer=layer, **kw)


def design():
    """要素のリスト。左側 (x<0) を書いて鏡に写す。"""
    E = []

    def both(fn):
        fn(-1); fn(1)

    def M(p, s):   # s=-1: 左 (そのまま)  s=+1: 鏡
        p = np.asarray(p, float).copy()
        if s == 1:
            p[..., 0] *= -1
        return p

    def ang(a, s):
        return a if s == -1 else 180 - a

    def bnd(b, s):
        return b if s == -1 else -b

    # ---- 上のリンドウ ----
    cx, cy = C1
    for k in range(5):
        a = 90 + 72 * k
        base = (cx + 0.5 * math.cos(math.radians(a)), cy + 0.5 * math.sin(math.radians(a)))
        E.append(leaf_elem(base, a, 6.8, 4.6, 0.0, 'petal', H=P['h_petal'], w=1.5, layer=3,
                           depth=0.32, name='petal_top', v0=0.30, v1=0.88))
    for k in range(5):      # 雄しべ
        a = 90 + 36 + 72 * k
        ar = math.radians(a)
        p0 = (cx + 0.8 * math.cos(ar), cy + 0.8 * math.sin(ar))
        p1 = (cx + 2.0 * math.cos(ar + 0.20), cy + 2.0 * math.sin(ar + 0.20))
        p2 = (cx + 3.5 * math.cos(ar + 0.10), cy + 3.5 * math.sin(ar + 0.10))
        c = spline([p0, p1, p2])
        sh = Shape().stroke(c, 0.85).circle(c[-1][0], c[-1][1], 0.8)
        E.append(Elem(sh, 'round', P['h_stamen'], 0.5, 4, None, 'stamen_top'))
    E.append(Elem(Shape().circle(cx, cy, 1.5), 'round', P['h_stamen'], 0.8, 4, None, 'center_top'))

    # ---- つぼみ・葉 (上) ----
    def top_side(s):
        bb = (-10.6, 11.4)
        base = M(bb, s)
        E.append(leaf_elem(base, ang(106, s), 6.4, 4.0, bnd(-0.05, s), 'bud', H=P['h_bud'], w=1.6, layer=3,
                           vein=False, name='bud'))
        t, c = leaf_curve(base, ang(106, s), 6.4, bnd(-0.05, s))
        a = math.radians(ang(106, s))
        pp = np.array([-math.sin(a), math.cos(a)])
        for sg in (-1, 1):
            off = sg * 0.6 * leaf_profile(t, 'bud') * np.cos(t * math.pi * 1.2)
            i0, i1 = int(0.10 * len(t)), int(0.80 * len(t))
            E[-1].veins.append((Shape().stroke((c + pp * off[:, None])[i0:i1], 0.10), 0.25, 0.40))
        E.append(leaf_elem(M((-10.7, 11.2), s), ang(160, s), 4.6, 2.2, 0.0, 'leaf', H=1.1, w=0.7, layer=2,
                           depth=0.2, name='sepal'))
        E.append(leaf_elem(M((-10.3, 11.2), s), ang(62, s), 4.2, 2.0, 0.0, 'leaf', H=1.1, w=0.7, layer=2,
                           depth=0.2, name='sepal'))
        # 大きい葉
        E.append(leaf_elem(M((-3.6, 11.0), s), ang(190, s), 8.6, 3.7, bnd(0.10, s), 'leaf', layer=1, name='leaf_top'))
    both(top_side)

    # ---- 文字枠 (上の線と下の線を、左右の C 形の巻きでつなぐ) ----
    fw = 1.2
    ax_, bx_ = 4.0, (FRAME_TOP - FRAME_BOT) / 2
    cy_ = (FRAME_TOP + FRAME_BOT) / 2
    xb = 15.6
    ph = np.linspace(np.pi / 2, 3 * np.pi / 2, 260)
    arcL = np.c_[-xb + ax_ * np.cos(ph), cy_ + bx_ * np.sin(ph)]          # 左の弧 (上から下)
    top_bar = np.c_[np.linspace(xb, -xb, 700), np.full(700, FRAME_TOP)]
    bot_bar = np.c_[np.linspace(-xb, xb, 700), np.full(700, FRAME_BOT)]
    loop = np.vstack([top_bar, arcL[1:], bot_bar[1:], mirror_pts(arcL)[::-1][1:]])
    seg = np.hypot(*np.diff(loop, axis=0).T)
    sl_ = np.r_[0, np.cumsum(seg)]
    loop = np.c_[np.interp(np.arange(0, sl_[-1], 0.04), sl_, loop[:, 0]), np.interp(np.arange(0, sl_[-1], 0.04), sl_, loop[:, 1])]
    E.append(Elem(Shape().stroke(loop, fw), 'round', P['h_frame'], 0.6, 5, None, 'frame'))

    def hook(s, y, up):
        c = curl_points((-xb, y), 180, 1.9, 1.15, 0.72, cw=up)
        wd = np.linspace(fw, 1.0, len(c))
        cc = M(c, s)
        sh = Shape().stroke(cc, wd).circle(cc[-1][0], cc[-1][1], 0.85)
        E.append(Elem(sh, 'round', P['h_frame'], 0.6, 5, None, 'hook'))
    both(lambda s: hook(s, FRAME_TOP, True))
    both(lambda s: hook(s, FRAME_BOT, False))

    # ---- 下のリンドウ: 少し横から見た 5 枚の花びら (上と同じ作り) ----
    bx, by = BC
    fl = 0.82                                           # たて方向のちぢめ (横から見た感じ)
    for k in range(5):
        a = math.radians(90 + 72 * k)
        L = 6.5
        vec = np.array([L * math.cos(a), fl * L * math.sin(a)])
        base = (bx + 0.5 * math.cos(a), by + 0.5 * fl * math.sin(a))
        E.append(leaf_elem(base, math.degrees(math.atan2(vec[1], vec[0])), float(np.hypot(*vec)), 4.3, 0.0, 'petal',
                           H=P['h_petal'], w=1.4, layer=3, depth=0.32, name='petal_bot', v0=0.30, v1=0.88))
    for k in range(5):
        a = math.radians(90 + 36 + 72 * k)
        pts = []
        for r in (0.8, 2.0, 3.3):
            aa = a + (0.0 if r < 1 else 0.2 if r < 3 else 0.1)
            pts.append((bx + r * math.cos(aa), by + fl * r * math.sin(aa)))
        c = spline(pts)
        E.append(Elem(Shape().stroke(c, 0.85).circle(c[-1][0], c[-1][1], 0.8), 'round', P['h_stamen'], 0.5, 4, None, 'stamen_bot'))
    E.append(Elem(Shape().circle(bx, by, 1.45), 'round', P['h_stamen'], 0.8, 4, None, 'center_bot'))

    def lower(s):
        # 左右対称に広がる葉 (花びらの下から出る)
        E.append(leaf_elem(M((-1.0, by - 3.4), s), ang(178, s), 11.0, 3.3, bnd(-0.12, s), 'leaf', layer=1, name='leaf_bot'))
        E.append(leaf_elem(M((-1.0, by - 3.8), s), ang(201, s), 6.8, 2.8, bnd(0.0, s), 'leaf', layer=1, name='leaf_bot'))
        E.append(leaf_elem(M((-1.0, by - 3.2), s), ang(156, s), 8.2, 2.9, bnd(-0.10, s), 'leaf', layer=1, name='leaf_bot'))
        # つる (幅 1.5、高さ 0.7)
        vp = [(-6.4, -20.1), (-10.4, -19.0), (-13.8, -16.4), (-15.7, -13.0), (-16.0, -10.8)]
        c = spline(M(vp, s))
        E.append(Elem(Shape().stroke(c, np.linspace(1.6, 1.3, len(c))).circle(c[-1][0], c[-1][1], 0.8),
                      'round', P['h_vine'], 0.7, 0, None, 'vine'))
    both(lower)
    return E


# ----------------------------------------------------------------------------
# 高さ地図
# ----------------------------------------------------------------------------
def build_height(outline, E, verbose=True):
    t0 = time.time()
    H = np.zeros((N, N), np.float32)
    out_m, _, _ = None, 0, 0
    # 外形と ふち
    o_mask = rasterize_geom(outline)
    inner = outline.buffer(-P['rim_w'], 128)
    in_mask = rasterize_geom(inner)
    rim_mask = o_mask & ~in_mask
    d_rim = edt_mm(~rim_mask)         # ふちの外 (内側) からの距離
    # ふちの内側の端からの距離: ふち内の画素の、内側領域までの距離
    d_in = ndi.distance_transform_edt(~in_mask) / S
    rim_h = np.where(rim_mask, np.minimum(P['D'], np.maximum(d_in - 0.5 / S, 0) * COT), 0).astype(np.float32)
    rim_h[~o_mask] = P['D']          # 外側もふちの高さで延長 (ぼかしの端のため)

    layers = {}
    for el in E:
        layers.setdefault(el.layer, []).append(el)
    acc = np.zeros((N, N), np.float32)
    masks_all = np.zeros((N, N), bool)
    for lay in sorted(layers):
        g = np.zeros((N, N), np.float32)
        gm = np.zeros((N, N), bool)
        for el in layers[lay]:
            h, m, ox, oy = elem_height(el)
            sl = (slice(oy, oy + h.shape[0]), slice(ox, ox + h.shape[1]))
            g[sl] = np.maximum(g[sl], h)
            gm[sl] |= m
        if lay > 0 and True:
            # 上に重なる部分のまわりに溝をほる (奥行き)
            dout = ndi.distance_transform_edt(~gm) / S
            din = ndi.distance_transform_edt(gm) / S
            sd = np.where(gm, -din, dout)
            moat = np.maximum(0.30 + 3.0 * sd, 0)          # 上の部品のまわりの溝の底 (0.3) と、その下へのもぐりこみ
            acc = np.minimum(acc, moat).astype(np.float32)
        acc = np.maximum(acc, g)
        masks_all |= gm
        if verbose:
            log('  layer', lay, 'elements', len(layers[lay]), '%.1fs' % (time.time() - t0))
    return acc, rim_h, o_mask, in_mask, masks_all


def rasterize_geom(g):
    im = Image.new('L', (N * SS, N * SS), 0)
    dr = ImageDraw.Draw(im)
    geoms = [g] if g.geom_type == 'Polygon' else list(g.geoms)
    for p in geoms:
        ext = [(((x + HW) * S) * SS, ((HW - y) * S) * SS) for x, y in p.exterior.coords]
        dr.polygon(ext, fill=255)
        for ring in p.interiors:
            dr.polygon([(((x + HW) * S) * SS, ((HW - y) * S) * SS) for x, y in ring.coords], fill=0)
    im = im.resize((N, N), Image.BOX)
    return np.asarray(im) >= 128




# ----------------------------------------------------------------------------
# 高さ地図の仕上げ
# ----------------------------------------------------------------------------
def disk_fp(r_px):
    y, x = np.mgrid[-r_px:r_px + 1, -r_px:r_px + 1]
    return (x * x + y * y) <= r_px * r_px


def fix_gaps(H, inside, skip=None, rmm=0.5, min_area=0.02):
    """幅 0.8mm (=2*rmm) より狭い すき間 (地の部分) を、まわりの高さまでうめる。
    グレースケールの閉じ(closing)を、すき間のまわり 0.5mm だけなだらかに混ぜる。"""
    mask = (H > 0.15) | ~inside
    gap = close_mm(mask, rmm) & ~mask & inside
    lab, n = ndi.label(gap)
    if n == 0:
        return H, 0
    areas = ndi.sum(gap, lab, range(1, n + 1)) / S ** 2
    fp = disk_fp(int(round(rmm * S)) + 1)
    pad = int(round((rmm + 0.5) * S)) + 4
    cnt = 0
    for k, sl in enumerate(ndi.find_objects(lab)):
        if areas[k] < min_area:
            continue
        if skip is not None and areas[k] >= 0.0 and (skip[sl] & (lab[sl] == (k + 1))).any():
            continue
        y0 = max(sl[0].start - pad, 0); y1 = min(sl[0].stop + pad, N)
        x0 = max(sl[1].start - pad, 0); x1 = min(sl[1].stop + pad, N)
        Hw = H[y0:y1, x0:x1]
        comp = lab[y0:y1, x0:x1] == (k + 1)
        Hc = ndi.grey_closing(Hw, footprint=fp, mode='nearest')
        dd = ndi.distance_transform_edt(~comp) / S
        w = np.clip(1 - dd / 0.5, 0, 1)
        w = w * w * (3 - 2 * w)
        w[comp] = 1.0
        H[y0:y1, x0:x1] = Hw + w * (Hc - Hw)
        cnt += 1
    return H, cnt


def build_cookie_height(outline):
    E = design()
    acc, rim_h, o_mask, in_mask, masks_all = build_height(outline, E)
    tm = text_mask()
    d = edt_mm(tm)
    th = np.minimum(P['D'], d * COT).astype(np.float32)
    H = np.maximum(np.maximum(acc, th), rim_h)
    nfix = 0
    for _ in range(3):
        H, k = fix_gaps(H, o_mask, skip=None)
        nfix += k
        if k == 0:
            break
    log('  narrow gaps filled:', nfix)
    # 外周の点
    art = (H > 0.03) & (rim_h < 0.01)
    dist = ndi.distance_transform_edt(~art) / S
    ring = outline.buffer(-(P['rim_w'] + 0.8 + P['dot_d'] / 2), 128).exterior
    n = int(ring.length / 2.7)
    dsh = Shape()
    kept = 0
    dot_pts = []
    for i in range(n):
        p = ring.interpolate(i * ring.length / n)
        ix = int((p.x + HW) * S); iy = int((HW - p.y) * S)
        if dist[iy, ix] >= P['dot_d'] / 2 + 0.85:
            dsh.circle(p.x, p.y, P['dot_d'] / 2); kept += 1; dot_pts.append((p.x, p.y))
    log('  dots', kept, '/', n)
    h, m, ox, oy = elem_height(Elem(dsh, 'round', P['h_dot'], P['dot_d'] / 2, 0))
    sl = (slice(oy, oy + h.shape[0]), slice(ox, ox + h.shape[1]))
    H[sl] = np.maximum(H[sl], h)
    Hb = ndi.gaussian_filter(H, P['blur_mm'] * S, mode='nearest')
    Hb = np.clip(Hb, 0, P['D']).astype(np.float32)
    return Hb, dict(text=tm, o_mask=o_mask, in_mask=in_mask, dots=kept, dot_pts=dot_pts)


# ----------------------------------------------------------------------------
# メッシュ
# ----------------------------------------------------------------------------
import trimesh
import manifold3d as mf
from shapely.geometry.polygon import orient


def hf_block(F, xs, ys):
    """高さ地図 F[j,i] (y=ys[j], x=xs[i]) の上面 + 側面 + 平らな底 の閉じた立体 (頂点, 面)"""
    ny, nx = F.shape
    Xg, Yg = np.meshgrid(xs, ys)
    top = np.c_[Xg.ravel(), Yg.ravel(), F.ravel()]
    idx = np.arange(ny * nx).reshape(ny, nx)
    a = idx[:-1, :-1]; b = idx[:-1, 1:]; c = idx[1:, 1:]; d = idx[1:, :-1]
    d1 = np.abs(F[:-1, :-1] - F[1:, 1:]) <= np.abs(F[:-1, 1:] - F[1:, :-1])
    t1 = np.where(d1[..., None], np.stack([a, b, c], -1), np.stack([a, b, d], -1))
    t2 = np.where(d1[..., None], np.stack([a, c, d], -1), np.stack([b, c, d], -1))
    tris = [t1.reshape(-1, 3), t2.reshape(-1, 3)]
    ring = np.r_[idx[0, :], idx[1:, -1], idx[-1, -2::-1], idx[-2:0:-1, 0]]
    L = len(ring)
    bot = np.c_[top[ring][:, :2], np.zeros(L)]
    bi = len(top) + np.arange(L)
    q = np.roll(ring, -1); qb = np.roll(bi, -1)
    tris += [np.stack([bi, qb, q], -1), np.stack([bi, q, ring], -1)]
    B = dict(zip(ring.tolist(), bi.tolist()))
    c0 = [B[idx[0, i]] for i in range(nx)]
    Lj = [B[idx[j, 0]] for j in range(ny)]
    Rj = [B[idx[j, -1]] for j in range(ny)]
    tj = [B[idx[-1, i]] for i in range(nx)]
    bt = []
    for i in range(nx - 1):
        bt.append((c0[i], c0[i + 1], Lj[1]))
    bt.append((Lj[1], c0[-1], Rj[1]))
    for j in range(1, ny - 2):
        bt.append((Lj[j], Rj[j], Rj[j + 1])); bt.append((Lj[j], Rj[j + 1], Lj[j + 1]))
    for i in range(nx - 1):
        bt.append((tj[i + 1], tj[i], Rj[ny - 2]))
    bt.append((Lj[ny - 2], Rj[ny - 2], tj[0]))
    bt = np.array(bt)
    v = np.vstack([top, bot])
    e1 = v[bt[:, 1]] - v[bt[:, 0]]; e2 = v[bt[:, 2]] - v[bt[:, 0]]
    cz = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    bt[cz > 0] = bt[cz > 0][:, ::-1]
    tris.append(bt)
    return v, np.vstack(tris)


def to_manifold(v, f):
    return mf.Manifold(mf.Mesh(np.asarray(v, np.float32), np.asarray(f, np.uint32)))


def poly_cs(poly):
    poly = orient(poly, 1.0)
    rings = [np.array(poly.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in poly.interiors]
    return mf.CrossSection(rings)


def prism(poly, z0, z1):
    return mf.Manifold.extrude(poly_cs(poly), z1 - z0).translate([0, 0, z0])


def mesh_of(m):
    mm = m.to_mesh()
    return np.asarray(mm.vert_properties[:, :3], np.float64), np.asarray(mm.tri_verts, np.int64)


def save_stl(name, v, f):
    tm = trimesh.Trimesh(v, f, process=False)
    path = os.path.join(OUT, name)
    tm.export(path)
    return tm, path


def circle_poly(r, n=360):
    return Point(0, 0).buffer(r, n // 4)


# ---- 部品 ----
def make_cutter(outline):
    h = P['cutter_h']; dz = 0.2
    tip, root, ch = P['cutter_wall_tip'], P['cutter_wall_root'], P['cutter_chamfer_len']
    fl_t, fl_w = P['cutter_flange_t'], P['cutter_flange_w']
    parts = []
    nlay = int(round(ch / dz))
    for k in range(nlay):
        zm = (k + 0.5) * dz
        t = tip + (root - tip) * zm / ch
        parts.append(prism(outline.buffer(t, 64).simplify(0.002), k * dz, (k + 1) * dz))
    parts.append(prism(outline.buffer(root, 64).simplify(0.002), ch, h - fl_t))
    parts.append(prism(outline.buffer(root + fl_w, 64).simplify(0.002), h - fl_t, h))
    solid = mf.Manifold.batch_boolean(parts, mf.OpType.Add)
    solid = solid - prism(outline, -1, h + 1)
    # 印刷の向き: つばを台に (z を反転)
    solid = solid.mirror([0, 0, 1]).translate([0, 0, h])
    return solid


def make_shim(outline):
    r = P['stamp_flange_r']
    ring = Polygon(circle_poly(r).exterior.coords, [outline.buffer(0.15, 64).simplify(0.002).exterior.coords])
    return prism(ring, 0, P['shim_t'])


def make_knob():
    kd, pg = P['knob_d'], P['peg']
    R = kd / 2
    prof = [(0, 0), (R - 3.2, 0), (R, 3.2), (R, 6.6), (6.4, 10.6), (5.0, 11.6), (5.0, 14.0), (0, 14.0)]
    cs = mf.CrossSection([np.array(prof, float)])
    cap = mf.Manifold.revolve(cs, 160)
    bb = cap.bounding_box()
    if abs(bb[5] - bb[2] - 14.0) > 1e-3:            # y 軸まわり -> z 軸の向きを確認
        raise RuntimeError('revolve axis %s' % (bb,))
    body = mf.Manifold.extrude(mf.CrossSection.square((pg, pg), True), P['peg_depth'] - 0.6).translate([0, 0, 14.0])
    tipm = mf.Manifold.extrude(mf.CrossSection.square((pg, pg), True), 0.6, 0, 0, ((pg - 1.2) / pg, (pg - 1.2) / pg))
    tipm = tipm.translate([0, 0, 14.0 + P['peg_depth'] - 0.6])
    return cap + body + tipm


def pick_vents(Hb, aux, nmin, nmax):
    """空気抜き穴の位置 (クッキー座標)。文字・枠線には置かない。
    花の中心 (上・下)、つぼみのふくらみ、外周の点 の上だけ (生地のでっぱりが 意図した飾りに見えるところ)"""
    sites = [('flower_top', C1[0], C1[1]), ('flower_bottom', BC[0], BC[1])]
    for s_ in (-1, 1):
        base = (-10.6 * (-s_), 11.4)
        t, c = leaf_curve(base, 106 if s_ == -1 else 74, 6.4, -0.05 if s_ == -1 else 0.05)
        i = int(0.42 * len(t))
        sites.append(('bud', float(c[i][0]), float(c[i][1])))
    dots = list(aux['dot_pts'])
    chosen = list(sites)
    target = min(nmax, max(nmin, 8))
    while len(chosen) < target and dots:
        nbot = sum(1 for q in chosen if q[0] == 'dot' and q[2] < -12)
        pool = [p for p in dots if p[1] < -12] if nbot < 2 and any(p[1] < -12 for p in dots) else dots
        best = max(pool, key=lambda p: min(math.hypot(p[0] - q[1], p[1] - q[2]) for q in chosen))
        chosen.append(('dot', float(best[0]), float(best[1])))
        dots.remove(best)
    out = []
    for nm, x, y in chosen:
        iy = int((HW - y) * S); ix = int((x + HW) * S)
        out.append((x, y, float(Hb[iy, ix]), nm))
    return out


def make_stamp(Hb, outline, vents):
    pitch = P['grid_mm']
    tf = P['stamp_flange_t']
    zg = tf + P['stamp_ground_from_flange']
    R = P['diameter'] / 2 + 0.4
    xs = np.arange(-R, R + 1e-9, pitch)
    ys = xs.copy()
    X, Y = np.meshgrid(xs, ys)
    cx = (-X + HW) * S - 0.5; cy = (HW - Y) * S - 0.5          # スタンプの x = クッキーの -x (左右反転)
    h = ndi.map_coordinates(Hb, [cy, cx], order=1, mode='nearest')
    F = zg - h
    v, f = hf_block(F, xs, ys)
    block = to_manifold(v, f)
    body = prism(outline.buffer(-P['clearance'], 128).simplify(0.001), 0, zg + 5)
    flange = mf.Manifold.cylinder(tf, P['stamp_flange_r'], P['stamp_flange_r'], 360)
    st = block ^ (flange + body)
    # 背面の四角いソケット
    sk = P['peg'] + 2 * P['peg_gap']
    st = st - mf.Manifold.cube((sk, sk, P['peg_depth'] + 0.3 + 1), True).translate([0, 0, (P['peg_depth'] + 0.3 - 1) / 2])
    # 空気抜き (スタンプ座標)
    cyl = [mf.Manifold.cylinder(zg + 3, P['vent_d'] / 2, P['vent_d'] / 2, 40).translate([-vx, vy, -1]) for vx, vy, *_ in vents]
    if cyl:
        st = st - mf.Manifold.batch_boolean(cyl, mf.OpType.Add)
    return st, F, xs, ys, zg, tf


def simplify_manifold(m, tol):
    return m.simplify(tol)


# ----------------------------------------------------------------------------
# 画像
# ----------------------------------------------------------------------------
def shade(Z, ppm, base=(205, 145, 85), light=(-0.55, 0.6, 0.58), zscale=1.0, mask=None):
    gy, gx = np.gradient(Z * zscale, 1.0 / ppm)
    n = np.dstack([-gx, gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array(light, float); L /= np.linalg.norm(L)
    sh = np.clip(n @ L, 0, 1)
    zr = (Z - Z.min()) / max(np.ptp(Z), 1e-6)
    col = np.array(base, float)[None, None] / 255.0
    img = np.clip(col * (0.28 + 0.80 * sh[..., None]) * (0.75 + 0.25 * zr[..., None]), 0, 1)
    if mask is not None:
        img[~mask] = 1.0
    return (img * 255).astype(np.uint8)


def raster_top(v, f, zg, ppm=S, R=HW):
    """スタンプ STL の「上を向いた面」を z バッファで画素に描く (頂点だけからの補間ではなく 面そのもの)"""
    n = int(round(2 * R * ppm))
    Z = np.full((n, n), np.nan, np.float32)
    zt = zg - P['D'] - 0.08
    sel = (v[f, 2] > zt).all(1)
    tri = v[f[sel]]
    e1 = tri[:, 1] - tri[:, 0]; e2 = tri[:, 2] - tri[:, 0]
    nz = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    tri = tri[nz > 1e-12]
    px = (tri[:, :, 0] + R) * ppm - 0.5
    py = (R - tri[:, :, 1]) * ppm - 0.5
    z = tri[:, :, 2]
    for k in range(len(tri)):
        x0, x1, x2 = px[k]; y0, y1, y2 = py[k]
        xa = max(int(math.ceil(min(x0, x1, x2) - 1e-9)), 0); xb = min(int(math.floor(max(x0, x1, x2) + 1e-9)), n - 1)
        ya = max(int(math.ceil(min(y0, y1, y2) - 1e-9)), 0); yb = min(int(math.floor(max(y0, y1, y2) + 1e-9)), n - 1)
        if xa > xb or ya > yb:
            continue
        gx, gy = np.meshgrid(np.arange(xa, xb + 1), np.arange(ya, yb + 1))
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12:
            continue
        l0 = ((y1 - y2) * (gx - x2) + (x2 - x1) * (gy - y2)) / den
        l1 = ((y2 - y0) * (gx - x2) + (x0 - x2) * (gy - y2)) / den
        l2 = 1 - l0 - l1
        m = (l0 >= -1e-7) & (l1 >= -1e-7) & (l2 >= -1e-7)
        if m.any():
            zz = l0 * z[k, 0] + l1 * z[k, 1] + l2 * z[k, 2]
            Z[ya:yb + 1, xa:xb + 1][m] = zz[m]
    return Z


def recon_cookie_from_stamp(v, f, zg):
    """スタンプ STL の面だけから、クッキーの高さ = zg - (左右反転した スタンプ面)"""
    Z = raster_top(v, f, zg)
    cover = ~np.isnan(Z)
    Zs = np.where(cover, Z, zg - P['D'])
    return np.clip(zg - Zs[:, ::-1], 0, None).astype(np.float32), cover[:, ::-1]


def section_rings(tm, z):
    """z の高さの水平断面の輪郭 (manifold の slice)。戻り値: [(ring ndarray, 面積(符号つき))]"""
    cs = to_manifold(tm.vertices, tm.faces).slice(z)
    out = []
    for r in cs.to_polygons():
        r = np.asarray(r, float)
        a = 0.5 * np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1])
        out.append((r, a))
    return out


def ring_clearance(stamp_tm, cutter_tm, zs_stamp, zs_cut):
    """スタンプ外形と抜き型の内側のすき間 (半径方向) を STL の断面から測る"""
    sr = max(section_rings(stamp_tm, zs_stamp), key=lambda t: t[1])[0]           # 外側 (面積 正で最大)
    cr = min(section_rings(cutter_tm, zs_cut), key=lambda t: t[1])[0]            # 内側の穴 (面積 負)
    inner = LineString(np.r_[cr, cr[:1]])
    outer = LineString(np.r_[sr, sr[:1]])
    n = 4000
    pts = [outer.interpolate(i * outer.length / n) for i in range(n)]
    d = np.array([inner.distance(p) for p in pts])
    return d, inner, outer


def assembly_figure(path, F, xs, ys, zg, tf, outline, shim=0.0):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib import font_manager as fm
    from matplotlib.patches import Polygon as MPoly
    have = {f.name for f in fm.fontManager.ttflist}
    for nm in ('WenQuanYi Zen Hei', 'Noto Sans CJK JP', 'IPAGothic', 'TakaoGothic'):
        if nm in have:
            plt.rcParams['font.family'] = [nm, 'DejaVu Sans']
            break
    import logging
    logging.getLogger('matplotlib.font_manager').setLevel(logging.ERROR)
    h = P['cutter_h']; tip, root, ch = P['cutter_wall_tip'], P['cutter_wall_root'], P['cutter_chamfer_len']
    fl_t, fl_w = P['cutter_flange_t'], P['cutter_flange_w']
    r0 = P['diameter'] / 2
    ix = int(np.argmin(np.abs(xs)))
    prof = F[:, ix]                                         # スタンプ面 (印刷の向き) x=0
    sx = outline.buffer(-P['clearance']).intersection(LineString([(0, -40), (0, 40)]))
    y0, y1 = sx.bounds[1], sx.bounds[3]
    sel = (ys >= y0) & (ys <= y1)
    yy = ys[sel]
    top = h + shim + tf                                      # スタンプつばの上面 (使う向き)
    zf = h + shim + tf - prof[sel]                           # スタンプ面 (使う向き)
    zg_use = h + shim - (zg - tf)                            # 板から 地の面
    flr = P['stamp_flange_r']
    fig, ax = plt.subplots(figsize=(15, 9.6), dpi=110)
    ax.set_aspect('equal')
    ax.add_patch(MPoly([(-36, -3), (36, -3), (36, 0), (-36, 0)], fc='#8d7b68', ec='k', lw=0.8))
    ax.text(-35, -1.5, '板 board', fontsize=9, va='center')
    dough = [(y0, 0)] + list(zip(yy, zf)) + [(y1, 0)]
    ax.add_patch(MPoly(dough, fc='#e3b873', ec='#8a5a2b', lw=0.6, zorder=2))
    def cutter(sg):
        pts = [(r0, 0), (r0 + tip, 0), (r0 + root, ch), (r0 + root, h - fl_t), (r0 + root + fl_w, h - fl_t),
               (r0 + root + fl_w, h), (r0, h)]
        return [(sg * a, b) for a, b in pts]
    for sg in (1, -1):
        ax.add_patch(MPoly(cutter(sg), fc='#6fa8dc', ec='k', lw=0.8, zorder=3))
    body = list(zip(yy, zf)) + [(y1, h + shim), (y0, h + shim)]
    ax.add_patch(MPoly(body, fc='#e06666', ec='k', lw=0.6, zorder=4))
    ax.add_patch(MPoly([(-flr, h + shim), (flr, h + shim), (flr, top), (-flr, top)], fc='#e06666', ec='k', lw=0.8, zorder=4))
    if shim:
        ax.add_patch(MPoly([(-flr, h), (flr, h), (flr, h + shim), (-flr, h + shim)], fc='#93c47d', ec='k', lw=0.6, zorder=3))
    # 取っ手 (ペグがソケットに入る): 印刷の向き (平らな頭が台) を上下反転して つばの上に
    R = P['knob_d'] / 2
    prof_k = [(0, 0), (R - 3.2, 0), (R, 3.2), (R, 6.6), (6.4, 10.6), (5.0, 11.6), (5.0, 14.0)]
    pts = [(r, top + 14.0 - z) for r, z in prof_k]
    knob = [(-r, z) for r, z in pts[::-1]] + [(r, z) for r, z in pts]
    peg = P['peg']; pd = P['peg_depth']
    ax.add_patch(MPoly(knob, fc='#f6b26b', ec='k', lw=0.8, zorder=5))
    ax.add_patch(MPoly([(-peg / 2, top - pd), (peg / 2, top - pd), (peg / 2, top), (-peg / 2, top)], fc='#f6b26b', ec='k', lw=0.8, zorder=5))
    # 寸法
    xr = r0 + root + fl_w
    def vdim(x, z0, z1, txt):
        ax.annotate('', xy=(x, z0), xytext=(x, z1), arrowprops=dict(arrowstyle='<->', lw=0.9, color='k'))
        ax.text(x + 0.5, (z0 + z1) / 2, txt, fontsize=10, va='center', ha='left')
        for zz in (z0, z1):
            ax.plot([xr if zz > 1 else r0 + root, x + 0.3], [zz, zz], color='gray', lw=0.5, ls=':')
    vdim(34.0, 0, h, '18.0')
    vdim(38.5, zg_use, h + shim, '%.1f' % (zg - tf))
    vdim(43.0, 0, zg_use, '%.1f' % zg_use)
    vdim(47.5, 0, P['dough'], '5.0')
    ax.text(32.0, 39.0, '18.0 抜き型 全高\n%.1f つばの下面 → 地の面\n%.1f 板 → 地の面 (つばが当たった時)\n5.0 生地の厚さ\n模様の深さ D = %.1f' % (zg - tf, zg_use, P['D']),
            fontsize=10, va='top', ha='left', linespacing=1.6)
    ax.annotate('', xy=(-r0, -1.3), xytext=(r0, -1.3), arrowprops=dict(arrowstyle='<->', lw=0.9))
    ax.text(0, -2.6, 'Ø50.0 (山の先)  /  スタンプ Ø49.4 (半径 0.30 小さい)', ha='center', fontsize=10)
    ax.annotate('', xy=(-flr, top + 1.0), xytext=(flr, top + 1.0), arrowprops=dict(arrowstyle='<->', lw=0.9))
    ax.text(-20, top + 1.6, 'スタンプのつば Ø%.0f' % (2 * flr), ha='center', fontsize=10)
    ax.set_xlim(-43, 56); ax.set_ylim(-4, 40)
    ax.set_title('断面 (x=0, 山の中心): 抜き型 + スタンプ + 取っ手 + 板。つばが当たった深さ%s' % (' (シム %.1f mm あり)' % shim if shim else ' (シムなし)'), fontsize=12)
    # 拡大図: 刃先とすき間
    ins = ax.inset_axes([0.0, 0.60, 0.22, 0.34])
    ins.set_aspect('equal')
    ins.add_patch(MPoly(dough, fc='#e3b873', ec='#8a5a2b', lw=0.6))
    ins.add_patch(MPoly(cutter(1), fc='#6fa8dc', ec='k', lw=0.8))
    ins.add_patch(MPoly(body, fc='#e06666', ec='k', lw=0.6))
    ins.set_xlim(22.8, 27.4); ins.set_ylim(-0.3, 8.6)
    ins.set_title('刃先の拡大', fontsize=9)
    ins.annotate('', xy=(r0 - P['clearance'], 6.2), xytext=(r0, 6.2), arrowprops=dict(arrowstyle='<->', lw=0.9, color='k'))
    ins.text(r0 - 2.1, 7.0, 'すき間 %.2f' % P['clearance'], fontsize=8)
    ins.text(r0 + 0.1, 0.35, '刃先 %.1f' % tip, fontsize=8)
    ins.tick_params(labelsize=7)
    fig.savefig(path, bbox_inches='tight')
    plt.close(fig)


# ----------------------------------------------------------------------------
# 検査
# ----------------------------------------------------------------------------
def check_mesh(name, tm, path):
    ok_wt = bool(tm.is_watertight)
    ok_wind = bool(tm.is_winding_consistent)
    vol = float(tm.volume)
    m_ok = False
    try:
        mm = to_manifold(tm.vertices, tm.faces)
        m_ok = (mm.status() == mf.Error.NoError) and (not mm.is_empty())
    except Exception:
        pass
    return dict(file=name, watertight=ok_wt, winding_consistent=ok_wind, outward_volume_positive=vol > 0,
                volume_mm3=round(vol, 1), manifold_ok=bool(m_ok), triangles=int(len(tm.faces)),
                vertices=int(len(tm.vertices)), size_MB=round(os.path.getsize(path) / 1e6, 2),
                bbox_mm=[round(float(x), 3) for x in tm.extents])


def draft_stats(Hb, o_mask_in, ppm, thr_deg=None):
    thr = 1.0 / math.tan(math.radians(thr_deg or P['draft_deg']))
    gy, gx = np.gradient(Hb, 1.0 / ppm)
    g = np.hypot(gx, gy)
    relief = o_mask_in & (Hb > 0.02)
    wall = relief & (g > 0.05)
    viol = relief & (g > thr)
    gmax = float(g[relief].max())
    return dict(relief_area_mm2=round(float(relief.sum()) / ppm ** 2, 1),
                wall_area_mm2=round(float(wall.sum()) / ppm ** 2, 1),
                steeper_than_15deg_percent_of_relief=round(float(100.0 * viol.sum() / relief.sum()), 4),
                steeper_than_15deg_percent_of_wall=round(float(100.0 * viol.sum() / max(wall.sum(), 1)), 4),
                max_gradient=round(gmax, 3),
                min_wall_angle_from_vertical_deg=round(math.degrees(math.atan(1.0 / gmax)), 2))


def thin_checks(Hb, o_mask, tm_text, outline):
    from skimage.morphology import skeletonize
    inside = o_mask
    mask = (Hb > 0.15) | ~inside
    r = 0.4
    out = {}
    op = open_mm(mask, r)
    thin = mask & ~op & inside
    lab, n = ndi.label(thin)
    area = ndi.sum(thin, lab, range(1, n + 1)) / S ** 2 if n else np.array([])
    big = area[area >= 0.08] if n else np.array([])
    out['thin_convex'] = dict(rule='凸の幅 >= 0.8mm (開口 r=0.4mm で消える部分のうち 0.08mm2 以上)',
                              regions=int(len(big)), total_area_mm2=round(float(big.sum()), 3) if len(big) else 0.0,
                              ignored_tips_under_0p08mm2=int(n - len(big)))
    cl = close_mm(mask, r)
    gap = cl & ~mask & inside
    lab2, n2 = ndi.label(gap)
    area2 = ndi.sum(gap, lab2, range(1, n2 + 1)) / S ** 2 if n2 else np.array([])
    big2 = area2[area2 >= 0.08] if n2 else np.array([])
    out['thin_gap'] = dict(rule='すき間 >= 0.8mm (閉じ r=0.4mm でうまる部分のうち 0.08mm2 以上)',
                           regions=int(len(big2)), total_area_mm2=round(float(big2.sum()), 3) if len(big2) else 0.0,
                           ignored_corners_under_0p08mm2=int(n2 - len(big2)))
    # 文字の線の太さ: 骨格 (枝の短いところは刈る) の上での 2 x (最大内接円の半径)
    ys_, xs_ = np.nonzero(tm_text)
    pad = 40
    tc = tm_text[max(ys_.min() - pad, 0):ys_.max() + pad, max(xs_.min() - pad, 0):xs_.max() + pad]
    sk = skeletonize(tc)
    ker = np.ones((3, 3))
    for _ in range(int(0.5 * S)):                      # 0.5mm より短い枝 (角の丸みのくせ) を刈る
        nb = ndi.convolve(sk.astype(int), ker, mode='constant') - sk
        sk = sk & ~(sk & (nb <= 1))
    d = ndi.distance_transform_edt(tc) / S
    w = 2 * d[sk]
    out['text_stroke_width_mm'] = dict(min=round(float(w.min()), 3), p1=round(float(np.percentile(w, 1)), 3),
                                       p5=round(float(np.percentile(w, 5)), 3), median=round(float(np.median(w)), 3),
                                       spec='>= 1.2 (太い線)。DejaVu Serif Bold の細線(0.55mm)は 最小 %.1f mm まで太らせた' % P['text_min_w'])
    return out, thin, gap


def stats(a):
    a = np.asarray(a)
    return dict(min=round(float(a.min()), 4), max=round(float(a.max()), 4), mean=round(float(a.mean()), 4),
                std=round(float(a.std()), 4))


# ----------------------------------------------------------------------------
# main
# ----------------------------------------------------------------------------
def main(art_only=False):
    t0 = time.time()
    os.makedirs(OUT, exist_ok=True)
    report = dict(params={k: (list(v) if isinstance(v, tuple) else v) for k, v in P.items()})
    log('外形...')
    outline = make_outline()
    peaks_r = max(math.hypot(x, y) for x, y in outline.exterior.coords)
    valley_r = min(math.hypot(x, y) for x, y in outline.exterior.coords)
    report['outline'] = dict(peak_radius=round(peaks_r, 3), valley_radius=round(valley_r, 3),
                             valley_depth=round(peaks_r - valley_r, 3), area_mm2=round(outline.area, 1))
    log('  peak R %.3f valley R %.3f' % (peaks_r, valley_r))
    log('高さ地図...')
    Hb, aux = build_cookie_height(outline)
    o_mask = aux['o_mask']
    d_out = ndi.distance_transform_edt(o_mask) / S
    out_g = np.where(o_mask, np.clip(Hb / P['D'], 0, 1), 0)
    Image.fromarray((out_g * 255).astype(np.uint8)).save(os.path.join(OUT, 'design_height.png'))
    np.save(os.path.join(OUT, 'design_height.npy'), Hb.astype(np.float16)) if False else None
    report['draft_design_map'] = draft_stats(Hb, d_out > 0.2, S)
    thin, thin_t, gap_m = thin_checks(Hb, o_mask, aux['text'], outline)
    report['thin_features'] = thin
    report['dots'] = aux['dots']
    Image.fromarray(shade(Hb, S, zscale=1.0, mask=o_mask)).resize((1400, 1400), Image.LANCZOS).save(
        os.path.join(OUT, 'design_preview.png'))
    log('  draft:', report['draft_design_map'])
    log('  thin:', thin)
    if art_only:
        return
    log('空気抜きの位置...')
    vents = pick_vents(Hb, aux, *P['vent_n'])
    log('  vents', [(round(float(a), 1), round(float(b), 1)) for a, b, *_ in vents])
    report['vents_cookie_xy'] = [(round(float(a), 2), round(float(b), 2)) for a, b, *_ in vents]
    report['vents_count'] = len(vents)
    report['vents_sites'] = [v[3] for v in vents]
    log('スタンプ...')
    st, F, xs, ys, zg, tf = make_stamp(Hb, outline, vents)
    log('  boolean done %.1fs tris %d' % (time.time() - t0, st.num_tri()))
    tol = P['simplify_tol']
    st_s = st.simplify(tol)
    log('  simplify -> tris', st_s.num_tri(), 'status', st_s.status())
    sv, sf = mesh_of(st_s)
    stamp_tm, p_stamp = save_stl('stamp.stl', sv, sf)
    log('抜き型...')
    cutter = make_cutter(outline)
    cv, cf = mesh_of(cutter)
    cutter_tm, p_cut = save_stl('cutter.stl', cv, cf)
    log('取っ手・シム...')
    knob = make_knob(); kv, kf = mesh_of(knob)
    knob_tm, p_knob = save_stl('knob.stl', kv, kf)
    shim = make_shim(outline); hv, hf_ = mesh_of(shim)
    shim_tm, p_shim = save_stl('shim_0.5mm.stl', hv, hf_)
    log('検査...')
    mesh_reports = [check_mesh(n, t, p) for n, t, p in (
        ('cutter.stl', cutter_tm, p_cut), ('stamp.stl', stamp_tm, p_stamp),
        ('knob.stl', knob_tm, p_knob), ('shim_0.5mm.stl', shim_tm, p_shim))]
    report['stl'] = mesh_reports
    for r in mesh_reports:
        log('  ', r)
    # すき間 (STL の断面から)
    zs = tf + 6.0
    d, inner, sp = ring_clearance(stamp_tm, cutter_tm, zs, 9.0)
    report['radial_clearance_mm'] = dict(spec='0.30 +- 0.02', section_z_stamp=zs, section_z_cutter_use=9.0, **stats(d),
                                         within_tolerance_percent=round(100.0 * float(np.mean(np.abs(d - P['clearance']) <= 0.02)), 2))
    log('  clearance', report['radial_clearance_mm'])
    # 地の面の高さ (押し終わり)
    top_z = stamp_tm.vertices[:, 2]
    cand = np.round(top_z[top_z > zg - 0.05] * 2000).astype(np.int64)
    flat_ground = float(np.bincount(cand - cand.min()).argmax() + cand.min()) / 2000.0     # 最も多い高さ = 平らな地の面
    cut_h = float(cutter_tm.vertices[:, 2].max() - cutter_tm.vertices[:, 2].min())
    ground_above_board = cut_h - (flat_ground - tf)
    report['depth_stop'] = dict(cutter_height=round(cut_h, 3), stamp_ground_z=round(flat_ground, 4),
                                flange_underside_to_ground=round(flat_ground - tf, 3),
                                ground_height_above_board=round(ground_above_board, 3),
                                with_shim=round(ground_above_board + P['shim_t'], 3),
                                relief_depth_no_shim=round(P['dough'] - ground_above_board, 3),
                                relief_depth_shim=round(P['dough'] - ground_above_board - P['shim_t'], 3))
    log('  depth stop', report['depth_stop'])
    # 組み合わせ: 干渉 (抜き型の座標: つば下面 z=0, 刃先 z=18)
    st_in = st_s.translate([0, 0, -tf])
    inter_cs = float((st_in ^ cutter).volume())
    st_shim = st_s.translate([0, 0, -tf - P['shim_t']])
    inter_cs_shim = float((st_shim ^ cutter).volume())
    shim_in = shim.translate([0, 0, -P['shim_t']])
    inter_sh = float((shim_in ^ cutter).volume()) + float((shim_in ^ st_shim).volume())
    knob_in = knob.translate([0, 0, -14.0])
    inter_k = float((knob_in ^ st_s).volume())
    peg_only = knob_in ^ mf.Manifold.cube((20, 20, 7)).translate([-10, -10, 0.02])
    gap_k = float(peg_only.min_gap(st_s, 2.0))
    fl_min = min(math.hypot(x, y) for x, y in outline.buffer(P['cutter_wall_root'] + P['cutter_flange_w'], 64).exterior.coords)
    report['assembly'] = dict(
        stamp_x_cutter_interference_mm3=round(inter_cs, 4), stamp_with_shim_x_cutter_interference_mm3=round(inter_cs_shim, 4),
        shim_interference_mm3=round(inter_sh, 4), knob_peg_x_stamp_interference_mm3=round(inter_k, 4),
        knob_peg_min_gap_mm=round(gap_k, 3), socket_square_mm=round(P['peg'] + 2 * P['peg_gap'], 3), peg_square_mm=P['peg'],
        stamp_flange_radius=P['stamp_flange_r'], cutter_flange_min_outer_radius=round(fl_min, 2),
        stamp_flange_fits_on_cutter_flange=bool(fl_min >= P['stamp_flange_r']))
    log('  assembly', report['assembly'])
    # スタンプの面 → クッキーの再現
    log('クッキーの再現 (スタンプ STL の面から)...')
    hrec, cover = recon_cookie_from_stamp(sv, sf, zg)
    inner_m = rasterize_geom(outline.buffer(-0.6, 64))
    err = (hrec - Hb)[inner_m]
    err_mir = (hrec - Hb[:, ::-1])[inner_m]
    cor = float(np.corrcoef(hrec[inner_m], Hb[inner_m])[0, 1])
    cor_m = float(np.corrcoef(hrec[inner_m], Hb[:, ::-1][inner_m])[0, 1])
    tmask = aux['text'] & inner_m
    cor_t = float(np.corrcoef(hrec[tmask], Hb[tmask])[0, 1]) if tmask.any() else 0.0
    # 文字の部分だけで 左右反転との比較 (文字領域の外接枠)
    ys_, xs_ = np.nonzero(aux['text'])
    box = (slice(ys_.min(), ys_.max() + 1), slice(xs_.min(), xs_.max() + 1))
    rec_t = hrec[box]; des_t = Hb[box]
    report['mirror_check'] = dict(
        recon_vs_design_rms_mm=round(float(np.sqrt((err ** 2).mean())), 4),
        recon_vs_design_p99_abs_mm=round(float(np.percentile(np.abs(err), 99)), 4),
        recon_vs_design_max_mm=round(float(np.abs(err).max()), 3),
        corr_with_design=round(cor, 4), corr_with_left_right_flipped_design=round(cor_m, 4),
        text_box_rms_vs_design=round(float(np.sqrt(((rec_t - des_t) ** 2).mean())), 4),
        text_box_rms_vs_flipped_design=round(float(np.sqrt(((rec_t - des_t[:, ::-1]) ** 2).mean())), 4),
        reads_correctly=bool(cor > cor_m + 0.05))
    log('  mirror', report['mirror_check'])
    omask = o_mask
    Image.fromarray(shade(hrec, S, mask=omask)).resize((1400, 1400), Image.LANCZOS).save(os.path.join(OUT, 'cookie_preview.png'))
    # スタンプの面
    Fm = F
    fm = rasterize_geom(outline.buffer(-P['clearance'], 64))
    Image.fromarray(shade(Fm[::-1], 1.0 / P['grid_mm'], base=(150, 170, 200), light=(-0.55, 0.6, 0.58),
                          mask=rasterize_geom_grid(outline.buffer(-P['clearance'], 64), xs, ys)[::-1])).resize(
        (1400, 1400), Image.LANCZOS).save(os.path.join(OUT, 'stamp_preview.png'))
    # 断面図
    assembly_figure(os.path.join(OUT, 'assembly_section.png'), F, xs, ys, zg, tf, outline, 0.0)
    # 抜き勾配: スタンプの面 (0.05mm 格子) から
    Hg = zg - F
    inner_g = rasterize_geom_grid(outline.buffer(-0.5, 64), xs, ys)
    report['draft_stamp_grid'] = draft_stats(Hg, inner_g, 1.0 / P['grid_mm'])
    log('  draft (stamp grid):', report['draft_stamp_grid'])
    report['elapsed_s'] = round(time.time() - t0, 1)
    with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2, default=float)
    log('done %.1fs' % report['elapsed_s'])


def rasterize_geom_grid(g, xs, ys):
    """格子 (xs,ys) 上で g の内側かどうか"""
    pitch = xs[1] - xs[0]
    n = len(xs)
    im = Image.new('L', (n * 4, len(ys) * 4), 0)
    dr = ImageDraw.Draw(im)
    geoms = [g] if g.geom_type == 'Polygon' else list(g.geoms)
    for p in geoms:
        dr.polygon([((x - xs[0]) / pitch * 4 + 2, (ys[-1] - y) / pitch * 4 + 2) for x, y in p.exterior.coords], fill=255)
    im = im.resize((n, len(ys)), Image.BOX)
    return (np.asarray(im) >= 128)[::-1]


if __name__ == '__main__':
    main(art_only='--art' in sys.argv)
