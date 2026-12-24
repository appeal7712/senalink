"""공성전 · 강림 머리 그림(BossStage) 만들기 — asset 원화 → public/images/boss-art/*.webp (1024x480, 얼굴 위치 통일).
실행: python scripts/make-boss-art.py   (Pillow 필요, asset/ 저장소가 있어야 함)"""
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "asset" / "04_UI"
CUTIN = UI / "03_Contents/AdventureBattle/BattleSkillCut"
BIG = UI / "02_Icon/PCPortrait/Big"
OUT = ROOT / "public/images/boss-art"
FACE_X, FACE_Y, W, H = 600, 185, 1024, 480

# 저장 이름: (원화, 머리 중심 x, y, 배율) — 좌표는 원화 픽셀, 배율은 머리 크기를 서로 맞추는 값
ART = {
    "siege-mon": (CUTIN / "Tex_Cutin100566.png", 497, 325, 1.12),      # 루디
    "siege-tue": (CUTIN / "Tex_Cutin100596.png", 548, 330, 1.1),      # 아일린
    "siege-wed": (CUTIN / "Tex_Cutin100606.png", 480, 331, 1.0),      # 레이첼
    "siege-thu": (CUTIN / "Tex_Cutin100586.png", 503, 359, 0.97),      # 델론즈
    "siege-fri": (CUTIN / "Tex_Cutin100616.png", 499, 329, 1.22),      # 제이브
    "siege-sat": (CUTIN / "Tex_Cutin100626.png", 493, 343, 1.05),      # 스파이크
    "siege-sun": (CUTIN / "Tex_Cutin100576.png", 490, 319, 1.02),      # 크리스
    "exp-taeho": (CUTIN / "Tex_Cutin330010.png", 504, 336, 1.05),
    "exp-yeonhee": (CUTIN / "Tex_Cutin330030.png", 494, 340, 1.28),
    "exp-kyle": (CUTIN / "Tex_Cutin330040.png", 558, 336, 1.0),
    "exp-karma": (CUTIN / "Tex_Cutin330020.png", 519, 317, 1.05),
    # 공용 허브 PvE — 돌발 레이드 · 성장 던전(던전은 윗부분이 잘린 그림이라 위 · 오른쪽에 붙임)
    "raid-leonid": (ROOT / "asset/레이드/Tex_UnexpectedRaid_302000.png", 235, 130, 1.35),
    "raid-astrea": (ROOT / "asset/레이드/Tex_UnexpectedRaid_302100.png", 245, 150, 1.35),
    "raid-calistra": (ROOT / "asset/레이드/Tex_UnexpectedRaid_302200.png", 215, 130, 1.35),
    "dungeon-water": (BIG / "Tex_HeroIcon_300050Big.png", None, None, 0.95),
    "dungeon-fire": (BIG / "Tex_HeroIcon_300060Big.png", None, None, 0.95),
    "dungeon-earth": (BIG / "Tex_HeroIcon_300070Big.png", None, None, 0.95),
    "dungeon-light": (BIG / "Tex_HeroIcon_300080Big.png", None, None, 0.95),
    "dungeon-dark": (BIG / "Tex_HeroIcon_300090Big.png", None, None, 0.95),
    "dungeon-gold": (BIG / "Tex_HeroIcon_300100Big.png", None, None, 0.95),
    "exp-god": (UI / "02_Icon/PCPortrait/Big/Tex_HeroIcon_300040Big.png", 248, 145, 1.7),
}

OUT.mkdir(parents=True, exist_ok=True)
for name, (src, fx, fy, scale) in ART.items():
    im = Image.open(src).convert("RGBA")
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    at = (W - im.width, 0) if fx is None else (round(FACE_X - fx * scale), round(FACE_Y - fy * scale))
    canvas.paste(im, at)
    if name == "exp-god":  # 네모로 꽉 찬 그림이라 왼쪽을 미리 녹임
        ramp = Image.new("L", (W, 1))
        ramp.putdata([max(0, min(255, round((x - 170) / 260 * 255))) for x in range(W)])
        canvas.putalpha(ImageChops.multiply(canvas.getchannel("A"), ramp.resize((W, H))))
    canvas.save(OUT / f"{name}.webp", quality=84, method=4)


def fit(path, width=None, height=None, flip=False):
    im = Image.open(path).convert("RGBA")
    k = width / im.width if width else height / im.height
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


# 길드전 공격 · 방어 — 길드전 지도 위에 게임 시작 화면의 투구 원화 (방어는 좌우를 뒤집어 오른쪽 끝에 붙임)
LOAD = UI / "01_Common/LoadingScreen/Resources"
for name, helm, flip in (("gw-attack", "Atl_GuildWarLoad_03.png", False), ("gw-defense", "Atl_GuildWarLoad_04.png", True)):
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    back = fit(UI / "02_Icon/GuildWar/Tex_GuildWar_Map01.png", width=1180)
    back.putalpha(back.getchannel("A").point(lambda a: round(a * 0.5)))
    canvas.alpha_composite(back.crop((156, 0, 1180, min(H, back.height))))
    art = fit(LOAD / helm, width=690, flip=flip)
    canvas.alpha_composite(art, (W - art.width, 0), (0, max(0, art.height - H) // 2))
    canvas.save(OUT / f"{name}.webp", quality=84, method=4)

# 티어리스트 — 등급 메달 다섯 개를 가운데가 앞으로 오게 겹침
canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
for num, cx, size, fade in (("05", 330, 180, 0.35), ("04", 905, 210, 0.6), ("03", 470, 230, 0.75), ("02", 790, 250, 0.9), ("01", 630, 330, 1)):
    m = fit(UI / f"02_Icon/Guild_Siege/SiegeGrade_{num}.png", height=size)
    m.putalpha(m.getchannel("A").point(lambda a, f=fade: round(a * f)))
    canvas.alpha_composite(m, (cx - m.width // 2, 185 - m.height // 2))
canvas.save(OUT / "tier.webp", quality=86, method=4)
