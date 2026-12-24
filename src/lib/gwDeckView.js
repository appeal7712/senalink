import { pets } from '../data/pets';

/** 길드전 덱을 화면에 그릴 때 쓰는 기본값 맞추기 — 공격 탭 · 덱 상세 창 공용 */
export const resolvePet = (petId) => pets.find((p) => p.id === petId) || pets[0];

export const normalizeFormationId = (id) => {
  if (id === '2f1b') return 'protect';
  if (id === '1f2b') return 'basic';
  return id || 'protect';
};

export const padNames5 = (names = []) => {
  const next = [...names];
  while (next.length < 5) next.push('');
  return next.slice(0, 5).map((n) => n || '');
};
