#!/usr/bin/env python3
"""產生站台圖示（favicon / apple-touch / 推播 icon / badge）。

背景：舊 public/favicon.ico 其實是建站工具預設的紫色「d」512x512 PNG
（89,865 bytes）冒充 .ico，且 index.html 沒有任何 icon link。
隊上尚無正式 logo 檔（CMS logoData 亦為 null），故以 og-image 既有
視覺語言（深藍底 #0b1220、天藍字、藍/紫裝飾圓）產生暫代 7526 圖示；
隊上提供正式 logo 後，改本腳本的繪圖部分重新產生即可。

用法：python3 scripts/gen-site-icons.py（需 Pillow 與 Noto Sans Black）
輸出：public/favicon.ico（真 ICO，16/32/48）、public/apple-touch-icon.png
（180，不透明方形）、public/icon-192.png、public/icon-512.png、
public/badge-96.png（推播 badge 用白字透明底）。
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
FONT = "/usr/share/fonts/truetype/noto/NotoSans-Black.ttf"

NAVY = (11, 18, 32, 255)      # theme-color dark / og-image 底色
SKY = (125, 211, 252, 255)    # og-image「FRC Team 7526」天藍
WHITE = (255, 255, 255, 255)
BLUE = (30, 64, 175, 255)     # og-image 右上裝飾圓
PURPLE = (76, 29, 149, 255)   # og-image 左下裝飾圓


def base(rounded=True):
    """512x512 底圖；rounded=False 為 apple-touch 用的不透明方形。"""
    im = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle([0, 0, 511, 511], radius=104, fill=NAVY)
    else:
        d.rectangle([0, 0, 511, 511], fill=NAVY)
    deco = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    dd.ellipse([330, -190, 690, 170], fill=BLUE)
    dd.ellipse([-220, 360, 140, 720], fill=PURPLE)
    mask = Image.new("L", (512, 512), 0)
    md = ImageDraw.Draw(mask)
    if rounded:
        md.rounded_rectangle([0, 0, 511, 511], radius=104, fill=255)
    else:
        md.rectangle([0, 0, 511, 511], fill=255)
    alpha = Image.composite(deco.split()[3], Image.new("L", (512, 512), 0), mask)
    im.paste(deco, (0, 0), alpha)
    return im


def center_text(draw, cy, text, size, fill):
    font = ImageFont.truetype(FONT, size)
    bb = draw.textbbox((0, 0), text, font=font)
    draw.text(
        ((512 - (bb[2] - bb[0])) / 2 - bb[0], cy - (bb[3] - bb[1]) / 2 - bb[1]),
        text, font=font, fill=fill,
    )


def draw_7526(im):
    """兩行 75/26：16px 分頁圖示下仍可讀（單行 7526 會糊成一團）。"""
    d = ImageDraw.Draw(im)
    center_text(d, 152, "75", 230, SKY)
    center_text(d, 368, "26", 230, WHITE)
    return im


def main():
    icon = draw_7526(base(rounded=True))
    icon.save(os.path.join(PUBLIC, "icon-512.png"), optimize=True)
    icon.resize((192, 192), Image.LANCZOS).save(
        os.path.join(PUBLIC, "icon-192.png"), optimize=True)
    # 真 ICO（內含 16/32/48 PNG），取代舊的 512 PNG 冒充檔
    icon.save(os.path.join(PUBLIC, "favicon.ico"),
              sizes=[(16, 16), (32, 32), (48, 48)])
    # apple-touch：iOS 自行裁圓角，須不透明方形
    apple = draw_7526(base(rounded=False))
    apple.resize((180, 180), Image.LANCZOS).convert("RGB").save(
        os.path.join(PUBLIC, "apple-touch-icon.png"), optimize=True)
    # 推播 badge：Android 只取 alpha 形狀，須白字透明底
    badge = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    d = ImageDraw.Draw(badge)
    center_text(d, 152, "75", 230, WHITE)
    center_text(d, 368, "26", 230, WHITE)
    badge.resize((96, 96), Image.LANCZOS).save(
        os.path.join(PUBLIC, "badge-96.png"), optimize=True)
    for name in ("favicon.ico", "apple-touch-icon.png", "icon-192.png",
                 "icon-512.png", "badge-96.png"):
        path = os.path.join(PUBLIC, name)
        print(name, os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
