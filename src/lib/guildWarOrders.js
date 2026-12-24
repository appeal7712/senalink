import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { pets } from '../data/pets';
import { getContentSeasonStatuses, getKstParts, kstWallToUtcMs, seasonNowMs } from './contentSeasonSchedule';
import { MAX_LINKS } from './gwOrderText';
import { heroLabel } from './heroName';

/**
 * 길드전 오더(hubs/{id}/gwOrders) · 공격 성공/실패 기록(gwResults) · 덱별 합계(gwStats/main).
 * 공략 본문(builds/main)과 따로 저장 — 여기서 builds 는 절대 쓰지 않음.
 */

const DAY_MS = 86_400_000;
const nowIso = () => new Date().toISOString();
const filled = (names) => (names || []).filter(Boolean);

/* ── 시각 ── */

/** 다음 전투(토 · 월 · 수)가 끝나는 시각 = 다음 날 02:00(KST). 오더는 이때 화면에서 내려감 */
export function nextBattleEndMs(nowMs = Date.now()) {
  const { year, month, day } = getKstParts(new Date(nowMs));
  const today = kstWallToUtcMs(year, month, day);
  for (let i = -1; i < 8; i += 1) {
    const { weekday } = getKstParts(new Date(today + i * DAY_MS));
    const end = today + (i + 1) * DAY_MS + 2 * 3_600_000;
    if ([1, 3, 6].includes(weekday) && end > nowMs) return end;
  }
  return nowMs + 7 * DAY_MS;
}

/** 전투일 — 09:00 ~ 다음 날 02:00(KST)이 한 날짜가 되도록 UTC 날짜를 씀 (firestore.rules utcDateString 과 같음) */
const battleDay = () => nowIso().slice(0, 10);

const readGuildWar = () => getContentSeasonStatuses(new Date(seasonNowMs())).find((s) => s.id === 'guildwar') || null;

