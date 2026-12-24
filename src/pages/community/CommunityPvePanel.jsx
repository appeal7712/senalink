import { useEffect, useState } from 'react';
import BossStage from '../../components/BossStage';
import PublicProfileModal from '../../components/PublicProfileModal';
import { showToast } from '../../components/Toast';
import CommunityGuideCard from './CommunityGuideCard';
import CommunityGuideEditor from './CommunityGuideEditor';
import {
  COMMUNITY_PVE_MODES,
  COMMUNITY_RAIDS,
  COMMUNITY_TRIAL_TOWER_COMING_SOON,
  communityContentLabel,
  communityContentsFor,
} from '../../data/communityCatalog';
import {
  canCreateCommunityGuide,
  canEditCommunityGuide,
  deleteCommunityGuide,
  emptyCommunityGuide,
  saveCommunityGuide,
  subscribeCommunityGuides,
} from '../../lib/communityGuides';
import { useSuperAdmin } from '../../context/SuperAdminContext';
import { useUserProfile } from '../../context/UserProfileContext';

export default function CommunityPvePanel() {
  const { isSuperAdmin } = useSuperAdmin();
  const { authUser, profile } = useUserProfile();
  const [mode, setMode] = useState('raid');
  const [contentKey, setContentKey] = useState(COMMUNITY_RAIDS[0].key);
  const [guides, setGuides] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(null);
  const [profileUid, setProfileUid] = useState(null);

  const contents = communityContentsFor(mode);
  const activeContent = contents.find((c) => c.key === contentKey);
  const canCreate = canCreateCommunityGuide({ isSuperAdmin, section: 'pve' });

  useEffect(() => {
    const list = communityContentsFor(mode);
    if (!list.some((c) => c.key === contentKey)) {
      setContentKey(list[0]?.key || '');
    }
  }, [mode, contentKey]);

  useEffect(() => {
    if (!contentKey || mode === 'trial_tower') {
      setGuides([]);
      return undefined;
    }
    setLoadError('');
    return subscribeCommunityGuides(
      { section: 'pve', category: mode, contentKey },
      setGuides,
      (err) => setLoadError(err?.message || '불러오기 실패'),
    );
  }, [mode, contentKey]);

  const openCreate = () => {
    if (!canCreate) {
      alert('PvE 공략은 슈퍼 관리자만 생성할 수 있습니다.');
      return;
    }
    setEditing(emptyCommunityGuide({
      section: 'pve',
      category: mode,
      contentKey,
      title: `${communityContentLabel(mode, contentKey)} 공략`,
    }));
  };

  const handleSave = async (payload) => {
    await saveCommunityGuide({
      ...payload,
      section: 'pve',
      category: mode,
      contentKey,
      author: profile.nickname || authUser?.displayName || '관리자',
      authorId: authUser?.uid || '',
    });
    setEditing(null);
  };

  const handleDelete = async (guide) => {
    if (!canEditCommunityGuide(guide, { uid: authUser?.uid, isSuperAdmin, section: 'pve' })) return;
    if (!window.confirm(`「${guide.title}」공략을 삭제할까요?`)) return;
    try {
      await deleteCommunityGuide(guide.id);
    } catch (e) {
      showToast(e?.message || '공략 삭제에 실패했습니다.', 'error');
    }
  };

  return (
    <div style={{ width: '100%' }}>
      <div className="glass-inset community-pve-modes">
        {COMMUNITY_PVE_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`nav-tab-btn${mode === m.id ? ' active' : ''}`}
            onClick={() => {
              setMode(m.id);
              const list = communityContentsFor(m.id);
              setContentKey(list[0]?.key || '');
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {activeContent ? (
        <div style={{ marginBottom: 16 }}>
          <BossStage
            label="컨텐츠"
            art={mode === 'surprise_raid' ? `raid-${contentKey}` : mode === 'growth_dungeon' ? `dungeon-${contentKey}` : undefined}
            artUrl={mode === 'raid' ? activeContent.iconUrl : undefined}
            tone={activeContent.accent}
            title={activeContent.name}
            desc={guides.length ? `등록된 공략 ${guides.length}개` : '아직 등록된 공략이 없습니다'}
            tabs={contents.map((c) => ({ id: c.key, name: c.name }))}
            value={contentKey}
            onChange={setContentKey}
            actionLabel="공략 추가"
            onAction={canCreate ? openCreate : undefined}
          />
        </div>
      ) : null}

      {mode === 'trial_tower' && (
        <div className="luxury-panel community-trial-tower-soon" style={{ padding: '28px 22px', marginBottom: 16, textAlign: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', marginBottom: 8 }}>시련의 탑</div>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.62)', lineHeight: 1.55 }}>
            {COMMUNITY_TRIAL_TOWER_COMING_SOON}
          </p>
        </div>
      )}

      {mode !== 'trial_tower' && (
      <>
      {loadError && <p style={{ color: '#f87171', fontWeight: 700, fontSize: 13 }}>{loadError}</p>}

      {guides.length === 0 && !loadError && (
        <div className="glass-inset community-empty">
          등록된 공략이 없습니다.
          {!canCreate && <div style={{ marginTop: 8, fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>PvE는 슈퍼 관리자만 등록할 수 있습니다.</div>}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {guides.map((g) => {
          const editable = canEditCommunityGuide(g, { uid: authUser?.uid, isSuperAdmin, section: 'pve' });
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
      </>
      )}

      {editing && (
        <CommunityGuideEditor
          initial={editing}
          authorName={profile.nickname || authUser?.displayName || '관리자'}
          authorId={authUser?.uid || ''}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}
      {profileUid && <PublicProfileModal uid={profileUid} onClose={() => setProfileUid(null)} />}
    </div>
  );
}
