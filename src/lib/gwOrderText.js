import { heroCallWords } from './gwDeckSearch';

/**
 * 단톡 오더 글 다루기 — 카톡 머리말 지우기 · 글 속 줄임말(「기겔하」 「선탄이」)로 저장된 공략 찾기.
 * 못 알아들은 글은 그대로 글로만 남는다. 화면에서 관리자가 붙일 공략을 확인하고 올림.
 */

export const MAX_LINKS = 6;

/** 카톡에서 복사할 때 붙는 「[이름] [오후 4:30] 」 · 「--- 2026년 …요일 ---」 지우기 */
export function cleanKakaoText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/^-{3,}\s*\d{4}년.*-{3,}\s*$/gm, '')
    .replace(/^\[[^\]\n]{1,40}\]\s*\[(?:오전|오후)\s*\d{1,2}:\d{2}\]\s?/gm, '')
    .replace(/^[ \t]{3,}/gm, '  ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const PARTICLES = ['으로는', '으로', '로', '이랑', '랑', '덱은', '덱을', '덱', '팀', '은', '는', '을', '를', '이', '가', '도', '만'];
const namesOf = (deck) => [...new Set((deck?.heroNames || []).filter(Boolean))];
const deckKey = (deck) => namesOf(deck).sort().join('|');

/** 낱말 하나를 덱 영웅 **전부**의 앞글자로 빈틈없이 나눌 수 있는지 (한 영웅당 한 번, 순서 무관) */
function namesWholeDeck(word, callWords) {
  const go = (at, left) => {
    if (at === word.length) return left.length === 0;
    if (word.length - at < left.length) return false;
    return left.some((words, i) => words.some((w) => {
      const rest = left.filter((_, j) => j !== i);
      for (let n = Math.min(w.length, word.length - at); n > 0; n -= 1) {
        if (w.startsWith(word.slice(at, at + n)) && go(at + n, rest)) return true;
      }
      return false;
    }));
  };
  return go(0, callWords);
}

/** 상대 덱 · 파생 덱 · 그 안의 카운터 덱을 한 목록으로 */
export function listGuides(gwAttacks) {
  const targets = gwAttacks.flatMap((t) => [
    { targetId: t.id, altId: '', target: t },
    ...(t.altDecks || []).map((a) => ({ targetId: t.id, altId: a.id, target: a })),
  ]);
  return targets.flatMap((t) => [
    { ...t, counterId: '', counter: null },
    ...(t.target.counters || []).map((c) => ({ ...t, counterId: c.id, counter: c })),
  ]);
}

export const linkId = (l) => [l.targetId, l.altId, l.counterId].join('|');

/** 저장된 「상대|파생|카운터」 → 지금 공략. 그 사이 지워졌으면 빠짐 */
export function resolveLinks(links, gwAttacks) {
  const byId = new Map(listGuides(gwAttacks).map((g) => [linkId(g), g]));
  return (links || []).map((id) => byId.get(id)).filter(Boolean);
}

/** 한 줄을 1~5낱말씩 이어 붙인 후보들. 숫자 · 기호는 빼므로 「선2탄2이1」도 선탄이 */
function lineWords(line) {
  const tokens = line.split(/[\s,/·:()[\]"'+=~-]+/).map((t) => t.replace(/[^가-힣]/g, '')).filter(Boolean);
  const out = new Set();
  for (let i = 0; i < tokens.length; i += 1) {
    let joined = '';
    for (let j = i; j < Math.min(tokens.length, i + 5); j += 1) {
      joined += tokens[j];
      if (joined.length > 24) break;
      out.add(joined);
      PARTICLES.forEach((p) => { if (joined.endsWith(p) && joined.length - p.length >= 2) out.add(joined.slice(0, -p.length)); });
    }
  }
  return [...out].filter((w) => w.length >= 2);
}

/** 글 속에서 알아본 공략의 linkId 목록 (글에 나온 순서, 최대 MAX_LINKS) */
export function findGuidesInText(text, gwAttacks) {
  const guides = listGuides(gwAttacks);
  const decks = new Map();
  guides.forEach((g) => {
    const deck = g.counter || g.target;
    const key = deckKey(deck);
    if (!key) return;
    if (!decks.has(key)) decks.set(key, { calls: namesOf(deck).map(heroCallWords), titles: new Set(), counters: [], targets: [] });
    const entry = decks.get(key);
    entry[g.counter ? 'counters' : 'targets'].push(g);
    entry.titles.add(String(deck.title || '').replace(/[^가-힣]/g, ''));
  });
  const enough = [...decks.values()].filter((d) => d.calls.length >= 2);

  const found = [];
  String(text || '').split('\n').forEach((line) => {
    const words = lineWords(line);
    if (!words.length) return;
    const hits = enough.filter((d) => words.some((w) => d.titles.has(w) || namesWholeDeck(w, d.calls)));
    const used = new Set();
    // 「기겔하로 윤밀바」 — 상대와 공격 덱이 한 줄에 같이 있으면 그 짝
    hits.forEach((atk) => atk.counters.forEach((c) => {
      const def = hits.find((d) => d !== atk && d.targets.some((t) => t.target === c.target));
      if (!def) return;
      found.push(c);
      used.add(atk).add(def);
    }));
    hits.filter((d) => !used.has(d)).forEach((d) => found.push(d.counters[0] || d.targets[0]));
  });
  return [...new Set(found.map(linkId))].slice(0, MAX_LINKS);
}
