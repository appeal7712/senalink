/**
 * 길드전 방어 「1덱 ~ 5덱」 칸 — 방어 덱마다 `defenseNo`(1~5) 하나만 더해서 나눔.
 * 값이 없는 옛 덱은 1덱에 보임(보여 줄 때만 — 저장된 문서는 건드리지 않음). 배열 순서 = 칸 안 순서.
 */
export const DEFENSE_NOS = [1, 2, 3, 4, 5];

export const defenseNoOf = (deck) => {
  const n = Number(deck?.defenseNo);
  return DEFENSE_NOS.includes(n) ? n : 1;
};

/** 새 덱 기본 칸 — 보통 쓰는 1~4덱 중 비어 있는 첫 칸, 다 찼으면 1덱 */
export const firstEmptyNo = (decks) => (
  [1, 2, 3, 4].find((n) => !decks.some((d) => defenseNoOf(d) === n)) || 1
);

/**
 * 덱 옮기기. toId가 있으면 그 덱 자리로(그 덱의 칸을 따라감), 없으면 toNo 칸 맨 뒤로.
 * 바뀐 게 없으면 받은 배열을 그대로 돌려줌(저장이 돌지 않게).
 */
export function moveDefense(decks, fromId, { toId = '', toNo = 0 } = {}) {
  const from = decks.findIndex((d) => d.id === fromId);
  if (from < 0 || fromId === toId) return decks;
  const to = toId ? decks.findIndex((d) => d.id === toId) : -1;
  if (toId && to < 0) return decks;
  const no = toId ? defenseNoOf(decks[to]) : toNo;
  const sameNo = defenseNoOf(decks[from]) === no;
  if (!toId && sameNo) return decks;
  const list = [...decks];
  const [item] = list.splice(from, 1);
  const moved = sameNo ? item : { ...item, defenseNo: no };
  if (!toId) return [...list, moved];
  // 같은 칸에서 아래로 끌면 그 덱 뒤, 그 밖에는 그 덱 앞
  const at = list.findIndex((d) => d.id === toId) + (sameNo && from < to ? 1 : 0);
  list.splice(at, 0, moved);
  return list;
}
