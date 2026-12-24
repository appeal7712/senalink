import Icon from './icons/Icon';

/**
 * 공성전 · 강림 · 총력전 · 결투장 공통 머리 화면 — 고른 보스의 원화 + 이름 + 버튼, 아래에 요일/보스 탭.
 * 색(tone)은 지금 고른 보스 하나만 쓴다: 원화 뒤 빛 · 탭 밑줄. 고르지 않은 탭은 무채색.
 */
export default function BossStage({ art, artUrl, emblem, tone, title, desc, actionLabel, onAction, actionIcon = 'plus', extra, secondary, tabs, value, onChange, label, className = '', children }) {
  const src = artUrl || `/images/boss-art/${art}.webp`;
  return (
    <section className={`boss-stage${className ? ` ${className}` : ''}`} style={{ '--tone': tone }}>
      <div className="boss-stage-art" aria-hidden>
        <img key={src} src={src} className={emblem ? 'is-emblem' : undefined} alt="" draggable={false} />
      </div>
      <div className="boss-stage-body">
        <h2>{title}</h2>
        {desc ? <p className="boss-stage-desc">{desc}</p> : null}
        {extra}
        {onAction || secondary ? (
          <div className="boss-stage-actions">
            {onAction ? (
              <button type="button" onClick={onAction} className="btn-ops">
                <Icon name={actionIcon} size={13} /> {actionLabel}
              </button>
            ) : null}
            {secondary}
          </div>
        ) : null}
      </div>
      {tabs ? <div className="boss-stage-tabs" role="tablist" aria-label={label}>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={value === t.id}
            className={value === t.id ? 'is-on' : ''} onClick={() => onChange(t.id)}>
            <strong>{t.name}</strong>
            {t.sub ? <span>{t.sub}</span> : null}
          </button>
        ))}
      </div> : null}
      {children}
    </section>
  );
}
