/**
 * 메인 「길드전 공격 덱」 통계.
 * 길드전이 끝난 새벽에 그날 기록(hubs/{허브}/gwResults)만 한 번 읽어 gwMetaDays/{전투일}에 요약하고,
 * 최근 30일 요약을 합쳐 site/gwMeta(누구나 읽기)에 공개한다. 허브 · 유저 문서는 읽기만 함.
 * 공개 값에는 길드 · 유저 정보가 없고, 길드 3곳 이상에서 30번 이상 쓴 조합만 나간다.
 */
const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;
const MIN_RECORDS = 30;
const MIN_HUBS = 3;
const MAX_PUBLIC = 12;
const MAX_DAY_PAIRS = 1500;

const dayAt = (ms) => new Date(ms).toISOString().slice(0, 10);

/** 3명 덱만(같은 조건끼리 비교). 영웅 이름은 클라이언트가 쓴 값이라 길이도 확인 */
const trio = (names) => {
  const list = Array.isArray(names) ? names.filter((n) => typeof n === 'string' && n && n.length <= 20) : [];
  return new Set(list).size === 3 && names.length === 3 ? [...list].sort() : null;
};

/** 기록 → 「상대 덱 × 공격 덱」 묶음. rows: [{ hubId, atk, def, result }] */
function countPairs(rows) {
  const pairs = new Map();
  rows.forEach(({ hubId, atk, def, result }) => {
    const a = trio(atk);
    const d = trio(def);
    if (!a || !d || (result !== 'win' && result !== 'lose')) return;
    const key = `${d.join(',')}|${a.join(',')}`;
    const p = pairs.get(key) || { def: d, atk: a, win: 0, lose: 0, hubs: new Set() };
    p[result] += 1;
    p.hubs.add(hubId);
    pairs.set(key, p);
  });
  return [...pairs.values()]
    .sort((x, y) => (y.win + y.lose) - (x.win + x.lose))
    .slice(0, MAX_DAY_PAIRS)
    .map((p) => ({ ...p, hubs: [...p.hubs] }));
}

/** 날짜별 요약 여러 개 → 공개할 조합 */
function mergeDays(days) {
  const total = new Map();
  days.flat().forEach((p) => {
    const key = `${p.def.join(',')}|${p.atk.join(',')}`;
    const t = total.get(key) || { def: p.def, atk: p.atk, win: 0, lose: 0, hubs: new Set() };
    t.win += p.win;
    t.lose += p.lose;
    p.hubs.forEach((h) => t.hubs.add(h));
    total.set(key, t);
  });
  return [...total.values()]
    .filter((t) => t.win + t.lose >= MIN_RECORDS && t.hubs.size >= MIN_HUBS)
    .sort((x, y) => (y.win + y.lose) - (x.win + x.lose) || y.win - x.win)
    .slice(0, MAX_PUBLIC)
    .map(({ def, atk, win, lose }) => ({ def, atk, win, lose }));
}

async function updateGwMeta(db, nowMs = Date.now()) {
  const updatedAt = new Date(nowMs).toISOString();
  const today = dayAt(nowMs);
  // 오늘은 늘 다시 세고, 앞의 이틀은 빠졌을 때만(지난 실행이 실패한 경우) 채움
  for (const day of [today, dayAt(nowMs - DAY_MS), dayAt(nowMs - 2 * DAY_MS)]) {
    const ref = db.doc(`gwMetaDays/${day}`);
    if (day !== today && (await ref.get()).exists) continue;
    const snap = await db.collectionGroup('gwResults').where('day', '==', day).select('atk', 'def', 'result').get();
    const rows = snap.docs.map((d) => ({ ...d.data(), hubId: d.ref.parent.parent.id }));
    await ref.set({ day, pairs: countPairs(rows), updatedAt });
  }
  const from = dayAt(nowMs - (WINDOW_DAYS - 1) * DAY_MS);
  const days = await db.collection('gwMetaDays').where('day', '>=', from).get();
  const pairs = mergeDays(days.docs.map((d) => d.data().pairs || []));
  await db.doc('site/gwMeta').set({ pairs, updatedAt });
  return pairs.length;
}

module.exports = { updateGwMeta, countPairs, mergeDays };
