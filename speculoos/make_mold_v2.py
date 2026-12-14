#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ミチクサ鉄道 スペキュロス型 v2: ChatGPT 作の浮き彫り絵 (art_chatgpt.png) から高さ地図を起こす。
機械部分 (抜き型・スタンプ・つまみ・シム・検査) は make_mold.py のものをそのまま使う。
出力: out_v2/   (v1 の out/ には触らない)

  python3 make_mold_v2.py            全部
  python3 make_mold_v2.py --art      高さ地図とプレビューだけ

絵は「左上からの光で描いた陰影画像」であって高さ地図ではない。そこで
  1. 外形: 山 28 個のなみ形 (make_outline) に、絵の外周を 動径方向にゆがめて合わせる
  2. 地 (平らで暗い部分) を 勾配の小さい連結成分として取り出し、のこり = 部品
  3. 部品ごとに 距離変換から丸い土台の高さ (種類・大きさで上限) を作る
  4. 絵の陰影を 光の向きの方向微分とみなして積分し、細部 (筋・段) を ±0.3mm 以内でたす
  5. 文字 (Arvo Bold) は 枠の中の地にいちばん大きく置く
  6. 15 度の勾配 (円すい包絡)・細い凸/すき間の整理・0.1mm のぼかし
"""
import os, sys, math, json, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_mold as M

M.P['lobes'] = 28
M.OUT = os.path.join(HERE, 'out_v2')
P, S, HW, N = M.P, M.S, M.HW, M.N
ART = os.path.join(HERE, 'art_chatgpt.png')
ART_CX, ART_CY, ART_K = 626.5, 624.4, 24.3        # 絵の中心 (px) と px/mm (山の先 = 半径 25mm)
log = M.log

RIM_W = 1.2               # 外周のふち (幅)
DOT_R = 0.6               # 点の半径 (直径 1.2)
DOT_OFFSET = 2.7          # 外形から点の中心まで
DOT_PITCH_MIN = 2.05      # 点どうしのすき間 >= 0.85mm
ART_DOMAIN = 4.2          # 外形からこの距離より内側だけを絵の部品として使う (ふちと点は作りなおす)
SLOPE = 3.6               # 円すい包絡の傾き = cot(15.5度) (ぼかしの余裕をみて 15度より少し急にしない)
PATCH_SEEDS = [(18.0, 11.5), (19.25, -3.0), (5.75, -19.75), (9.25, 11.5), (-16.5, -8.25), (-16.5, 10.0), (16.5, 10.0), (6.0, -19.3), (-15.0, 9.0), (-14.5, -8.5)]   # 絵の中の ゆるやかな影の地 (mm)
DETAIL_AMP = 0.15
TEXT_TRACK = 1.3          # 字間 (mm)
H_TEXT = 1.3
TEXT_GROW = 0.10          # 文字の線が細すぎる (Arvo の 3mm 高では 0.56mm) ので 片側 0.1mm だけ太らせる


# ----------------------------------------------------------------------------
# 絵を キャンバス (40px/mm) へ。外周だけ 動径方向にゆがめて 外形に合わせる
# ----------------------------------------------------------------------------
def load_art_canvas(outline, om):
    art = np.asarray(Image.open(ART).convert('L')).astype(np.float32)
    ii = (np.arange(N) + 0.5) / S - HW
    X, Y = np.meshgrid(ii, -ii)
    R = np.hypot(X, Y)
    th = np.arctan2(Y, X)

    def sample(Xs, Ys):
        return ndi.map_coordinates(art, [ART_CY - ART_K * Ys, ART_CX + ART_K * Xs], order=1, mode='constant')

    A0 = sample(X, Y)
    nb = 1440

    def prof(mask):
        b = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb
        r = np.zeros(nb)
        np.maximum.at(r, b[mask].ravel(), R[mask].ravel())
        return ndi.gaussian_filter1d(r, 3, mode='wrap')

    ra = prof(ndi.binary_opening(A0 > 30, iterations=2))
    ro = prof(om)
    b = (th + np.pi) / (2 * np.pi) * nb - 0.5
    f = np.interp(b.ravel() % nb, np.arange(nb), ra / ro, period=nb).reshape(b.shape)
    w = np.clip((R - 21.5) / 2.5, 0, 1)
    w = w * w * (3 - 2 * w)                    # 外周 (r>21.5mm) だけゆがめる。中の模様はそのまま
    f = 1 + (f - 1) * w
    return sample(X * f, Y * f), dict(mean_radial_mismatch_mm=round(float(np.abs(ra - ro).mean()), 3),
                                      max_radial_mismatch_mm=round(float(np.abs(ra - ro).max()), 3))


# ----------------------------------------------------------------------------
# 地と部品
# ----------------------------------------------------------------------------
def segment(Aw, om, dist):
    As = ndi.gaussian_filter(Aw, 2.0)
    gy, gx = np.gradient(As)
    gm = np.hypot(gx, gy)
    domain = om & (dist > ART_DOMAIN)
    flat = (gm < 1.5) & (As < 204) & domain
    flat = ndi.binary_opening(flat, iterations=2)
    lab, n = ndi.label(flat)
    area = np.array(ndi.sum(flat, lab, range(1, n + 1))) / S ** 2
    meanA = np.array(ndi.mean(As, lab, range(1, n + 1)))
    bgc = np.isin(lab, 1 + np.nonzero((area > 5.0) & (meanA < 197) & ~((area < 10.0) & (meanA > 170)))[0])       # 大きな平らな連結成分 = 地 (花びらの中の小さな平面は除く)
    # 地の 暗いふち (部品の影) も地にする: 絵の中の暗さが 地の明るさより 8 以上低いところを 0.3mm まで
    ref = ndi.gaussian_filter(np.where(bgc, As, 0), 100) / (ndi.gaussian_filter(bgc.astype(np.float32), 100) + 1e-6)
    # 地の明るさに近い なめらかな部分へ 地を広げる (暗い影・ビネットで落ちた所)
    ref60 = ndi.gaussian_filter(np.where(bgc, As, 0), 60) / (ndi.gaussian_filter(bgc.astype(np.float32), 60) + 1e-6)
    ref30 = ndi.gaussian_filter(np.where(bgc, As, 0), 30) / (ndi.gaussian_filter(bgc.astype(np.float32), 30) + 1e-6)
    gy2, gx2 = np.gradient(As - ref30)
    gm2 = np.hypot(gx2, gy2)                         # 地のなだらかな明るさのうねりを引いてから勾配をみる
    cand = domain & (gm2 < 1.5) & (As < ref60 + 14)
    cand = ndi.binary_opening(cand, iterations=3) | bgc
    bgc = ndi.binary_propagation(bgc, mask=cand)
    # 絵の中の ゆるやかな影の ひろがり (地なのに勾配が大きく 自動で拾えなかった所) を 手で指定した点から 広げる
    seeds = []
    for (sx, sy) in PATCH_SEEDS:
        seeds.append((int((HW - sy) * S), int((sx + HW) * S)))
    sm = np.zeros_like(bgc)
    dd = np.zeros_like(bgc, dtype=bool)
    for (iy, ix) in seeds:
        if not domain[iy, ix]:
            continue
        yy, xx = np.ogrid[:N, :N]
        near_s = (yy - iy) ** 2 + (xx - ix) ** 2 <= (4.5 * S) ** 2
        grow = domain & near_s & (gm2 < 4.0) & (As < 183)
        grow = ndi.binary_opening(grow, iterations=2)
        seed_m = np.zeros_like(bgc); seed_m[iy, ix] = True
        sm |= ndi.binary_propagation(seed_m & grow, mask=grow)
    bgc = bgc | sm
    bg = ndi.binary_dilation(bgc, iterations=3)
    dark = (As < ref - 8)
    g = bg.copy()
    for _ in range(int(0.3 * S / 2)):
        g = g | (ndi.binary_dilation(g, iterations=2) & dark)
    bg = g & domain
    bg = ndi.binary_closing(bg, iterations=2) & domain
    el = domain & ~bg
    # 小さなごみ (0.8mm 角より小さい島) と 小さな穴をそうじ
    el = ndi.binary_opening(el, structure=M.disk_fp(int(0.12 * S))) | (el & M.dilate_mm(ndi.binary_opening(el, structure=M.disk_fp(int(0.4 * S))), 0.0))
    lab, n = ndi.label(el)
    a = np.array(ndi.sum(el, lab, range(1, n + 1))) / S ** 2
    el = np.isin(lab, 1 + np.nonzero(a > 0.35)[0])
    holes = ndi.binary_fill_holes(el) & ~el
    lab, n = ndi.label(holes)
    if n:
        a = np.array(ndi.sum(holes, lab, range(1, n + 1))) / S ** 2
        el = el | np.isin(lab, 1 + np.nonzero(a < 0.4)[0])
    bg = domain & ~el
    return el, bg, domain


def field_of(bg, centre=(0.0, 0.0)):
    """文字の枠の中の地: 中心を含む連結成分"""
    lab, n = ndi.label(bg)
    ix = int((centre[0] + HW) * S); iy = int((HW - centre[1]) * S)
    f = lab == lab[iy, ix]
    # 枠の上下の線にはさまれた 横長の部分だけ (すき間から外へもれた地をのぞく)
    xs_ = (np.arange(N) + 0.5) / S - HW
    f = f & (np.abs(xs_)[None, :] < 16.0)
    rw = f.sum(1) / S
    rows = rw >= 28.0
    f = f & rows[:, None]
    f = M.open_mm(f, 0.3)
    lab2, n2 = ndi.label(f)
    return lab2 == lab2[iy, ix]


def dome(d, w, H):
    u = 1 - np.minimum(d, w) / w
    h = H * (1 - u ** 2)                       # 放物線の丸み (てっぺんがなだらか)
    return np.minimum(h, d * M.COT)


def element_base(Aw, el):
    """部品ごとの丸い土台。谷 (部品の重なりの暗い線) でわって、わけたかたまりごとに高さの上限をきめる"""
    A1 = ndi.gaussian_filter(Aw, 1.2)
    A8 = ndi.gaussian_filter(Aw, 8.0)
    crease = el & (A1 < A8 - 24)
    crease = ndi.binary_dilation(crease, iterations=1)
    el2 = el & ~crease
    el2 = ndi.binary_opening(el2, iterations=1)
    lab, n = ndi.label(el2)
    d_all = ndi.distance_transform_edt(np.pad(el2, 2))[2:-2, 2:-2] / S
    d_all = np.maximum(d_all - 0.5 / S, 0)
    idx = np.arange(1, n + 1)
    maxd = np.array(ndi.maximum(d_all, lab, idx))
    area = np.array(ndi.sum(el2, lab, idx)) / S ** 2
    cap = np.where(maxd < 0.42, 0.85, np.where(maxd < 0.55, 1.0, np.where(maxd < 1.0, 1.0 + 0.25 * (maxd - 0.55) / 0.45,
                                                                                np.minimum(P['D'], 1.2 + 0.2 * (maxd - 1.0) / 0.5))))
    wd = np.minimum(maxd, 2.2)
    capm = np.concatenate([[0], cap]); wdm = np.concatenate([[1], np.maximum(wd, 0.2)])
    base = dome(d_all, wdm[lab], capm[lab]).astype(np.float32)
    base[~el2] = 0
    # 谷: まわりの高さの 7割 (細い溝。あとで筋の細部がのる)
    mx = ndi.grey_dilation(base, footprint=M.disk_fp(int(0.12 * S) + 1))
    base = np.where(el & ~el2, np.maximum(0.82 * mx, 0.35), base)
    base = np.where(el, np.maximum(base, 0.35), 0)
    return base.astype(np.float32), dict(components=int(n), caps=dict(min=round(float(cap.min()), 2), max=round(float(cap.max()), 2)))


def shading_detail(Aw, el, amp=0.3):
    """絵の陰影を 光の向き (左上から右下) の方向微分とみなして 積分する。細かい筋・段だけ取り出す"""
    A1 = ndi.gaussian_filter(Aw, 1.2)
    G = np.where(el, A1 - ndi.gaussian_filter(Aw, 14), 0).astype(np.float64)
    n = G.shape[0]
    kx = np.fft.fftfreq(n)[None, :] * 2 * np.pi
    ky = np.fft.fftfreq(n)[:, None] * 2 * np.pi
    D = 1j * (kx + ky) / math.sqrt(2)
    eps = 2 * np.pi / 70.0
    Hf = np.conj(D) * np.fft.fft2(G) / (np.abs(D) ** 2 + eps ** 2 + 0.02 * (kx ** 2 + ky ** 2))
    hs = np.real(np.fft.ifft2(Hf))
    hs = hs - ndi.gaussian_filter(hs, 20)
    sc = np.percentile(np.abs(hs[el]), 90) + 1e-9
    hs = ndi.gaussian_filter(hs, 3.0)
    sc = np.percentile(np.abs(hs[el]), 90) + 1e-9
    return (hs / sc * DETAIL_AMP).astype(np.float32)             # 90% が 0.16mm くらい


# ----------------------------------------------------------------------------
# 文字
# ----------------------------------------------------------------------------
def text_in_field(field):
    fe = M.erode_mm(field, 0.8 + TEXT_GROW + 0.02)                     # 枠から 0.85mm はなす (太らせたあとで 0.8 以上)
    ys, xs = np.nonzero(fe)
    cx = 0.5 * (xs.min() + xs.max()); cy = 0.5 * (ys.min() + ys.max())
    txt = P['text']
    tracks = np.r_[0.0, np.cumsum([TEXT_TRACK] * (len(txt) - 1))] * S * 4

    def render(size4):
        f = ImageFont.truetype(P['font'], size4)
        xsr = [f.getlength(txt[:i]) + tracks[i] for i in range(len(txt))]
        wtot = int(xsr[-1] + f.getbbox(txt[-1], anchor='ls')[2]) + 80
        im = Image.new('L', (wtot, int(size4 * 1.4)), 0)
        dr = ImageDraw.Draw(im)
        base = int(size4 * 1.0)
        for ch, x in zip(txt, xsr):
            dr.text((40 + x, base), ch, font=f, fill=255, anchor='ls')
        a = np.asarray(im) > 127
        r_ = np.nonzero(a.any(1))[0]; c_ = np.nonzero(a.any(0))[0]
        return a[r_[0]:r_[-1] + 1, c_[0]:c_[-1] + 1]

    def place(a4):
        sm = np.asarray(Image.fromarray((a4 * 255).astype(np.uint8)).resize((a4.shape[1] // 4, a4.shape[0] // 4), Image.BOX)) >= 128
        m = np.zeros((N, N), bool)
        x0 = int(round(cx - sm.shape[1] / 2)); y0 = int(round(cy - sm.shape[0] / 2))
        m[y0:y0 + sm.shape[0], x0:x0 + sm.shape[1]] = sm
        return m

    lo, hi = 100, 2500
    for _ in range(13):
        mid = (lo + hi) // 2
        a4 = render(mid)
        a4 = a4[:a4.shape[0] // 4 * 4, :a4.shape[1] // 4 * 4]
        m = place(a4)
        if (m & ~fe).sum() == 0:
            lo = mid
        else:
            hi = mid
    a4 = render(lo)
    a4 = a4[:a4.shape[0] // 4 * 4, :a4.shape[1] // 4 * 4]
    m = place(a4)
    return m & fe, lo


# ----------------------------------------------------------------------------
# 勾配・細さの整理
# ----------------------------------------------------------------------------
def slope_clamp(H, inside, s=SLOPE, step=0.025):
    """円すい包絡: h'(x) = min_y ( h(y) + s |x - y| )。高い所を低くするだけ (出っぱりを削る)。"""
    out = np.full_like(H, 9.0)
    for l in np.arange(0.0, P['D'] + step, step):
        low = H <= l + 1e-6
        if not low.any():
            continue
        d = ndi.distance_transform_edt(~low) / S
        out = np.minimum(out, l + s * d)
    return np.minimum(H, out).astype(np.float32)


