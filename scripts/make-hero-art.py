"""도감 영웅 상세 머리 그림 — asset 컷인 원화 → public/images/hero-art/<영웅 id>.webp + src/data/heroArt.json(있는 id 목록).
영웅 id ↔ 게임 번호는 scripts/hero-art-map.json. 새 영웅은 거기에 한 줄 추가한 뒤 실행: python scripts/make-hero-art.py
원화가 없는 영웅은 도감이 초상화(portrait.png)를 크게 보여 준다."""
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CUTIN = ROOT / "asset/04_UI/03_Contents/AdventureBattle/BattleSkillCut"
OUT = ROOT / "public/images/hero-art"
OUT.mkdir(parents=True, exist_ok=True)
HEROES = json.loads((ROOT / "scripts/hero-art-map.json").read_text("utf-8"))


def make(item):
    hero_id, num = item
    src, dst = CUTIN / f"Tex_Cutin{num}.png", OUT / f"{hero_id}.webp"
    if not dst.exists() and src.exists():  # 이미 만든 것은 건너뜀 (다시 만들려면 파일을 지우고 실행)
        Image.open(src).convert("RGBA").crop((112, 120, 912, 600)).resize((640, 384), Image.LANCZOS).save(dst, quality=80, method=3)
    return hero_id if dst.exists() else None


with ThreadPoolExecutor(4) as pool:
    done = [h for h in pool.map(make, HEROES.items()) if h]
(ROOT / "src/data/heroArt.json").write_text(json.dumps(done, ensure_ascii=False) + "\n", "utf-8")
print(len(done), "장", sum(f.stat().st_size for f in OUT.glob("*.webp")) // 1024, "KB")
