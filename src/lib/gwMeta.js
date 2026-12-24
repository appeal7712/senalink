import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { heroes } from '../data/heroes';

const known = new Set(heroes.map((h) => h.name));
const isDeck = (names) => Array.isArray(names) && names.length === 3 && names.every((n) => known.has(n));

/** 메인 「길드전 공격 덱」 — functions/gwMeta.js 가 새벽마다 쓰는 site/gwMeta. 도감에 없는 이름이 섞인 줄은 버림 */
export function useGwMeta() {
  const [pairs, setPairs] = useState([]);
  useEffect(() => {
    let alive = true;
    getDoc(doc(db, 'site', 'gwMeta')).then((snap) => {
      const list = snap.data()?.pairs;
      if (alive && Array.isArray(list)) setPairs(list.filter((p) => isDeck(p.def) && isDeck(p.atk) && p.win + p.lose > 0));
    }).catch((err) => console.error('gwMeta load failed', err));
    return () => { alive = false; };
  }, []);
  return pairs;
}
