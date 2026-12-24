import { useEffect, useState } from 'react';
import { getContentSeasonStatuses, seasonNowMs } from '../lib/contentSeasonSchedule';

const THEME_CLASS = {
  expedition: 'theme-expedition',
  guildwar: 'theme-guildwar',
  advanced_arena: 'theme-arena',
  totalwar: 'theme-totalwar',
};

const ROUND_TOTAL = {
  guildwar: 18,
  totalwar: 22,
};

const HOUR_MS = 3_600_000;

function readSeasons() {
  const nowMs = seasonNowMs();
  return { items: getContentSeasonStatuses(new Date(nowMs)), nowMs };
}

function msUntilNextMinute() {
  const now = Date.now();
  return 60_000 - (now % 60_000);
}

/** 시즌 종료까지 — `3일 4시간 남음`(일주일 넘으면 일수만) · 하루 안 남으면 `5시간 남음` · 1시간 안 남으면 `곧 종료` */
function remainLabel(endsAtMs, nowMs) {
  const hours = Math.floor((endsAtMs - nowMs) / HOUR_MS);
  if (hours < 1) return '곧 종료';
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (!days) return `${rest}시간 남음`;
  return rest && days < 7 ? `${days}일 ${rest}시간 남음` : `${days}일 남음`;
}

/** 시즌 밖이면 어느 시즌의 종료일인지 붙임 — `지난 시즌 12.24 종료` · `다음 시즌 01.05 종료` */
function endLabel(item, running, nowMs) {
  if (!item.endsAtLabel) return '시즌 일정 확인';
  if (running) return item.burning ? item.endsAtLabel : item.endsAtLabel.slice(5);
  return `${item.endsAtMs > nowMs ? '다음' : '지난'} 시즌 ${item.endsAtLabel.slice(5)}`;
}

/**
 * 히어로 아래 — 컨텐츠 시즌 카드 (뒤집지 않고 한 면에 다 보임)
 * 게임 원화가 칸을 채움(public/images/season-art/<id>.webp — scripts/make-season-art.py).
 * 진행 중(burning) = 넓은 칸 + 제 색, 그 외 = 좁은 칸 + 어두운 흑백. 정본: docs/content-season-schedule.md §0
 */
export default function ContentSeasonBadges() {
  const [{ items, nowMs }, setState] = useState(readSeasons);

  useEffect(() => {
    const tick = () => setState(readSeasons());
    tick();

    let interval = 0;
    const timer = window.setTimeout(() => {
      tick();
      interval = window.setInterval(tick, 60_000);
    }, msUntilNextMinute());

    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!items.length) return null;

  const columns = items.map((i) => (i.burning ? 'minmax(0, 1.55fr)' : 'minmax(0, 1fr)')).join(' ');

  return (
    <section className="season-board" aria-label="컨텐츠 시즌 현황">
      <div className="season-board-grid" style={{ '--season-cols': columns }}>
        {items.map((item) => {
          const pct = Math.round((item.progress || 0) * 100);
          const running = item.progress > 0 && item.progress < 1 && item.endsAtMs > nowMs;
          const showRule = item.id === 'advanced_arena' && item.seasonRuleIcon;
          const showRound = item.round && ROUND_TOTAL[item.id];

          return (
            <article
              key={item.id}
              className={`season-card ${THEME_CLASS[item.id] || ''}${item.burning ? ' is-live' : ' is-prep'}`}
            >
              <img className="season-card-art" src={`/images/season-art/${item.id}.webp`} alt="" decoding="async" draggable={false} />
              <div className="season-card-copy">
                <h3 className="season-card-title">{item.name}</h3>
                <p className="season-card-status">{item.frontStatus || '시즌 준비'}</p>
                {showRule ? (
                  <p className="season-card-rule"><img src={item.seasonRuleIcon} alt="" width={18} height={18} />{item.seasonRuleTitle}</p>
                ) : null}
                {showRound ? (
                  <p className="season-card-round">{item.round} / {ROUND_TOTAL[item.id]} 라운드</p>
                ) : null}
              </div>
              <div className="season-card-foot">
                {running ? (
                  <div
                    className="season-card-meter"
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${item.name} 시즌 진행률`}
                  >
                    <span style={{ width: `${pct}%` }} />
                  </div>
                ) : null}
                <p className="season-card-time">
                  {running ? <b>{remainLabel(item.endsAtMs, nowMs)}</b> : null}
                  <span className="season-card-end">{endLabel(item, running, nowMs)}</span>
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
