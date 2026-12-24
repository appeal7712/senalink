import { useMemo, useState, useEffect, useRef } from 'react';
import { heroes } from '../../data/heroes';
import { pets } from '../../data/pets';
import InGameDeckCard from '../../components/InGameDeckCard';
import DeckEditPanel from '../../components/DeckEditPanel';
import { useDeckEditView } from '../../lib/deckEditView';
import { dropHeroReservations } from '../../lib/skillReservations';
import SkillStepAdder from '../../components/SkillStepAdder';
import { nextEmptySlotAfter } from '../../lib/deckSlots';
import { emptyGearConfig, buildOptionCode } from '../../components/HeroGearPanel';
import SkillReservationBoard from '../../components/SkillReservationBoard';
import { RoundMark, SkillDirBadge } from '../../components/SkillTimelineSteps';
import { SKILL_RESERVE_ICON_SIZE } from '../../lib/skillReserveIcon';
import { SkillReservePlateIcon } from '../../components/icons/GameIconPlate';
import Icon from '../../components/icons/Icon';
import ModalScrim from '../../components/ModalScrim';
import PvpModeToggle, { normalizePvpMode } from '../../components/PvpModeToggle';
import { MetaDeckKindToggle, normalizeMetaDeckKind } from '../../components/ArenaDeckKind';
import { ARENA_TIERS, normalizeArenaTier } from '../../data/arenaTiers';
import DeckTierStars, { normalizeDeckTier } from '../../components/DeckTierStars';
import { DeckEditDetailField, DeckEditField, DeckEditFields, DeckEditTitleField } from '../../components/DeckEditHeader';
import { communitySkillMode } from '../../data/communityCatalog';
import { emptyCommunityGuide } from '../../lib/communityGuides';
import { backdropDismissProps } from '../../utils/backdropDismiss';
import { useUnsavedGuard } from '../../utils/unsavedGuard';
import { deckEditScrollBodyWrapperProps, deckEditScrollGridBodyStyle, deckEditScrollModalClassSuffix, getDeckEditScrollKindFromArenaFlag, useDeckEditScrollWheelForward } from '../../lib/deckEditScrollModal';
import { resetDeckDragState } from '../../utils/deckDrag';
import { heroLabel } from '../../lib/heroName';

const padNames5 = (names = []) => {
  const next = (names || []).map((n) => n || '');
  while (next.length < 5) next.push('');
  return next.slice(0, 5);
};

const padGear5 = (list = []) => Array.from({ length: 5 }, (_, i) => ({
  ...emptyGearConfig(),
  ...(list?.[i] || {}),
}));

function resolveHeroByName(name) {
  if (!name || !String(name).trim()) return null;
  const raw = String(name);
  const clean = raw.replace('(각성)', '').trim();
  return heroes.find((x) => x.name === raw)
    || heroes.find((x) => x.name.replace('(각성)', '').trim() === clean)
    || null;
}

const fieldStyle = {
  width: '100%', padding: '8px 10px', background: '#07090e', border: '1px solid var(--border-gold)',
  color: '#fff', borderRadius: 8, fontSize: 13, fontWeight: 700, boxSizing: 'border-box', colorScheme: 'dark',
};

/**
 * 공용 허브 전용 덱 에디터.
 * 길드 허브 editing-build-* 그리드/클래스를 재사용하되 상태·저장은 communityGuides 만 사용.
 */