/** 길드전 시즌 상태(1분마다 갱신) */
export function useGuildWarStatus() {
  const [item, setItem] = useState(readGuildWar);
  useEffect(() => {
    const timer = window.setInterval(() => setItem(readGuildWar()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return item;
}

/* ── 오더 ── */

const EMPTY = [];

export function useGwOrders(hubId) {
  const [state, setState] = useState({ hubId: '', items: EMPTY });
  useEffect(() => {
    if (!hubId) return undefined;
    const q = query(collection(db, 'hubs', hubId, 'gwOrders'), where('expiresAt', '>', nowIso()));
    const stop = onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      setState({ hubId, items });
    }, (err) => console.error('gwOrders snapshot', err));
    // 화면을 켜 둔 채 새벽 2시가 지나면 끝난 오더를 내림
    const timer = window.setInterval(() => setState((prev) => {
      const items = prev.items.filter((o) => o.expiresAt > nowIso());
      return items.length === prev.items.length ? prev : { ...prev, items };
    }), 60_000);
    return () => { stop(); window.clearInterval(timer); };
  }, [hubId]);
  return state.hubId === hubId ? state.items : EMPTY;
}

/** 고정 글 「공격 가이드라인」도 같은 자리에 id `guide`로 — 끝나는 날이 없어 늘 남음 */
export const GUIDE_ID = 'guide';
export const MAX_ORDER_TEXT = 4000;

/** 상대 주요 덱 하나 = 문서 하나. id 를 덱에서 만들어 같은 덱이 두 번 올라가지 않게 */
export const orderIdOf = (guide) => ['gwo', guide.targetId, guide.altId].filter(Boolean).join('_');

export async function saveGwOrder(hubId, { id, text, links, createdAt }, author) {
  const ts = nowIso();
  await setDoc(doc(db, 'hubs', hubId, 'gwOrders', id), {
    text: text.trim().slice(0, MAX_ORDER_TEXT),
    links: links.slice(0, MAX_LINKS),
    author: String(author || '').slice(0, 30),
    authorId: auth.currentUser.uid,
    createdAt: createdAt || ts,
    updatedAt: ts,
    expiresAt: id === GUIDE_ID ? '9999-12-31T00:00:00.000Z' : new Date(nextBattleEndMs()).toISOString(),
  });
}

export const deleteGwOrder = (hubId, id) => deleteDoc(doc(db, 'hubs', hubId, 'gwOrders', id));

/* ── 스킬 순서 줄임말 ── */

/** 스킬 순서에 쓰는 한 글자 — 윤건 → 윤, 오목 → 목, 카마도 탄지로 → 탄 */
const SHORT_NAMES = { 오목: '목' };
function heroShort(name) {
  const label = heroLabel(name);
  return SHORT_NAMES[label] || label.split(/\s+/).pop().slice(0, 1);
}

/** 예약 순서 → 「스2 밀1 윤2」. 덱 안에서 첫 글자가 겹치면 이름을 다 씀 */
export function skillOrderText(deck) {
  const names = filled(deck?.heroNames);
  const shorts = names.map(heroShort);
  return (deck?.reservedSkills || []).filter((s) => s?.heroName).map((s) => {
    const short = heroShort(s.heroName);
    const full = shorts.filter((x) => x === short).length > 1;
    const key = s.skillKey || s.dir;
    const skill = key === 'upper' ? '1' : key === 'down' ? '2' : '각성';
    return `${full ? heroLabel(s.heroName) : short}${full || skill === '각성' ? ' ' : ''}${skill}`;
  }).join(' ');
}

/** 펫을 안 고르면 목록 첫 펫(이린)이 저장되므로, 이린은 「안 고름」으로 보고 표시하지 않음 */
export const petName = (petId) => (petId === pets[0]?.id ? '' : pets.find((p) => p.id === petId)?.name || '');

/* ── 성공 · 실패 ── */

const sortedNames = (names) => filled(names).slice(0, 3).sort((a, b) => a.localeCompare(b, 'ko'));

/** 집계 열쇠 — 카운터 덱 영웅을 바꾸면 다른 덱이므로 새로 셈 */
export const counterStatKey = (counter) => `${counter.id}|${sortedNames(counter.heroNames).join(',')}`.replaceAll('/', ' ').slice(0, 160);

/** 진 이유 — id 는 저장되는 값이라 바꾸지 말 것 (firestore.rules 와 같음) */
export const LOSE_REASONS = [
  { id: 'speed', label: '속공 밀림' },
  { id: 'damage', label: '딜 부족' },
  { id: 'resist', label: '효과 저항' },
  { id: 'setup', label: '상대 세팅이 다름' },
];
export const MAX_NOTE = 100;
export const MAX_REVIEWS = 50;

/** 승률은 기록이 이만큼 쌓인 뒤부터 보여 줌 */
export const MIN_RATE_COUNT = 5;

/**
 * @param canReadNotes 이 허브의 실제 멤버 (연합 게스트 · 슈퍼관리자 열람은 합계만 봄)
 * @param canRecord 멤버이고 길드전이 열려 있을 때
 */
/** 기록 하나가 합계에서 차지하는 칸 — functions/index.js onGwResultWritten 의 cells 와 같아야 함 */
const resultCells = ({ result, reason, shared }) => (result
  ? [result, ...(result === 'lose' && reason ? [`why.${reason}`] : []), ...(shared ? ['notes'] : [])]
  : []);

export function useGwResults(hubId, uid, { canRecord, canReadNotes, enabled, round = null }) {
  const [stats, setStats] = useState({ hubId: '', counters: {} });
  const [mine, setMine] = useState({ hubId: '', byKey: {} });
  const [day, setDay] = useState(battleDay);
  useEffect(() => {
    const timer = window.setInterval(() => setDay(battleDay()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!hubId || !enabled) return undefined;
    return onSnapshot(doc(db, 'hubs', hubId, 'gwStats', 'main'), (snap) => {
      setStats({ hubId, counters: snap.data()?.counters || {} });
    }, (err) => console.error('gwStats snapshot', err));
  }, [hubId, enabled]);

  useEffect(() => {
    if (!hubId || !uid || !canRecord || !enabled) return undefined;
    const q = query(collection(db, 'hubs', hubId, 'gwResults'), where('uid', '==', uid), where('day', '==', day));
    return onSnapshot(q, (snap) => {
      setMine({ hubId, byKey: Object.fromEntries(snap.docs.map((d) => [d.data().key, d.data()])) });
    }, (err) => console.error('gwResults snapshot', err));
  }, [hubId, uid, canRecord, enabled, day]);

  return useMemo(() => ({
    canRecord,
    canReadNotes,
    round,
    statOf: (counter) => {
      const key = counterStatKey(counter);
      const s = (stats.hubId === hubId && stats.counters[key]) || {};
      const out = { win: s.win || 0, lose: s.lose || 0, notes: s.notes || 0, why: { ...s.why } };
      // 내 기록 중 서버 합계에 아직 안 들어간 만큼 미리 더함 — 누르자마자 숫자가 바뀌게
      const r = mine.hubId === hubId ? mine.byKey[key] : null;
      const add = (cell, n) => {
        const [head, reason] = cell.split('.');
        if (reason) out.why[reason] = (out.why[reason] || 0) + n;
        else out[head] += n;
      };
      if (r) {
        resultCells(r).forEach((c) => add(c, 1));
        (Array.isArray(r.applied) ? r.applied : []).forEach((c) => add(c, -1));
      }
      return { ...out, win: Math.max(0, out.win), lose: Math.max(0, out.lose), notes: Math.max(0, out.notes) };
    },
    mineOf: (counter) => {
      const r = mine.hubId === hubId ? mine.byKey[counterStatKey(counter)] : null;
      return r && r.day === day ? { result: r.result, reason: r.reason || '', note: r.note || '' } : { result: '', reason: '', note: '' };
    },
    /** 한 사람 · 한 공략 · 하루 한 건. result 가 비면 취소 */
    save: async (counter, target, { result, reason, note }) => {
      const key = counterStatKey(counter);
      const ref = doc(db, 'hubs', hubId, 'gwResults', `${uid}_${day}_${key}`);
      const prev = mine.hubId === hubId ? mine.byKey[key] : null;
      const ts = nowIso();
      const text = result ? String(note || '').trim().slice(0, MAX_NOTE) : '';
      const patch = { result, reason: result === 'lose' ? reason || '' : '', note: text, updatedAt: ts };
      patch.shared = Boolean(text || patch.reason);
      if (prev?.day === day) {
        await updateDoc(ref, patch);
        return;
      }
      await setDoc(ref, {
        uid, day, key, counterId: counter.id,
        atk: sortedNames(counter.heroNames), def: sortedNames(target?.heroNames),
        createdAt: ts, ...patch,
      });
    },
    /** 공격 후기(이유 · 한 줄) 최근 것부터 — 눌러서 열 때만 읽음 */
    loadNotes: async (counter) => {
      const q = query(collection(db, 'hubs', hubId, 'gwResults'), where('key', '==', counterStatKey(counter)), where('shared', '==', true), orderBy('updatedAt', 'desc'), limit(MAX_REVIEWS));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
  }), [stats, mine, hubId, uid, canRecord, canReadNotes, day, round]);
}
