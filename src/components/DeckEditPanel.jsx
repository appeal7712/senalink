import ExclusiveGearButton from './ExclusiveGearPicker';
import HeroGearPanel, { emptyGearConfig } from './HeroGearPanel';
import HeroGridPicker from './HeroGridPicker';
import { heroes as allHeroes } from '../data/heroes';
import { heroLabel } from '../lib/heroName';

/**
 * 덱 편성 창 작업 칸 — 모든 편성 창 공통 (덱 카드 옆 한 칸에서 「영웅 선택」 ↔ 「장비 세팅」).
 * 보여줄 쪽은 부모의 useDeckEditView(lib/deckEditView.js)가 정한다. 모양은 styles/deckEditPanel.css.
 */
export default function DeckEditPanel({
  heroes = allHeroes,
  heroNames = [],
  slot = 0,
  onSlotChange,
  onPick,
  gear = [],
  onGearChange,
  max = 5,
  view,
  onViewChange,
}) {
  const filled = heroNames.filter(Boolean).length;
  const currentName = heroNames[slot] || '';
  const showGear = view === 'gear' && filled > 0;
  const isFull = !currentName && filled >= max;

  // 빈 칸을 고른 채 장비 탭을 열면 첫 영웅 장비 (HeroGearPanel과 같은 기준)
  const gearIdx = currentName ? slot : heroNames.findIndex(Boolean);
  const patchGear = (patch) => {
    const next = [...gear];
    while (next.length <= gearIdx) next.push(emptyGearConfig());
    next[gearIdx] = { ...next[gearIdx], ...patch };
    onGearChange(next);
  };

  let hint = '밝게 표시된 칸에 들어갈 영웅을 고르세요';
  if (currentName) hint = `${heroLabel(currentName)} 자리에 바꿔 넣을 영웅을 고르세요`;
  else if (isFull) hint = `${max}명을 모두 골랐어요. 바꾸려면 덱에서 영웅을 누르세요`;

  return (
    <div className="glass-inset editing-build-gear-panel editing-build-right-panel deck-work-panel">
      <div className="deck-work-tabs" role="tablist" aria-label="덱 편성 단계">
        <button
          type="button"
          role="tab"
          aria-selected={!showGear}
          className={`deck-work-tab${showGear ? '' : ' is-on'}`}
          onClick={() => onViewChange('hero')}
        >
          영웅 선택 <span>{filled}/{max}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={showGear}
          className={`deck-work-tab${showGear ? ' is-on' : ''}`}
          disabled={filled === 0}
          title={filled === 0 ? '영웅을 먼저 골라 주세요' : undefined}
          onClick={() => onViewChange('gear')}
        >
          장비 세팅
        </button>
        {showGear ? (
          <div className="deck-work-extra">
            <ExclusiveGearButton heroName={heroNames[gearIdx]} gear={gear[gearIdx]} onChange={patchGear} />
          </div>
        ) : <p className="deck-work-hint">{hint}</p>}
      </div>

      {/* 검색어 · 역할 필터가 남도록 숨기기만 함 */}
      <div className="deck-work-view deck-work-view--hero" hidden={showGear}>
        <HeroGridPicker
          heroes={heroes}
          selectedNames={heroNames.filter(Boolean)}
          onPick={onPick}
          currentSlotName={currentName}
          fillHeight
          loungeDensity
          showSearch
        />
      </div>
      {showGear ? (
        <div className="deck-work-view deck-work-view--gear">
          <HeroGearPanel
            embedded
            showTitle={false}
            showDetail={false}
            heroNames={heroNames}
            configs={gear}
            selectedIdx={slot}
            onSelectIdx={onSlotChange}
            onChange={onGearChange}
          />
        </div>
      ) : null}
    </div>
  );
}
