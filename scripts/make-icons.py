#!/usr/bin/env python3
"""Generate PWA icons (192/512) with PIL — accent square, white N + dot."""
import pathlib

from PIL import Image, ImageDraw, ImageFont

OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "icons"
ACCENT = (47, 75, 199)  # #2f4bc7


def load_font(size):
    candidates = [
        "/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except Exception:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def make(size):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    radius = int(size * 0.22)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=ACCENT)
    font = load_font(int(size * 0.52))
    text = "N"
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text(
        ((size - tw) / 2 - bbox[0], (size - th) / 2 - bbox[1]),
        text,
        font=font,
        fill=(255, 255, 255),
    )
    dot_r = int(size * 0.055)
    cx, cy = int(size * 0.72), int(size * 0.30)
    d.ellipse([cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r], fill=(255, 255, 255))
    return img


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    img512 = make(512)
    img512.save(OUT / "icon-512.png")
    img512.resize((192, 192), Image.LANCZOS).save(OUT / "icon-192.png")
    print("wrote", OUT / "icon-512.png", OUT / "icon-192.png")


if __name__ == "__main__":
    main()
