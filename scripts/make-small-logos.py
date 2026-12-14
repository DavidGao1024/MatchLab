# -*- coding: utf-8 -*-
"""
make-small-logos.py — 队徽/联赛徽标小尺寸变体生成器（本地资产工具，非抓取脚本）

背景：public/logos/ 与 public/leagues/ 存的是 500×500 / 512×512 原图（平均 62KB），
而前端最大显示尺寸只有 64px（TeamLogo）/ 22px（LeagueLogo）。跨境慢线路上
原图体积超配 10–100 倍，积分榜一页队徽要下 1MB+。本工具生成 128px 的
WebP + PNG 双变体到 {logos,leagues}/sm/，前端优先加载小图、失败回退原图。

注意：
- 本脚本是「一次性/增量本地资产加工」，不进 GitHub Actions 抓取管线，
  因此不受「抓取脚本零依赖（仅 Node 内置）」约定约束；依赖 Pillow，
  用 DSH 捆绑 Python 或任意装有 Pillow 的 Python 运行。
- 将来 fetch-logos.js 新增队徽后，需重跑本脚本补小图变体；
  前端对缺失变体有回退（自动落回原图），不会破图。
- 幂等：输出与已有文件字节一致时不重写（避免无谓的 git 变更）。

用法：
  python scripts/make-small-logos.py            # 全量（logos + leagues）
  python scripts/make-small-logos.py --dry-run  # 只统计，不写文件
"""

import argparse
import io
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TARGET = 128          # 覆盖最大显示 64px 的 2x retina
WEBP_QUALITY = 82
DIRS = ["public/logos", "public/leagues"]


def render_variants(src_path: Path):
    """返回 (webp_bytes, png_bytes)；非正方形源图按透明底补成正方形。"""
    with Image.open(src_path) as im:
        im = im.convert("RGBA")
        if im.width != im.height:
            side = max(im.width, im.height)
            canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
            im = canvas
        im = im.resize((TARGET, TARGET), Image.LANCZOS)

        webp_buf = io.BytesIO()
        im.save(webp_buf, format="WEBP", quality=WEBP_QUALITY, method=6)

        png_buf = io.BytesIO()
        im.save(png_buf, format="PNG", optimize=True)

        return webp_buf.getvalue(), png_buf.getvalue()


def write_if_changed(out_path: Path, data: bytes, dry_run: bool) -> bool:
    """字节一致不重写；返回是否（或将要）写入。"""
    if out_path.exists() and out_path.read_bytes() == data:
        return False
    if not dry_run:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(data)
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="生成 128px 队徽/联赛徽标小图变体")
    parser.add_argument("--dry-run", action="store_true", help="只统计不写文件")
    args = parser.parse_args()

    total_src = total_webp = total_png = 0
    n_src = n_written = 0
    worst = []

    for d in DIRS:
        src_dir = ROOT / d
        if not src_dir.is_dir():
            print(f"[跳过] 目录不存在: {d}")
            continue
        out_dir = src_dir / "sm"
        for src_path in sorted(src_dir.glob("*.png")):
            webp, png = render_variants(src_path)
            w1 = write_if_changed(out_dir / (src_path.stem + ".webp"), webp, args.dry_run)
            w2 = write_if_changed(out_dir / (src_path.stem + ".png"), png, args.dry_run)
            n_src += 1
            n_written += int(w1) + int(w2)
            total_src += src_path.stat().st_size
            total_webp += len(webp)
            total_png += len(png)
            worst.append((len(webp), src_path.name))

    worst.sort(reverse=True)
    kb = lambda b: b / 1024
    print(f"源图: {n_src} 张, 共 {kb(total_src):.0f} KB, 平均 {kb(total_src / max(n_src, 1)):.1f} KB")
    print(f"WebP(128px): 共 {kb(total_webp):.0f} KB, 平均 {kb(total_webp / max(n_src, 1)):.1f} KB")
    print(f"PNG (128px): 共 {kb(total_png):.0f} KB, 平均 {kb(total_png / max(n_src, 1)):.1f} KB")
    print(f"写入/更新文件: {n_written}{'（dry-run 未落盘）' if args.dry_run else ''}")
    print("最大的5张 WebP:", ", ".join(f"{name} {kb(s):.1f}KB" for s, name in worst[:5]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
