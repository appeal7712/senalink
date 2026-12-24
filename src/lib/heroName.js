/**
 * 영웅 이름 두 가지 — 게임에는 이름이 같은 「이격」 영웅이 있음(태오 · 혼돈형 태오).
 *
 * - 구분 이름(`hero.name`): 데이터 · 덱 저장 · 비교 · 찾기에 씀. 이격은 뒤에 역할을 붙임 → 「태오(혼돈형)」.
 *   예전 덱에 저장된 「태오」는 계속 원래 태오.
 * - 화면 이름(`heroLabel`): 사용자에게 보이는 글자. 둘 다 「태오」.
 *
 * 화면에 영웅 이름을 찍을 땐 항상 heroLabel(name). 저장 · 비교에는 절대 쓰지 말 것(두 태오가 합쳐짐).
 */
const VARIANT_RE = /\s*\((?:공격형|마법형|방어형|지원형|만능형|혼돈형)\)\s*$/;

export function heroLabel(name) {
  return String(name || '').replace('(각성)', '').trim().replace(VARIANT_RE, '');
}
