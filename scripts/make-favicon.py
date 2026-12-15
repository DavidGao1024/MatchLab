# -*- coding: utf-8 -*-
"""
make-favicon.py — 网站 icon「A · 字标金点」PNG 衍生物生成（本地资产工具，Pillow）

favicon.svg 是矢量主件（手写）；本脚本按同一几何在 512px 超采样画布上绘制，
降采样产出 favicon-32.png（32）与 apple-touch-icon.png（180，iOS 主屏满幅方底）。
几何与 public/favicon.svg 完全一致：viewBox 64，圆角 14，M 折线 (17,47)-(17,19)-(32,37)-(47,19)-(47,47)，
线宽 6.5 圆帽圆角，金点 (51,13) r5.5。

用法：python scripts/make-favicon.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
S = 512          # 超采样画布
K = S / 64       # viewBox 64 → 画布缩放


def draw_icon(rounded: bool) -> Image.Image:
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=14 * K, fill="#0c101b")
    else:
        d.rectangle([0, 0, S - 1, S - 1], fill="#0c101b")
    pts = [(17, 47), (17, 19), (32, 37), (47, 19), (47, 47)]
    pts = [(x * K, y * K) for x, y in pts]
    w = 6.5 * K
    d.line(pts, fill="#ffffff", width=int(w), joint="curve")
    # 圆帽：端点补圆
    r = w / 2
    for (x, y) in (pts[0], pts[-1]):
        d.ellipse([x - r, y - r, x + r, y + r], fill="#ffffff")
    cx, cy, cr = 51 * K, 13 * K, 5.5 * K
    d.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill="#fbbf24")
    return im


def main():
    big = draw_icon(rounded=True)
    big.resize((32, 32), Image.LANCZOS).save(ROOT / "public/favicon-32.png")
    full = draw_icon(rounded=False)
    full.resize((180, 180), Image.LANCZOS).save(ROOT / "public/apple-touch-icon.png")
    print("favicon-32.png + apple-touch-icon.png 已生成")


if __name__ == "__main__":
    main()
