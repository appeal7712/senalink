import { useEffect, useMemo, useState } from 'react';
import Icon from '../../components/icons/Icon';
import SeasonRuleBadge from '../../components/SeasonRuleBadge';
import BossStage from '../../components/BossStage';
import PublicProfileModal from '../../components/PublicProfileModal';
import { META_DECK_KINDS, metaDeckKindTheme } from '../../components/ArenaDeckKind';
import CommunityGuideCard from './CommunityGuideCard';
import CommunityGuideEditor from './CommunityGuideEditor';
import CommunityTotalWarPanel from './CommunityTotalWarPanel';
import {
  COMMUNITY_ARENA_KINDS,
  COMMUNITY_PVP_MODES,
} from '../../data/communityCatalog';
import {
  canCreateCommunityGuide,
  canEditCommunityGuide,
  deleteCommunityGuide,
  emptyCommunityGuide,
  saveCommunityGuide,
  subscribeCommunityGuides,
} from '../../lib/communityGuides';
import { getAdvancedArenaSeasonRule } from '../../lib/contentSeasonSchedule';
import { useSuperAdmin } from '../../context/SuperAdminContext';
import { useUserProfile } from '../../context/UserProfileContext';
import { showToast } from '../../components/Toast';

const ONE_GUIDE_MSG = '한 명당 한 개의 공략만 올릴 수 있습니다.\n기존 공략을 삭제하고 올려주세요.';

export default function CommunityPvpPanel() {
  const [hubMode, setHubMode] = useState('arena'); // arena | arena_advanced | totalwar
  const activeMode = COMMUNITY_PVP_MODES.find((m) => m.id === hubMode) || COMMUNITY_PVP_MODES[0];

  return (
    <div style={{ width: '100%' }}>
      <div className="glass-inset community-pve-modes community-pvp-modes">
        {COMMUNITY_PVP_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`nav-tab-btn${hubMode === m.id ? ' active' : ''}`}
            onClick={() => setHubMode(m.id)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            {m.icon ? <Icon name={m.icon} size={14} /> : null}
            {m.label}
          </button>
        ))}
      </div>

      {hubMode === 'totalwar' ? (
        <CommunityTotalWarPanel />
      ) : (
        <CommunityArenaSection
          arenaKind={activeMode.arenaKind}
          bannerUrl={activeMode.banner}
        />
      )}
    </div>
  );
}

