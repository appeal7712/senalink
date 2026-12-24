import GwMiniTrio from './GwMiniTrio';
import { heroes } from '../data/heroes';
import { heroLabel } from '../lib/heroName';
import { useGwMeta } from '../lib/gwMeta';
import { rateTone } from '../lib/gwRate';

const MAX_SHOWN = 6;
const resolveHero = (name) => heroes.find((h) => h.name === name) || null;
const deckLabel = (names) => names.map(heroLabel).join(', ');

/** 메인 — 길드원들이 적은 공격 성공 · 실패 중 많이 쓰인 「상대 덱 × 공격 덱」. 모인 게 없으면 칸을 안 만듦 */
export default function GwMetaDecks() {
  const pairs = useGwMeta().slice(0, MAX_SHOWN);
  if (!pairs.length) return null;
  return (
    <section className="main-section">
      <div className="main-section-head">
        <div>
          <h2 className="main-section-title">길드전 공격 덱</h2>
          <p className="main-section-hint">최근 30일 동안 많이 쓴 순서</p>
        </div>
      </div>
      <ul className="gw-meta">
        {pairs.map((p) => {
          const total = p.win + p.lose;
          const rate = Math.round((p.win / total) * 100);
          return (
            <li key={`${p.def}|${p.atk}`} className="gw-meta-item">
              <div className="gw-meta-side is-enemy" role="img" aria-label={`상대 덱 ${deckLabel(p.def)}`}>
                <span>상대 덱</span>
                <GwMiniTrio heroNames={p.def} resolveHeroByName={resolveHero} size={44} />
              </div>
              <div className="gw-meta-side is-ally" role="img" aria-label={`공격 덱 ${deckLabel(p.atk)}`}>
                <span>공격 덱</span>
                <GwMiniTrio heroNames={p.atk} resolveHeroByName={resolveHero} size={44} />
              </div>
              <p className="gw-meta-rate">
                <strong className={rateTone(rate)}>승률 {rate}%</strong>
                <span>공격 {total.toLocaleString('ko-KR')}번</span>
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
