"""메인 시즌 배너 그림 만들기 — asset 게임 원화에서 테두리 장식을 잘라 public/images/season-art/*.webp 로.
실행: python scripts/make-season-art.py   (Pillow 필요, asset/ 저장소가 있어야 함)"""
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSET = ROOT / "asset"
OUT = ROOT / "public/images/season-art"

# 저장 이름(= 시즌 id): (원화, 자를 칸, 키울 배율, 밝기)
ART = {
    "guildwar": ("대시보드/DashBoard_GuildWar.png", (24, 62, 290, 330), 2, 1),
    "advanced_arena": ("백그라운드 배경/Tex_ArenaEliteBGA02.png", (97, 40, 917, 860), 1, 0.84),
    "totalwar": ("컨텐츠 메뉴/Tex_Totalwar_Bg.png", (0, 102, 280, 430), 2, 1.15),
    "expedition": ("대시보드/DashBoard_GuildAdventRaid.png", (26, 52, 290, 320), 2, 1),
}

OUT.mkdir(parents=True, exist_ok=True)
for name, (src, box, scale, light) in ART.items():
    im = Image.open(ASSET / src).convert("RGB").crop(box)
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 70, 2))
    ImageEnhance.Brightness(im).enhance(light).save(OUT / f"{name}.webp", quality=82, method=4)
