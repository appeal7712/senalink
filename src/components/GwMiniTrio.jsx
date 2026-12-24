import HeroPortraitCard from './HeroPortraitCard';

/** 길드전 덱 영웅 3명 작은 초상 */
export default function GwMiniTrio({ heroNames = [], resolveHeroByName, size = 34, hitNames = null }) {
  const filled = heroNames.filter(Boolean).slice(0, 3);
  const width = size * 3 + 4;
  const hasHits = Boolean(hitNames?.size);
  return (
    <div className={`gw-mini-trio${hasHits ? ' has-search-hits' : ''}`} style={{ width: `${width}px`, flexShrink: 0 }}>
      {[0, 1, 2].map(i => {
        const h = filled[i] ? resolveHeroByName(filled[i]) : null;
        return (
          <div key={i} className={`gw-mini-trio-slot${hasHits && hitNames.has(filled[i]) ? ' is-search-hit' : ''}`} style={{
            width: `${size}px`, marginLeft: i === 0 ? 0 : '2px',
            flexShrink: 0, zIndex: 3 - i
          }}>
            {h ? <HeroPortraitCard hero={h} showStars showRole showName={false} /> : null}
          </div>
        );
      })}
    </div>
  );
}