function CommunityArenaSection({ arenaKind, bannerUrl }) {
  const { isSuperAdmin } = useSuperAdmin();
  const { authUser, profile } = useUserProfile();
  const [guides, setGuides] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(null);
  const [profileUid, setProfileUid] = useState(null);
  const [filterDeckKind, setFilterDeckKind] = useState('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [seasonRule, setSeasonRule] = useState(() => (
    arenaKind === 'advanced' ? getAdvancedArenaSeasonRule() : null
  ));

  const hasNickname = Boolean(String(profile.nickname || '').trim());
  const canCreate = canCreateCommunityGuide({ isSuperAdmin, section: 'pvp', hasNickname });
  const activeArena = COMMUNITY_ARENA_KINDS.find((k) => k.id === arenaKind) || COMMUNITY_ARENA_KINDS[0];
  const myUid = authUser?.uid || '';

  useEffect(() => {
    setFilterDeckKind('all');
    setMineOnly(false);
  }, [arenaKind]);

  useEffect(() => {
    if (arenaKind !== 'advanced') {
      setSeasonRule(null);
      return undefined;
    }
    const tick = () => setSeasonRule(getAdvancedArenaSeasonRule());
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [arenaKind]);

  useEffect(() => {
    setLoadError('');
    return subscribeCommunityGuides(
      { section: 'pvp', category: 'arena' },
      setGuides,
      (err) => setLoadError(err?.message || '불러오기 실패'),
    );
  }, []);

  const myGuidesHere = useMemo(
    () => guides.filter((g) => g.arenaKind === arenaKind && g.authorId && g.authorId === myUid),
    [guides, arenaKind, myUid],
  );

  const filtered = useMemo(() => guides.filter((g) => {
    if (g.arenaKind !== arenaKind) return false;
    if (filterDeckKind !== 'all' && g.deckKind !== filterDeckKind) return false;
    if (mineOnly) {
      if (!myUid || g.authorId !== myUid) return false;
    }
    return true;
  }), [guides, arenaKind, filterDeckKind, mineOnly, myUid]);

  const openCreate = () => {
    if (!authUser) {
      alert('구글 로그인 후 이용해 주세요.');
      return;
    }
    if (!hasNickname) {
      alert('마이페이지에서 닉네임을 먼저 설정해 주세요.');
      return;
    }
    if (myGuidesHere.length > 0) {
      alert(ONE_GUIDE_MSG);
      return;
    }
    setEditing(emptyCommunityGuide({
      section: 'pvp',
      category: 'arena',
      contentKey: 'arena',
      arenaKind,
      arenaTier: profile.arenaTier || 'bronze',
      deckKind: filterDeckKind === 'all' ? 'attack' : filterDeckKind,
      title: `${activeArena.label} 공략`,
    }));
  };

  const toggleMineOnly = () => {
    if (!authUser) {
      alert('구글 로그인 후 이용해 주세요.');
      return;
    }
    setMineOnly((v) => !v);
  };

  const handleSave = async (payload) => {
    const isNew = !payload.id;
    if (isNew && myGuidesHere.length > 0) {
      alert(ONE_GUIDE_MSG);
      return;
    }
    await saveCommunityGuide({
      ...payload,
      section: 'pvp',
      category: 'arena',
      contentKey: 'arena',
      arenaKind: payload.arenaKind || arenaKind,
      author: profile.nickname,
      authorId: authUser.uid,
    });
    setEditing(null);
  };

  const handleDelete = async (guide) => {
    if (!canEditCommunityGuide(guide, { uid: authUser?.uid, isSuperAdmin, section: 'pvp' })) return;
    if (!window.confirm(`「${guide.title}」공략을 삭제할까요?`)) return;
    try {
      await deleteCommunityGuide(guide.id);
    } catch (e) {
      showToast(e?.message || '공략 삭제에 실패했습니다.', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <BossStage
        label="덱 유형"
        artUrl={bannerUrl || activeArena.iconUrl}
        tone={filterDeckKind === 'all' ? '#f0c14b' : metaDeckKindTheme(filterDeckKind).pill}
        title={activeArena.label}
        desc={`${mineOnly ? '내가 올린 공략' : '등록된 공략'} ${filtered.length}개 · 1인 1공략`}
        extra={arenaKind === 'advanced' && seasonRule?.icon ? (
          <div className="boss-stage-rule">
            <SeasonRuleBadge icon={seasonRule.icon} title={seasonRule.title} desc={seasonRule.desc} />
          </div>
        ) : null}
        tabs={[{ id: 'all', name: '전체' }, ...META_DECK_KINDS.map((k) => ({ id: k.id, name: k.label }))]}
        value={filterDeckKind}
        onChange={setFilterDeckKind}
        actionLabel="공략 추가"
        onAction={canCreate ? openCreate : undefined}
        secondary={(
          <button type="button" className="btn-quiet" aria-pressed={mineOnly} onClick={toggleMineOnly}>
            {mineOnly ? '전체 공략 보기' : '내가 올린 공략'}
          </button>
        )}
      />

      {loadError && <p style={{ color: '#f87171', fontWeight: 700, fontSize: 13 }}>{loadError}</p>}
      {filtered.length === 0 && !loadError && (
        <div className="glass-inset community-empty">
          {mineOnly
            ? `내가 올린 ${activeArena.label} 공략이 없습니다.`
            : `등록된 ${activeArena.label} 공략이 없습니다.`}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {filtered.map((g) => {
          const editable = canEditCommunityGuide(g, { uid: authUser?.uid, isSuperAdmin, section: 'pvp' });
          return (
            <CommunityGuideCard
              key={g.id}
              guide={g}
              canEdit={editable}
              canDelete={editable}
              onEdit={setEditing}
              onDelete={handleDelete}
              onOpenProfile={setProfileUid}
              collapsible
            />
          );
        })}
      </div>

      {editing && (
        <CommunityGuideEditor
          initial={editing}
          authorName={profile.nickname || authUser?.displayName || ''}
          authorId={authUser?.uid || ''}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}
      {profileUid && <PublicProfileModal uid={profileUid} onClose={() => setProfileUid(null)} />}
    </div>
  );
}
