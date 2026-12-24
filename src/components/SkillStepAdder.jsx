import HeroPortraitCard from './HeroPortraitCard';
import { heroLabel } from '../lib/heroName';

const TURNS = Array.from({ length: 18 }, (_, i) => i * 4);
const TURNS_FINE = Array.from({ length: 70 }, (_, i) => i);
const DIRS = [
  { id: 'upper', label: '위 스킬' },
  { id: 'down', label: '아래 스킬' },
  { id: 'awaken', label: '각성' },
];
const BASIC = { id: 'basic', label: '평타' };

/**
 * PvE 스킬 시전 순서 추가 — 턴 → 영웅 → 스킬. 스킬 버튼을 누르면 바로 추가된다.
 * 길드 공성 · 강림, 공용 PvE 공략이 같이 쓴다. 턴 저장값은 「12턴」 문자열 그대로.
 */
export default function SkillStepAdder({
  heroNames = [],
  resolveHeroByName,
  turn,
  onTurnChange,
  lockedBefore = 0,
  fine,
  onToggleFine,
  hero,
  onHeroChange,
  memo,
  onMemoChange,
  onAdd,
}) {
  const names = heroNames.filter(Boolean);
  const picked = Number(String(turn).match(/(\d+)/)?.[1]);

  return (
    <div className="glass-inset editing-build-timeline-add skill-adder">
      <div className="skill-adder-row">
        <strong>턴{lockedBefore > 0 ? <small>{lockedBefore}턴부터</small> : null}</strong>
        <button
          type="button"
          className={`skill-turn-fine-toggle${fine ? ' is-on' : ''}`}
          aria-pressed={fine}
          onClick={onToggleFine}
        >
          전체 턴 세부 설정
        </button>
      </div>
      <div className={`skill-adder-turns${fine ? ' is-fine' : ''}`}>
        {(fine ? TURNS_FINE : TURNS).map((n) => (
          <button
            key={n}
            type="button"
            className={picked === n ? 'is-on' : ''}
            aria-pressed={picked === n}
            disabled={lockedBefore > 0 && n < lockedBefore}
            onClick={() => onTurnChange(`${n}턴`)}
          >
            {n}
          </button>
        ))}
      </div>

      {names.length === 0 ? (
        <p className="skill-adder-empty">덱에 영웅을 넣으면 스킬 순서를 추가할 수 있어요.</p>
      ) : (
        <>
          <div className="skill-adder-heroes" role="group" aria-label="스킬을 쓸 영웅">
            {names.map((name) => {
              const base = resolveHeroByName(name);
              return (
                <button
                  key={name}
                  type="button"
                  className={hero === name ? 'is-on' : ''}
                  aria-pressed={hero === name}
                  onClick={() => onHeroChange(name)}
                >
                  {base ? <span className="skill-adder-face"><HeroPortraitCard hero={base} showStars={false} showRole={false} showName={false} /></span> : null}
                  <span className="skill-adder-name">{heroLabel(name)}</span>
                </button>
              );
            })}
          </div>
          <input
            className="skill-adder-memo"
            value={memo}
            onChange={(e) => onMemoChange(e.target.value)}
            placeholder="메모 (선택) 예: 도트가 걸려 있어야 함"
            aria-label="메모"
          />
          <div className="skill-adder-dirs" role="group" aria-label="추가할 스킬">
            {(fine ? [BASIC, ...DIRS] : DIRS).map((d) => (
              <button key={d.id} type="button" onClick={() => onAdd(d.id)}>+ {d.label}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
