/** 덱에서 뺀 영웅의 스킬 예약을 지우고 순번을 다시 매김 */
export function dropHeroReservations(value, heroName) {
  const clean = (n) => String(n || '').replace('(각성)', '').trim();
  return (value || [])
    .filter((v) => v && clean(v.heroName) !== clean(heroName))
    .map((v, i) => ({ ...v, round: `${i + 1}번째 예약` }));
}
