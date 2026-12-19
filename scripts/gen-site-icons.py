#!/usr/bin/env python3
"""由正式隊徽產生站台圖示（2026-12-19 使用者提供隊徽後改版）。

來源：docs/assets/team-logo-original.jpg（圓形 WELCOME TO TEAM 7526 徽章，
592x592）。輸出：
- public/team-logo.png        512，圓外透明（官網頁首/頁尾/登入/門鎖/遊戲、JSON-LD logo）
- public/favicon.ico          真 ICO 16/32/48
- public/icon-192.png / icon-512.png   PWA any（白底）
- public/icon-maskable-512.png         PWA maskable（白底、徽章縮至安全區）
- public/apple-touch-icon.png 180 不透明方形（釘選主畫面）
- public/badge-96.png         推播 badge（徽章 alpha 形狀）
- public/og-image.png         1200x630 分享/搜尋縮圖（深藍底＋隊徽＋隊名）

用法：python3 scripts/gen-site-icons.py（需 Pillow）
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
SRC = os.path.join(ROOT, "docs", "assets", "team-logo-original.jpg")
FONT_BLACK = "/usr/share/fonts/truetype/noto/NotoSans-Black.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"
NAVY = (11, 18, 32, 255)
SKY = (125, 211, 252, 255)
WHITE = (255, 255, 255, 255)


def load_badge(size=1024):
    """裁正方形徽章、圓外透明，放大至 size 以利縮小品質。"""
    im = Image.open(SRC).convert("RGB")
    # 去白邊：找非白像素 bbox，補小邊距後取正方形
    gray = im.convert("L").point(lambda p: 255 if p < 235 else 0)
    bbox = gray.getbbox()
    if bbox:
        pad = 4
        x0 = max(0, bbox[0] - pad); y0 = max(0, bbox[1] - pad)
        x1 = min(im.width, bbox[2] + pad); y1 = min(im.height, bbox[3] + pad)
        side = max(x1 - x0, y1 - y0)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        x0 = max(0, min(cx - side // 2, im.width - side))
        y0 = max(0, min(cy - side // 2, im.height - side))
        im = im.crop((x0, y0, x0 + side, y0 + side))
    im = im.resize((size, size), Image.LANCZOS).convert("RGBA")
    # 圓形遮罩（徽章本身即圓形，圓外設透明，邊緣抗鋸齒）
    mask = Image.new("L", (size * 2, size * 2), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size * 2 - 1, size * 2 - 1], fill=255)
    im.putalpha(mask.resize((size, size), Image.LANCZOS))
    return im


def on_white(badge, size, scale=0.96):
    """白底方形圖示，徽章佔 scale 比例置中。"""
    canvas = Image.new("RGBA", (size, size), WHITE)
    inner = int(size * scale)
    b = badge.resize((inner, inner), Image.LANCZOS)
    canvas.alpha_composite(b, ((size - inner) // 2, (size - inner) // 2))
    return canvas


def og_image(badge):
    im = Image.new("RGBA", (1200, 630), NAVY)
    d = ImageDraw.Draw(im)
    d.ellipse([880, -260, 1420, 280], fill=(30, 64, 175, 255))
    d.ellipse([-200, 420, 320, 940], fill=(76, 29, 149, 255))
    b = badge.resize((500, 500), Image.LANCZOS)
    im.alpha_composite(b, (70, 65))
    x = 630
    f1 = ImageFont.truetype(FONT_BLACK, 76)
    f2 = ImageFont.truetype(FONT_BOLD, 44)
    f3 = ImageFont.truetype(FONT_BOLD, 34)
    d.text((x, 170), "FRC Team", font=f1, fill=WHITE)
    d.text((x, 258), "7526", font=ImageFont.truetype(FONT_BLACK, 110), fill=SKY)
    d.text((x, 392), "Welcome to Team", font=f2, fill=WHITE)
    d.text((x, 452), "frc7526.com", font=f3, fill=(148, 163, 184, 255))
    return im.convert("RGB")


def save_png(im, name):
    """量化至 256 色（徽章色票單純，視覺無損）大幅縮小檔案。"""
    im.quantize(colors=256, method=Image.FASTOCTREE).save(
        os.path.join(PUBLIC, name), optimize=True)


def main():
    badge = load_badge()
    save_png(badge.resize((512, 512), Image.LANCZOS), "team-logo.png")
    save_png(on_white(badge, 512), "icon-512.png")
    save_png(on_white(badge, 192), "icon-192.png")
    # maskable：安全區為中央 80% 圓，徽章縮至 78% 避免裁切
    save_png(on_white(badge, 512, scale=0.78), "icon-maskable-512.png")
    save_png(on_white(badge, 180, scale=0.98).convert("RGB"), "apple-touch-icon.png")
    save_png(badge.resize((96, 96), Image.LANCZOS), "badge-96.png")
    # favicon：小尺寸徽章細節糊，仍用隊徽（品牌一致）；量化壓至 <20KB
    fav = on_white(badge, 256, scale=1.0)
    fav.save(os.path.join(PUBLIC, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
    save_png(og_image(badge), "og-image.png")
    for name in ("team-logo.png", "favicon.ico", "apple-touch-icon.png",
                 "icon-192.png", "icon-512.png", "icon-maskable-512.png",
                 "badge-96.png", "og-image.png"):
        print(name, os.path.getsize(os.path.join(PUBLIC, name)), "bytes")


if __name__ == "__main__":
    main()