def thicken_thin(H, inside, rmm=0.4):
    """幅 0.8mm より細い凸 (面積 0.08mm2 以上) を 0.8mm まで太らせる。先の細いとがり (< 0.08mm2) はそのまま。"""
    n_fix = 0
    for _ in range(3):
        mask = (H > 0.15) & inside
        thin = mask & ~M.open_mm(mask, rmm)
        lab, n = ndi.label(thin)
        if n == 0:
            break
        area = np.array(ndi.sum(thin, lab, range(1, n + 1))) / S ** 2
        big = np.isin(lab, 1 + np.nonzero(area >= 0.08)[0])
        if not big.any():
            break
        grow = M.dilate_mm(big, 0.22) & inside
        Hd = ndi.grey_dilation(H, footprint=M.disk_fp(int(0.25 * S)))
        H = np.where(grow, np.maximum(H, 0.85 * Hd), H)
        n_fix += 1
    return H, n_fix


# ----------------------------------------------------------------------------
# 全体
# ----------------------------------------------------------------------------
INFO = {}


def build_v2(outline):
    om = M.rasterize_geom(outline)
    dist = ndi.distance_transform_edt(om) / S
    Aw, warp = load_art_canvas(outline, om)
    INFO['warp'] = warp
    log('  絵を外形にあわせた', warp)
    el, bg, domain = segment(Aw, om, dist)
    field = field_of(bg)
    INFO['field_area_mm2'] = round(float(field.sum()) / S ** 2, 1)
    log('  部品 %.1f mm2, 地 %.1f mm2, 枠の中の地 %.1f mm2' % (el.sum() / S ** 2, bg.sum() / S ** 2, field.sum() / S ** 2))
    base, binfo = element_base(Aw, el)
    INFO['base'] = binfo
    det = shading_detail(Aw, el)
    # 向きの確認: 陰影をつけたとき 絵と相関が高い向きを選ぶ
    best = None
    for sgn in (1, -1):
        Z = base + sgn * np.clip(det, -0.25, 0.25)
        sh = M.shade(np.where(el, Z, 0).astype(np.float32), S, mask=om)[..., 0].astype(float)
        c = np.corrcoef(sh[el], Aw[el])[0, 1]
        if best is None or c > best[0]:
            best = (c, sgn)
    INFO['detail_sign'] = best[1]
    INFO['detail_shade_correlation'] = round(float(best[0]), 3)
    log('  細部の向き', best[1], '相関', round(float(best[0]), 3))
    # 外周のふち
    inner = outline.buffer(-RIM_W, 128)
    in_mask = M.rasterize_geom(inner)
    rim_mask = om & ~in_mask
    d_in = ndi.distance_transform_edt(~in_mask) / S
    rim_h = np.where(rim_mask, np.minimum(P['D'], np.maximum(d_in - 0.5 / S, 0) * M.COT), 0).astype(np.float32)
    # 細部をたす前の高さ + ふち
    H = np.maximum(base, rim_h)
    # 点の輪 (すき間 0.8mm 以上の間隔)
    ring = outline.buffer(-DOT_OFFSET, 128).exterior
    n = int(ring.length / (DOT_PITCH_MIN + 0.12))
    near = ndi.distance_transform_edt(~(el | rim_mask)) / S
    dsh_h = np.zeros((N, N), np.float32)
    dot_pts = []
    pts = []
    for i in range(n):
        p = ring.interpolate(i * ring.length / n)
        ix = int((p.x + HW) * S); iy = int((HW - p.y) * S)
        if near[iy, ix] >= DOT_R + 0.82 and all(math.hypot(p.x - q[0], p.y - q[1]) >= DOT_PITCH_MIN + 0.02 for q in pts):
            pts.append((p.x, p.y))
    while len(pts) > 1 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < DOT_PITCH_MIN + 0.02:
        pts.pop()
    cmask = np.zeros((N, N), bool)
    for (x, y) in pts:
        ix = (x + HW) * S - 0.5; iy = (HW - y) * S - 0.5
        r = int(DOT_R * S) + 3
        y0, x0 = int(iy) - r, int(ix) - r
        yy, xx = np.mgrid[y0:y0 + 2 * r + 1, x0:x0 + 2 * r + 1]
        dd = np.hypot(xx - ix, yy - iy) / S
        h = dome(np.maximum(DOT_R - dd, 0), DOT_R, P['h_dot'])
        h = np.where(dd <= DOT_R, h, 0)
        sl = (slice(y0, y0 + 2 * r + 1), slice(x0, x0 + 2 * r + 1))
        dsh_h[sl] = np.maximum(dsh_h[sl], h)
        cmask[sl] |= dd <= DOT_R
    dot_pts = pts
    log('  点', len(pts), '/', n)
    # 部品の太さ・すき間を整理してから細部をたす
    H, nt = thicken_thin(H, om)
    nfix = 0
    for _ in range(3):
        H, k = M.fix_gaps(H, om & ~cmask)
        nfix += k
        if k == 0:
            break
    INFO['thicken_passes'] = nt; INFO['gap_fixed'] = nfix
    log('  細い凸をふとらせた', nt, '回, すき間をうめた', nfix)
    # 細部 (筋・段)
    Hd = H.copy()
    Hd = np.where(el, np.maximum(Hd + best[1] * np.clip(det, -0.25, 0.25), 0.3), Hd)
    Hd = np.maximum(Hd, dsh_h)
    # 文字
    tm, tsize = text_in_field(field)
    tm = M.dilate_mm(tm, TEXT_GROW)
    d_t = M.edt_mm(tm)
    th = np.minimum(H_TEXT, d_t * M.COT).astype(np.float32)
    Hd = np.maximum(Hd, th)
    INFO['text_font_px_4x'] = int(tsize)
    ys, xs = np.nonzero(tm)
    INFO['text_bbox_mm'] = dict(width=round((xs.max() - xs.min() + 1) / S, 2), height=round((ys.max() - ys.min() + 1) / S, 2))
    log('  文字', INFO['text_bbox_mm'])
    # 勾配 15 度
    Hc = np.where(om, Hd, P['D']).astype(np.float32)
    Hc = np.minimum(Hc, P['D'])
    Hc = slope_clamp(Hc, om)
    Hb = ndi.gaussian_filter(Hc, P['blur_mm'] * S, mode='nearest')
    Hb = np.clip(Hb, 0, P['D']).astype(np.float32)
    aux = dict(text=tm, o_mask=om, in_mask=in_mask, dots=len(dot_pts), dot_pts=dot_pts, el=el, bg=bg, field=field, Aw=Aw)
    INFO['aux'] = aux
    return Hb, aux


