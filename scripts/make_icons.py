"""사이트 아이콘(군용 철모) 생성: site/icons/ 에 SVG와 PNG 여러 크기.
구글 검색 결과의 사이트 아이콘은 48px의 배수(48·96·192)를 권장한다. 공식 휘장·계급장은 쓰지 않는다.
필요할 때만 실행: python scripts/make_icons.py  (Pillow 필요, 빌드·Actions에는 필요 없음)
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'site' / 'icons'
BG = '#1e1e2e'
DOME, SHINE, BRIM, STRAP, BUCKLE = '#7d9447', '#9db469', '#5b6e30', '#a9824f', '#d9c08f'

# 32×32 좌표계
DOME_BOX = (5.0, 6.0, 27.0, 28.0)            # 위쪽 반원만 사용 (중심 y=17)
BRIM_BOX = (3.4, 15.8, 28.6, 19.4)           # 둥근 사각형 챙
STRAP_BOX = (8.6, 11.2, 23.4, 27.6)          # 아래쪽 반원 턱끈
STRAP_W = 1.5
BUCKLE_BOX = (18.4, 25.1, 21.2, 27.0)


def svg():
    x0, y0, x1, y1 = DOME_BOX
    rx, ry, cy = (x1 - x0) / 2, (y1 - y0) / 2, (y0 + y1) / 2
    bx0, by0, bx1, by1 = BRIM_BOX
    sx0, sy0, sx1, sy1 = STRAP_BOX
    srx, sry, scy = (sx1 - sx0) / 2, (sy1 - sy0) / 2, (sy0 + sy1) / 2
    k0, k1, k2, k3 = BUCKLE_BOX
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
            f'<rect width="32" height="32" rx="7" fill="{BG}"/>'
            f'<path d="M{sx0:g} {scy:g} A{srx:g} {sry:g} 0 0 0 {sx1:g} {scy:g}" fill="none" stroke="{STRAP}" stroke-width="{STRAP_W}" stroke-linecap="round"/>'
            f'<rect x="{k0:g}" y="{k1:g}" width="{k2 - k0:g}" height="{k3 - k1:g}" rx="0.5" fill="none" stroke="{BUCKLE}" stroke-width="0.9"/>'
            f'<path d="M{x0:g} {cy:g} A{rx:g} {ry:g} 0 0 1 {x1:g} {cy:g} Z" fill="{DOME}"/>'
            f'<path d="M9.2 13.2 A8.4 8.4 0 0 1 14.6 8.4" fill="none" stroke="{SHINE}" stroke-width="1.3" stroke-linecap="round"/>'
            f'<rect x="{bx0:g}" y="{by0:g}" width="{bx1 - bx0:g}" height="{by1 - by0:g}" rx="1.6" fill="{BRIM}"/></svg>')


def png(size):
    k = 16
    S = size * k
    f = S / 32
    box = lambda b: [b[0] * f, b[1] * f, b[2] * f, b[3] * f]
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=7 * f, fill=BG)
    d.arc(box(STRAP_BOX), 0, 180, fill=STRAP, width=round(STRAP_W * f))        # 턱끈
    d.rounded_rectangle(box(BUCKLE_BOX), radius=0.5 * f, outline=BUCKLE, width=round(0.9 * f))
    d.pieslice(box(DOME_BOX), 180, 360, fill=DOME)                               # 철모 몸체
    d.arc([6.6 * f, 7.6 * f, 25.4 * f, 26.4 * f], 205, 240, fill=SHINE, width=round(1.3 * f))  # 광택
    d.rounded_rectangle(box(BRIM_BOX), radius=1.6 * f, fill=BRIM)               # 챙
    return img.resize((size, size), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'favicon.svg').write_text(svg(), encoding='utf-8')
    for s in (48, 96, 192, 512):
        png(s).save(OUT / f'icon-{s}.png', optimize=True)
    png(180).save(OUT / 'apple-touch-icon.png', optimize=True)
    png(48).save(OUT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
    print('icons:', sorted(p.name for p in OUT.iterdir()))


if __name__ == '__main__':
    main()
