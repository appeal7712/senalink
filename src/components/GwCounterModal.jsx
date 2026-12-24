import { useState } from 'react';
import Icon from './icons/Icon';
import InGameDeckCard from './InGameDeckCard';
import ModalScrim from './ModalScrim';
import GwResult from './GwResult';
import { formatUpdateAtDisplay } from './PublicProfileModal';
import { backdropDismissProps } from '../utils/backdropDismiss';
import { normalizeFormationId, padNames5, resolvePet } from '../lib/gwDeckView';

/**
 * 길드전 공격 덱 상세 창 — 홈 오더 · 공격 탭 공용.
 * 창에서는 이번 라운드 내 결과만 적음. 승률 · 후기는 목록의 덱 밑 박스(GwDeckInfo)에서 봄(밍봉 확정).
 */
export default function GwCounterModal({ counter, target, results, resolveHeroByName, onClose, onCopy }) {
  const [covered, setCovered] = useState(false);
  const note = counter.otherDetail || counter.gearNote;
  return (
    <ModalScrim
      ownBack
      className={`gw-inspect-scrim${covered ? ' modal-scrim--covered' : ''}`}
      style={{ zIndex: 3700, padding: '16px', ...(covered ? { display: 'none' } : {}) }}
      {...backdropDismissProps(onClose)}
    >
      <div onClick={(e) => e.stopPropagation()} className="glass-modal gw-inspect-modal">
        <header className="gw-inspect-head">
          <h3><Icon name="swords" size={16} color="var(--accent-cyan)" /> {counter.title}</h3>
          <button type="button" aria-label="닫기" onClick={onClose}><Icon name="closeBtn" size={18} /></button>
        </header>
        <div className="gw-inspect-sub">
          <div className="build-title-meta">등록: <strong>{counter.author}</strong> ({formatUpdateAtDisplay(counter.updatedAt)})</div>
          {onCopy ? (
            <button type="button" className="btn-ops" onClick={() => onCopy(counter)}>
              <Icon name="copy" size={13} style={{ filter: 'invert(1)' }} /> 덱 복사
            </button>
          ) : null}
        </div>
        <div className="gw-inspect-stack">
          <div className="gw-inspect-deck">
            <InGameDeckCard
              teamName="카운터 덱"
              overviewTitle={counter.title || '카운터 덱'}
              formationId={normalizeFormationId(counter.formationId)}
              heroList={padNames5(counter.heroNames).map((name, idx) => {
                const hero = resolveHeroByName(name);
                return hero ? { hero, gearConfig: (counter.heroGearConfigs || [])[idx] } : name;
              })}
              slotCount={5}
              maxHeroes={3}
              petObj={resolvePet(counter.petId)}
              contentMode="pvp"
              reservedSkills={counter.reservedSkills}
              overviewNotes={note ? [{ label: '기타 디테일', text: note }] : []}
              onUnderlyingCover={setCovered}
              overviewEnemyDeck={target ? {
                title: target.title,
                formationId: normalizeFormationId(target.formationId),
                heroNames: padNames5(target.heroNames),
                petObj: resolvePet(target.petId),
                note: target.note || '',
              } : null}
            />
          </div>
        </div>
        <GwResult results={results} counter={counter} target={target} />
      </div>
    </ModalScrim>
  );
}