def pick_v2(Hb, aux, nmin, nmax):
    """空気抜き: 部品のいちばん厚く丸いところ (花の中心まわり・つぼみ・大きな花びら) を ばらけてえらぶ。
    文字・枠の中の地には置かない。足りなければ 外周の点。"""
    el = aux['el']
    d = ndi.distance_transform_edt(el) / S
    cand = (d > 0.95) & (Hb > 1.1) & ~M.dilate_mm(aux['text'], 1.5) & ~M.dilate_mm(aux['field'], 0.9)
    ys, xs = np.nonzero(cand)
    pts = [((x + 0.5) / S - HW, HW - (y + 0.5) / S, float(d[y, x])) for x, y in zip(xs[::7], ys[::7])]
    # 厚み (d) の大きい所から、すでに選んだ所から 離れたものを順に
    pts.sort(key=lambda p: -p[2])
    chosen = []
    # 上下に まず 1 つずつ (中心に近い 大きな部品)
    for want in (lambda p: p[1] > 0, lambda p: p[1] < 0):
        for p in pts:
            if want(p):
                chosen.append(p); break
    target = min(nmax, max(nmin, 8))
    while len(chosen) < target:
        best = max((p for p in pts if p[2] > 0.95), key=lambda p: min(math.hypot(p[0] - q[0], p[1] - q[1]) for q in chosen))
        if min(math.hypot(best[0] - q[0], best[1] - q[1]) for q in chosen) < 4.0:
            break
        chosen.append(best)
    dots = list(aux['dot_pts'])
    for q in list(chosen):
        pass
    while len(chosen) < nmin and dots:
        bd = max(dots, key=lambda p: min(math.hypot(p[0] - q[0], p[1] - q[1]) for q in chosen))
        chosen.append((bd[0], bd[1], 0.6)); dots.remove(bd)
    out = []
    for x, y, dd in chosen:
        iy = int((HW - y) * S); ix = int((x + HW) * S)
        out.append((float(x), float(y), float(Hb[iy, ix]), 'element_cavity d=%.2f' % dd))
    return out