export default function CommunityGuideEditor({
  initial,
  authorName,
  authorId,
  onSave,
  onClose,
}) {
  const skillMeta = communitySkillMode(initial.category);
  const isArena = initial.category === 'arena';
  const isTimeline = skillMeta.mode === 'timeline';
  const maxRes = skillMeta.maxReservations || 3;
  const contentMode = skillMeta.layout === 'pvp' ? 'pvp' : 'pve';
  const deckEditScrollKind = getDeckEditScrollKindFromArenaFlag(isArena) || (contentMode === 'pve' ? 'pve' : null);
  const deckEditScrollBodyRef = useRef(null);
  useDeckEditScrollWheelForward(deckEditScrollBodyRef, !!deckEditScrollKind);
  const lockedArenaKind = initial.arenaKind === 'advanced' ? 'advanced' : 'normal';

  useEffect(() => () => resetDeckDragState(), []);

  const [title, setTitle] = useState(initial.title || '');
  const [deckTier, setDeckTier] = useState(() => normalizeDeckTier(initial.tier));
  const [otherDetail, setOtherDetail] = useState(() => (typeof initial.otherDetail === 'string' ? initial.otherDetail : ''));
  const [arenaTier, setArenaTier] = useState(normalizeArenaTier(initial.arenaTier || 'bronze'));
  const [deckKind, setDeckKind] = useState(normalizeMetaDeckKind(initial.deckKind));
  const [mode, setMode] = useState(normalizePvpMode(initial.mode));
  const [formationId, setFormationId] = useState(initial.formationId || 'protect');
  const [heroNames, setHeroNames] = useState(() => padNames5(initial.heroNames));
  const [gear, setGear] = useState(() => padGear5(initial.heroGearConfigs));
  const [reserved, setReserved] = useState(() => (
    isTimeline
      ? []
      : (Array.isArray(initial.reservedSkills) ? initial.reservedSkills.filter(Boolean) : [])
  ));
  const [timeline, setTimeline] = useState(() => (
    isTimeline
      ? (Array.isArray(initial.skillSequence) ? initial.skillSequence.filter(Boolean) : [])
      : []
  ));
  const [speedOrder, setSpeedOrder] = useState(initial.speedOrderNames || []);
  const [speedIgnored, setSpeedIgnored] = useState(initial.speedIgnoredNames || []);
  const [petId, setPetId] = useState(initial.petId || pets[0]?.id || '');
  const [slot, setSlot] = useState(0);
  const [turnInput, setTurnInput] = useState('0턴');
  const [newHero, setNewHero] = useState('');
  const [fineTurnPick, setFineTurnPick] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [saving, setSaving] = useState(false);

  const petObj = useMemo(() => pets.find((p) => p.id === petId) || pets[0], [petId]);
  const filledNames = heroNames.filter(Boolean);

  const editView = useDeckEditView({ heroNames });

  const setHeroAt = (idx, name) => {
    const next = padNames5(heroNames);
    if (name && next.some((n, i) => i !== idx && n === name)) return;
    next[idx] = name;
    setHeroNames(next);
  };

  const pickHero = (name) => {
    const next = padNames5(heroNames);
    if (name && next.some((n, i) => i !== slot && n === name)) return;
    next[slot] = name;
    setHeroNames(next);
    const nextEmpty = nextEmptySlotAfter(next, slot);
    if (nextEmpty !== -1) setSlot(nextEmpty);
  };

  /** 넣은 영웅 빼기 — 그 칸 장비 · 스킬 예약도 비움. 스킬 시전 순서는 실수로 날리지 않게 그대로 둠 */
  const removeHeroAt = (idx) => {
    const removed = heroNames[idx];
    if (!removed) return;
    setHeroAt(idx, '');
    setGear(padGear5(gear).map((g, i) => (i === idx ? emptyGearConfig() : g)));
    setReserved((prev) => dropHeroReservations(prev, removed));
    setSlot(idx);
  };

  const onDrop = (payload, toIdx) => {
    if (!payload) return;
    if (payload.source === 'slot' && typeof payload.fromIdx === 'number') {
      const next = padNames5(heroNames);
      const from = payload.fromIdx;
      const tmp = next[toIdx];
      next[toIdx] = next[from];
      next[from] = tmp;
      setHeroNames(next);
      const nextGear = padGear5(gear);
      const tmpGear = nextGear[toIdx];
      nextGear[toIdx] = nextGear[from];
      nextGear[from] = tmpGear;
      setGear(nextGear);
      return;
    }
    if (payload.name) setHeroAt(toIdx, payload.name);
  };

  const toggleFineTurnPick = () => {
    if (fineTurnPick) {
      const picked = Number(String(turnInput).match(/(\d+)/)?.[1]) || 0;
      setTurnInput(`${Math.min(68, Math.ceil(picked / 4) * 4)}턴`);
    }
    setFineTurnPick(!fineTurnPick);
  };

  const stepHero = heroNames.includes(newHero) && newHero ? newHero : (filledNames[0] || '');

  const addTimelineStep = (dir) => {
    if (!stepHero) return;
    setTimeline((prev) => [...prev, {
      heroName: stepHero,
      dir,
      round: turnInput,
      text: newNote.trim(),
    }]);
    setNewNote('');
  };

  const guardClose = useUnsavedGuard(true, {
    title, deckTier, otherDetail, arenaTier, deckKind, mode, formationId, heroNames, gear,
    reserved, timeline, speedOrder, speedIgnored, petId,
  });

  const handleSave = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      alert('제목을 입력해 주세요.');
      return;
    }
    if (filledNames.length === 0) {
      alert('영웅을 한 명 이상 배치해 주세요.');
      return;
    }
    try {
      setSaving(true);
      const gearWithCode = padGear5(gear).map((g) => ({
        ...g,
        optionCode: buildOptionCode(g) || g.optionCode || '',
      }));
      const payload = emptyCommunityGuide({
        ...initial,
        title: trimmed,
        author: authorName,
        authorId,
        arenaKind: isArena ? lockedArenaKind : null,
        arenaTier: isArena ? arenaTier : null,
        tier: contentMode === 'pve' ? normalizeDeckTier(deckTier) : normalizeDeckTier(initial.tier),
        ...(contentMode === 'pve' ? { otherDetail: otherDetail.trim() } : {}),
        deckKind: isArena ? deckKind : initial.deckKind,
        mode: (isArena || skillMeta.layout === 'pvp') ? mode : initial.mode,
        formationId,
        heroNames: padNames5(heroNames),
        heroGearConfigs: gearWithCode,
        petId,
        reservedSkills: isTimeline ? [] : reserved,
        skillSequence: isTimeline ? timeline : reserved,
        speedOrderNames: speedOrder,
        speedIgnoredNames: speedIgnored,
      });
      await onSave(payload);
    } catch (e) {
      alert(e?.message || '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalScrim style={{ zIndex: 3500, padding: 16, overflow: 'hidden' }} {...backdropDismissProps(guardClose(onClose))}>
      <div
        className={`luxury-panel glass-modal editing-build-modal${deckEditScrollModalClassSuffix(deckEditScrollKind)}`}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          width: '94vw', maxWidth: 1520, maxHeight: '88vh', padding: 0,
          display: 'flex', flexDirection: 'column', borderRadius: 28, minHeight: 0, overflow: 'hidden',
        }}
      >
        <div className="editing-build-modal-header" style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '12px 20px', background: 'rgba(255,255,255,0.04)',
          borderBottom: '1px solid rgba(255,255,255,0.10)', flexShrink: 0,
        }}>
          <div className="editing-build-modal-header-main" style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1, flexWrap: 'wrap' }}>
            <div className="editing-build-modal-title-row">
              <h3 className="editing-build-title" style={{ fontSize: 17, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', margin: 0 }}>
                {isArena
                  ? `${lockedArenaKind === 'advanced' ? '이벤트 결투장' : '결투장'} 공략 ${initial.id ? '수정' : '생성'}`
                  : (initial.id ? '공용 공략 수정' : '공용 공략 생성')}
              </h3>
              <button type="button" className="editing-build-modal-close editing-build-modal-close--mobile" onClick={guardClose(onClose)} title="모달 닫기">
                <Icon name="closeBtn" size={26} />
              </button>
            </div>
            <DeckEditTitleField value={title} onChange={(e) => setTitle(e.target.value)} placeholder="공략 제목" />

            {contentMode === 'pve' && (
              <DeckEditFields>
                <DeckEditField label="추천도">
                  <DeckTierStars tier={deckTier} onChange={setDeckTier} />
                </DeckEditField>
                <DeckEditDetailField value={otherDetail} onChange={(e) => setOtherDetail(e.target.value)} placeholder="예: 보스 패턴·주의할 점" />
              </DeckEditFields>
            )}

            {isArena && (
              <DeckEditFields>
                <DeckEditField label="덱 티어">
                  <select
                    value={arenaTier}
                    onChange={(e) => setArenaTier(e.target.value)}
                    style={{ ...fieldStyle, padding: '6px 8px', fontSize: 12, minWidth: 120 }}
                  >
                    {ARENA_TIERS.map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </DeckEditField>
                <DeckEditField label="세팅">
                  <PvpModeToggle mode={mode} onChange={setMode} />
                </DeckEditField>
                <DeckEditField label="덱 유형">
                  <MetaDeckKindToggle kind={deckKind} onChange={setDeckKind} />
                </DeckEditField>
              </DeckEditFields>
            )}
          </div>

          <div className="editing-build-author-row" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button type="button" className="editing-build-modal-close editing-build-modal-close--desktop" onClick={guardClose(onClose)} title="모달 닫기">
              <Icon name="closeBtn" size={26} />
            </button>
          </div>
        </div>

        <div
          ref={deckEditScrollKind ? deckEditScrollBodyRef : null}
          {...deckEditScrollBodyWrapperProps(deckEditScrollKind)}
        >
        <div
          className={`editing-build-grid editing-build-modal-body ${contentMode === 'pvp' ? 'is-pvp' : 'is-pve'}`}
          style={deckEditScrollGridBodyStyle(deckEditScrollKind)}
        >
          <div className="editing-build-left-stack">
          <div className="editing-build-deck-slot" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <InGameDeckCard
              teamName=""
              overviewTitle={title || ''}
              formationId={formationId}
              onFormationChange={setFormationId}
              petObj={petObj}
              onPetChange={(p) => setPetId(p.id)}
              heroList={heroNames.map((name, idx) => {
                const base = resolveHeroByName(name);
                return base ? { hero: base, gearConfig: gear[idx] } : name;
              })}
              onSlotClick={(idx) => { setSlot(idx); editView.openSlot(idx); }}
              selectedSlotIdx={slot}
              isSelected
              isEditMode
              contentMode={contentMode}
              reservedSkills={isTimeline ? [] : reserved}
              onReservationChange={contentMode === 'pvp' ? setReserved : undefined}
              maxReservations={maxRes}
              onHeroDrop={onDrop}
              onHeroRemove={removeHeroAt}
              speedOrderNames={speedOrder}
              speedIgnoredNames={speedIgnored}
              onSpeedConfigChange={({ orderNames, ignoredNames }) => {
                setSpeedOrder(orderNames);
                setSpeedIgnored(ignoredNames);
              }}
            />
          </div>

          <div className="glass-inset editing-build-detail-panel" style={{ padding: '8px 12px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 11, color: 'var(--accent-cyan)', fontWeight: 700 }}>
              세팅 디테일{heroNames[slot] ? ` · ${heroLabel(heroNames[slot])}` : ''}
            </div>
            <textarea
              className="editing-build-detail-textarea"
              rows={3}
              value={gear[slot]?.detailNote || ''}
              onChange={(e) => {
                const next = padGear5(gear);
                next[slot] = { ...next[slot], detailNote: e.target.value };
                setGear(next);
              }}
              placeholder={contentMode === 'pvp' ? '예: 속공1순위, 효적50이상, 효저100최대한' : '예: 치확 67% · 약공 46%에 가깝게'}
              style={{
                width: '100%', padding: '8px 12px', background: '#07090e', border: '1px solid var(--border-gold)',
                color: '#e2e8f0', borderRadius: 7, fontSize: 14, fontWeight: 700, lineHeight: 1.5,
                boxSizing: 'border-box', resize: 'none', fontFamily: 'inherit',
              }}
            />
          </div>
          </div>

          <DeckEditPanel
            heroNames={heroNames}
            slot={slot}
            onSlotChange={setSlot}
            onPick={pickHero}
            gear={gear}
            onGearChange={setGear}
            view={editView.view}
            onViewChange={editView.setView}
          />

          {skillMeta.layout === 'pve' && (
            <div className="editing-build-timeline-col" style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
              {isTimeline ? (
                <>
                  <div className="glass-inset editing-build-timeline-list" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', flex: '0 0 auto' }}>
                    <div className="editing-build-timeline-list-head" style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                      marginBottom: 4, flexShrink: 0, flexWrap: 'wrap',
                    }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Icon name="clock" size={13} /> 스킬 시전 순서
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
                        {timeline.length}개
                      </div>
                    </div>
                    <div className="skill-timeline-scroller">
                      {timeline.length === 0 && (
                        <div style={{ fontSize: 11, color: '#fff', fontWeight: 700, textAlign: 'center', padding: '16px 0' }}>
                          아직 등록된 스킬 순서가 없습니다. 아래에서 추가해 주세요.
                        </div>
                      )}
                      {timeline.map((step, idx) => (
                        <div key={idx} style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          background: 'rgba(255,255,255,0.03)', padding: '6px 10px', borderRadius: 8, flexShrink: 0, marginBottom: 4,
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                            <RoundMark round={step.round} />
                            <strong style={{ color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{heroLabel(step.heroName)}</span>
                              <SkillDirBadge dir={step.dir} />
                            </strong>
                            {step.text ? <span style={{ color: '#fff', fontSize: 11, fontWeight: 700 }}>- {step.text}</span> : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => setTimeline((prev) => prev.filter((_, i) => i !== idx))}
                            className="skill-step-remove" aria-label="이 단계 빼기">
                            <Icon name="close" size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <SkillStepAdder
                    heroNames={heroNames}
                    resolveHeroByName={resolveHeroByName}
                    turn={turnInput}
                    onTurnChange={setTurnInput}
                    fine={fineTurnPick}
                    onToggleFine={toggleFineTurnPick}
                    hero={stepHero}
                    onHeroChange={setNewHero}
                    memo={newNote}
                    onMemoChange={setNewNote}
                    onAdd={addTimelineStep}
                  />
                </>
              ) : (
                <div className="glass-inset editing-build-timeline-list editing-build-reservation-panel" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
                  <div className="editing-build-reservation-head">
                    <SkillReservePlateIcon reservedSkills={reserved} size={SKILL_RESERVE_ICON_SIZE} /> 스킬 예약 ({reserved.filter(Boolean).length}/{maxRes})
                  </div>
                  <SkillReservationBoard
                    heroNames={heroNames}
                    resolveHeroByName={resolveHeroByName}
                    value={reserved}
                    onChange={setReserved}
                    maxReservations={maxRes}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        </div>

        <div style={{ padding: '12px 24px', background: 'rgba(255,255,255,0.04)', borderTop: '1px solid rgba(255,255,255,0.10)', flexShrink: 0 }}>
          <button type="button" onClick={handleSave} disabled={saving} className="btn-ops" style={{ width: '100%', padding: 11, justifyContent: 'center', borderRadius: 12, fontSize: 14 }}>
            <Icon name="save" size={15} /> {saving ? '저장 중…' : '공략 저장'}
          </button>
        </div>
      </div>
    </ModalScrim>
  );
}
