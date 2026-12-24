"""메인 첫 화면 그림 만들기 (2주마다 신규 · 각성 영웅으로 교체).
실행: python scripts/make-main-hero.py <원본 그림> <저장 이름> <얼굴 x> <얼굴 y> [자를 폭]
  예) python scripts/make-main-hero.py taeo.webp taeo-chaos 835 275 1150
얼굴이 가로 55% · 세로 38%에 오게 23:10으로 잘라 public/images/main-hero/<이름>.webp 로 저장.
그다음 src/data/mainHero.js 의 name · art · tone 만 바꾸면 끝. 파일 이름은 매번 새로(브라우저 캐시)."""
import sys
from pathlib import Path
from PIL import Image

src, name, fx, fy = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
w = int(sys.argv[5]) if len(sys.argv) > 5 else 1150
h = round(w * 10 / 23)
im = Image.open(src).convert("RGB")
left = max(0, min(im.width - w, round(fx - w * 0.55)))
top = max(0, min(im.height - h, round(fy - h * 0.38)))
out = Path(__file__).resolve().parent.parent / "public/images/main-hero" / f"{name}.webp"
out.parent.mkdir(parents=True, exist_ok=True)
crop = im.crop((left, top, left + w, top + h))
crop.save(out, quality=86, method=6)
print(out, crop.size, out.stat().st_size)
