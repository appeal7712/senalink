/**
 * 메인 첫 화면 영웅 — 2주마다(신규 · 각성 업데이트) 여기 네 줄만 바꾼다.
 * 그림: python scripts/make-main-hero.py <원본> <저장 이름> <얼굴 x> <얼굴 y>
 */
export const MAIN_HERO = {
  kind: '신규 영웅', // 또는 '각성'
  name: '태오(혼돈형)', // heroes.js 의 name 그대로 (화면에는 heroLabel · 역할군으로 표시)
  art: 'taeo-chaos', // public/images/main-hero/<art>.webp
  tone: '#ff6b5e',
};
