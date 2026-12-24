import { useState } from 'react';
import InGameDeckCard from './InGameDeckCard';
import BossStage from './BossStage';
import DeckLikeButton from './DeckLikeButton';
import { AuthorMeta } from './PublicProfileModal';
import { TOTALWAR_TIERS } from '../data/totalwarTiers';
import { PvpModeBadge } from './PvpModeToggle';
import { pets } from '../data/pets';

const resolvePet = (petId) => pets.find(p => p.id === petId) || pets[0];

export default function TotalWarPanel({
  totalwarBuilds,
  onCreate,
  onEdit,
  onDelete,
  resolveHeroByName,
  likeUserId,
  onToggleLike,
  onOpenProfile,
  canDeleteBuild,
}) {
  const [activeTier, setActiveTier] = useState('legend');
  const tier = TOTALWAR_TIERS.find(t => t.id === activeTier) || TOTALWAR_TIERS[0];
  const builds = totalwarBuilds[activeTier] || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <BossStage
        label="등급"
        artUrl={tier.iconUrl}
        emblem
        tone={tier.color}
        title={`${tier.label} 등급`}
        desc={`총력전 · ${tier.deckCount}팀 편성`}
        tabs={TOTALWAR_TIERS.map((t) => ({ id: t.id, name: t.label, sub: `${t.deckCount}팀` }))}
        value={activeTier}
        onChange={setActiveTier}
        actionLabel="공략 추가"
        onAction={() => onCreate?.(activeTier, tier.deckCount)}
      />

      {builds.length === 0 && (
        <div className="list-empty">등록된 공략이 없습니다. 위 「공략 추가」로 등록해 보세요.</div>
      )}

      {builds.map(b => (
        <div key={b.id} className="luxury-panel totalwar-build-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="totalwar-build-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="build-title-heading" style={{ minWidth: 0, flex: '1 1 180px' }}>
              <div className="build-title-name" style={{ fontSize: '16px' }}>{b.title}</div>
              <AuthorMeta
                author={b.author}
                authorId={b.authorId}
                updatedAt={b.updatedAt}
                prefix=""
                onOpenProfile={onOpenProfile}
              />
            </div>
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0, marginLeft: 'auto' }}>
              <DeckLikeButton
                likedBy={b.likedBy}
                myId={likeUserId}
                onToggle={() => onToggleLike?.(b.id, activeTier)}
              />
              {canDeleteBuild?.(b) && (
                <button type="button" onClick={() => onEdit?.(b, activeTier, tier.deckCount)} className="btn-edit">수정</button>
              )}
              {canDeleteBuild?.(b) && (
                <button type="button" onClick={() => {
                  if (!confirm('이 총력전 공략을 삭제할까요?')) return;
                  onDelete?.(b.id, b.title, activeTier);
                }} className="btn-danger-solid">삭제</button>
              )}
            </div>
          </div>
          <div className="totalwar-deck-row">
            {(b.decks || []).map((d, i) => (
              <InGameDeckCard
                key={i}
                teamName={`${i + 1}팀`}
                overviewTitle={b.title ? `${b.title} · ${i + 1}팀` : `${i + 1}팀`}
                formationId={d.formationId || 'protect'}
                heroList={(d.heroNames || []).map((name, idx) => {
                  const baseHero = resolveHeroByName?.(name);
                  return baseHero ? { hero: baseHero, gearConfig: (d.heroGearConfigs || [])[idx] } : name;
                })}
                contentMode="pvp"
                compact
                petObj={resolvePet(d.petId)}
                reservedSkills={d.reservedSkills}
                pvpMode={d.mode}
                headerSlot={<div style={{ display: 'flex', justifyContent: 'flex-end' }}><PvpModeBadge mode={d.mode} size="sm" /></div>}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
