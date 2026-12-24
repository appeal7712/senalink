import { Suspense, lazy, useEffect, useState } from 'react';
import { heroes } from '../data/heroes';
import { ROLE_ICONS } from '../data/roleIcons';
import Icon from './icons/Icon';
import { useSiteMain } from '../lib/siteMain';
import { recordSiteVisitOnce, subscribeSiteVisitStats } from '../lib/siteVisitStats';
import GuildRankBoard from './GuildRankBoard';
import MetaDeckCarousel, { MetaDeckCard } from './MetaDeckCarousel';
import GwMetaDecks from './GwMetaDecks';
import ContentSeasonBadges from './ContentSeasonBadges';
import { heroLabel } from '../lib/heroName';
import { MAIN_HERO } from '../data/mainHero';

const MetaDeckShare = lazy(() => import('./MetaDeckShare'));

const ROLE_LABEL_KR = { offensive: '공격형', magic: '마법형', defensive: '방어형', support: '지원형', universal: '만능형', chaos: '혼돈형' };

/**
 * 공개 표시용 방문자 보정 — 오늘 n번째 방문자마다 날짜+순번으로 고정된 1 또는 2.
 * 새로고침해도 같은 값, 방문자가 늘면 줄지 않음. 저장값·Ops 화면은 실제 수.
 */
