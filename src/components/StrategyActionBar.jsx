import Icon from './icons/Icon';

/** 공략 탭 공통: 필터 아래 · 목록 위 — 왼쪽 맥락 / 오른쪽 생성 (판 없이 제목 줄로) */
export default function StrategyActionBar({
  title,
  /** 이 공략의 고유 색 (강림 보스 등) — 제목에만 */
  tone,
  hint,
  actionLabel = '공략 추가',
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}) {
  return (
    <div className="strategy-bar">
      <div className="strategy-bar-copy">
        <h2 style={tone ? { color: tone } : undefined}>{title}</h2>
        {hint ? <p>{hint}</p> : null}
      </div>
      <div className="strategy-bar-actions">
        {secondaryActionLabel && onSecondaryAction && (
          <button type="button" onClick={onSecondaryAction} className="btn-quiet">
            <Icon name="plus" size={13} />
            {secondaryActionLabel}
          </button>
        )}
        {onAction && (
          <button type="button" onClick={onAction} className="btn-ops">
            <Icon name="plus" size={13} />
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