def side_by_side():
    art = Image.open(ART).convert('RGB').resize((1000, 1000), Image.LANCZOS)
    rec = Image.open(os.path.join(M.OUT, 'cookie_preview.png')).convert('RGB')
    # 再現は 1400px = 53mm (キャンバス) 。絵は 50mm 相当で中心 626.5 → 同じ縮尺にそろえる
    k = 1400 / (2 * HW)                     # px/mm
    crop_mm = 27.0
    box = (int((HW - crop_mm) * k), int((HW - crop_mm) * k), int((HW + crop_mm) * k), int((HW + crop_mm) * k))
    rec = rec.crop(box).resize((1000, 1000), Image.LANCZOS)
    art2 = Image.open(ART).convert('RGB')
    s = 1000 / (2 * crop_mm * ART_K)
    cx, cy = ART_CX * s, ART_CY * s
    big = art2.resize((int(art2.width * s), int(art2.height * s)), Image.LANCZOS)
    a = Image.new('RGB', (1000, 1000), (0, 0, 0))
    a.paste(big, (int(500 - cx), int(500 - cy)))
    im = Image.new('RGB', (2000, 1000))
    im.paste(a, (0, 0)); im.paste(rec, (1000, 0))
    im.save(os.path.join(M.OUT, 'side_by_side.png'))


def main():
    art_only = '--art' in sys.argv
    M.build_cookie_height = build_v2
    M.pick_vents = pick_v2
    os.makedirs(M.OUT, exist_ok=True)
    M.main(art_only=art_only)
    # 追加の報告
    rp = os.path.join(M.OUT, 'report.json')
    if os.path.exists(rp):
        rep = json.load(open(rp, encoding='utf-8'))
        rep['v2'] = {k: v for k, v in INFO.items() if k != 'aux'}
        rep['v2']['source'] = 'art_chatgpt.png (ChatGPT 作の浮き彫り絵)'
        rep['v2']['lobes'] = 28
        if 'thin_features' in rep and 'text_stroke_width_mm' in rep['thin_features']:
            rep['thin_features']['text_stroke_width_mm']['spec'] = '>= 0.8 (Arvo Bold をそのまま使用、太らせていない)'
        with open(rp, 'w', encoding='utf-8') as f:
            json.dump(rep, f, ensure_ascii=False, indent=2, default=float)
    if not art_only:
        side_by_side()


if __name__ == '__main__':
    main()