function visitBonus(day, count) {
  let bonus = 0;
  for (let i = 1; i <= count; i += 1) {
    let h = 2166136261;
    const key = `${day}:${i}`;
    for (let k = 0; k < key.length; k += 1) {
      h ^= key.charCodeAt(k);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    if ((h >>> 0) % 2 === 1) bonus += 1;
  }
  return bonus;
}

const resolveHeroByName = (name) => {
  if (!name) return null;
  const clean = String(name).replace('(각성)', '').trim();
  return heroes.find((h) => h.name === name)
    || heroes.find((h) => h.name.replace('(각성)', '').trim() === clean)
    || null;
};

export default function PublicMainDashboard({ onNavigateToLounge, onNavigateToCommunity }) {
  const { content, loaded } = useSiteMain();
  const [visits, setVisits] = useState({ total: 0, dayCount: 0, day: '' });
  const [shareOpen, setShareOpen] = useState(false);
  const metaDecks = (content.metaDecks || []).filter(
    (d) => String(d.title || '').trim() || (d.heroNames || []).some((n) => String(n || '').trim())
  );
  const pickRates = content.pickRates || [];
  const news = content.news || [];

  useEffect(() => {
    const unsub = subscribeSiteVisitStats(
      (data) => setVisits({ total: data.total, dayCount: data.dayCount, day: data.day || '' }),
      () => {},
    );
    recordSiteVisitOnce().catch(() => {});
    return unsub;
  }, []);

  const todayBonus = visitBonus(visits.day, visits.dayCount);

  const mainHero = resolveHeroByName(MAIN_HERO.name);

  if (!loaded) {
    return (
      <div className="container fade-in page-section" aria-busy="true">
        <div className="luxury-panel hero-banner hero-banner--center" style={{ minHeight: 180, opacity: 0.55 }}>
          <div className="hero-copy">
            <div style={{ height: 28, width: 200, background: 'rgba(255,255,255,0.14)', borderRadius: 6, margin: '0 auto 14px' }} />
            <div style={{ height: 14, width: '55%', background: 'rgba(255,255,255,0.08)', borderRadius: 4, margin: '0 auto' }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container fade-in page-section main-page">
      <header className="boss-stage main-intro" style={{ '--tone': MAIN_HERO.tone }}>
        <div className="boss-stage-art" aria-hidden>
          <img src={`/images/main-hero/${MAIN_HERO.art}.webp`} alt="" draggable={false} />
        </div>
        <div>
          <h1 className="hero-lockup">
            <img
              className="hero-game-logo"
              src="/images/brand/seven-knights-rebirth.png"
              alt="세븐나이츠 리버스"
            />
            <span className="hero-lockup-rule" aria-hidden="true" />
            <span className="hero-site-name">세나링크<span>.</span></span>
          </h1>
          <p className="hero-subhead">
            {content.subhead}
          </p>
        </div>
        <div className="main-intro-side">
          <div className="hero-cta-row">
            <button type="button" className="btn-ops" onClick={onNavigateToLounge}>
              <Icon name="hub" size={16} color="#161616" /> 길드 허브
            </button>
            <button type="button" className="btn-ops" onClick={onNavigateToCommunity}>
              <Icon name="hubMembers" size={16} color="#161616" /> 공용 허브
            </button>
          </div>
        </div>
        <div className="main-intro-foot">
          <p className="main-intro-today">{MAIN_HERO.kind} <strong>{heroLabel(MAIN_HERO.name)}</strong> {ROLE_LABEL_KR[mainHero?.role] || ''}</p>
          <p className="hero-visit-stats" aria-label="방문자 수">
            오늘 방문자 {(visits.dayCount + todayBonus).toLocaleString('ko-KR')}, 전체 {(visits.total + todayBonus).toLocaleString('ko-KR')}
          </p>
        </div>
      </header>

      <ContentSeasonBadges />

      <section className="main-section meta-deck-section">
        <div className="main-section-head">
          <h2 className="main-section-title">
            결투장 메타 덱
          </h2>
          <button type="button" className="meta-deck-share-btn" onClick={() => setShareOpen(true)}>
            <Icon name="share" size={14} /> 결투장 덱 공유하기
          </button>
        </div>

        <div className="meta-deck-row meta-deck-row--desktop">
          {metaDecks.map((deck) => (
            <MetaDeckCard key={deck.id} deck={deck} />
          ))}
        </div>

        <MetaDeckCarousel decks={metaDecks} />
      </section>
      {shareOpen ? (
        <Suspense fallback={null}>
          <MetaDeckShare onClose={() => setShareOpen(false)} />
        </Suspense>
      ) : null}

      <GwMetaDecks />

      <GuildRankBoard />

      <div className="grid-2-responsive">
        <section className="main-section main-side">
          <div className="main-section-head">
            <h2 className="main-section-title">PvP 영웅 기용률 TOP 5</h2>
          </div>
          <div className="luxury-panel main-surface"><div className="rank-list">
            <div className="rank-head">
              <span>순위</span>
              <span>영웅</span>
              <span>기용률</span>
            </div>
            {pickRates.filter((h) => h.name).slice(0, 5).map((h, i) => {
              const heroData = resolveHeroByName(h.name);
              const role = heroData?.role || h.role || 'offensive';
              return (
                <div key={i} className={`rank-row${i < 3 ? ' is-lead' : ''}`}>
                  <span className={`rank-num${i < 3 ? ' gold' : ''}`}>
                    {i < 3 ? <Icon name={`pickRate${i + 1}`} size={30} /> : i + 1}
                  </span>
                  <div>
                    <div className="rank-member-name">{heroLabel(h.name)}</div>
                    <div className="rank-member-meta" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <img src={ROLE_ICONS[role]} alt="" style={{ width: 13, height: 13 }} />
                      {ROLE_LABEL_KR[role]}
                    </div>
                  </div>
                  <div className="rank-pts">
                    {h.pickRate}
                  </div>
                </div>
              );
            })}
          </div></div>
        </section>

        <section className="main-section main-side main-side--news">
          <div className="main-section-head">
            <h2 className="main-section-title">세나리 뉴스 & 패치 브리핑</h2>
          </div>
          <div className="luxury-panel main-surface"><div className="main-news-scroller">
            {news.filter((n) => n.title).map((n) => {
              const url = n.url || n.link || '';
              const body = String(n.body || '').trim();
              return (
                <div key={n.id} className="main-news-card">
                  <div className="main-news-card-top">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="main-news-meta"><b>{n.tag || '라운지'}</b>{n.date}</div>
                      <div className="main-news-title">{n.title}</div>
                    </div>
                    {url ? (
                      <a
                        href={url.startsWith('http') ? url : `https://${url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ops"
                        style={{ flexShrink: 0, alignSelf: 'center', fontSize: 12, padding: '8px 12px', textDecoration: 'none' }}
                      >
                        열기
                      </a>
                    ) : null}
                  </div>
                  {body ? (
                    <div className="main-news-card-body">{body}</div>
                  ) : null}
                </div>
              );
            })}
          </div></div>
        </section>
      </div>
    </div>
  );
}
