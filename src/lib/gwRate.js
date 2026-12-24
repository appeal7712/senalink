/** 길드전 승률 색 — 51% 이상 초록 · 49% 이하 빨강 · 딱 50%는 흰색 (공격 탭 · 홈 오더 · 메인 공통) */
export const rateTone = (rate) => (rate >= 51 ? 'is-win' : rate <= 49 ? 'is-lose' : undefined);
