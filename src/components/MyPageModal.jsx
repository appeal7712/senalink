import { useEffect, useRef, useState } from 'react';
import Icon from './icons/Icon';
import ModalScrim from './ModalScrim';
import { useUserProfile } from '../context/UserProfileContext';
import { useLounge } from '../context/LoungeContext';
import { uploadAvatar } from '../lib/avatarUpload';
import { TOTALWAR_TIERS } from '../data/totalwarTiers';
import { ARENA_LEAGUES, ARENA_TIERS, normalizeArenaLeague, normalizeArenaTier } from '../data/arenaTiers';
import { backdropDismissProps } from '../utils/backdropDismiss';
import { useUnsavedGuard } from '../utils/unsavedGuard';

const ALL_TIERS = [
  ...TOTALWAR_TIERS,
  { id: 'legend_plus', label: '신화', deckCount: 5, color: '#f472b6', iconUrl: '/images/totalwar/myth.png' },
];

/** 등급 · 리그 · 티어 고르기 — 고른 것만 밝게 */
function ChoiceRow({ label, options, value, onChange, note }) {
  return (
    <div className="mypage-row">
      <span className="mypage-row-label">{label}</span>
      {options ? (
        <div className="mypage-choices" role="group" aria-label={label}>
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              className={value === o.id ? 'is-on' : ''}
              aria-pressed={value === o.id}
              onClick={() => onChange(o.id)}
            >
              <img src={o.iconUrl} alt="" />
              {o.label}
            </button>
          ))}
        </div>
      ) : <p className="mypage-row-note">{note}</p>}
    </div>
  );
}

const formatScore = (n) => (n || 0).toLocaleString('ko-KR');
const parseScore = (s) => Number(String(s).replace(/[^0-9]/g, '')) || 0;

/**
 * mandatory=true 는 최초 로그인 직후 닉네임을 받는 모드.
 * 닉네임을 저장할 때까지 닫을 수 없다. 총력전 등급과 파괴신 점수는 선택.
 */
export default function MyPageModal({ onClose, mandatory = false }) {
  const { authUser, profile, saveProfile } = useUserProfile();
  const { me, updateMyNickname } = useLounge();
  const [nickname, setNickname] = useState(profile.nickname || '');
  const [tier, setTier] = useState(profile.totalwarTier || 'normal');
  const [arenaLeague, setArenaLeague] = useState(normalizeArenaLeague(profile.arenaLeague));
  const [arenaTier, setArenaTier] = useState(normalizeArenaTier(profile.arenaTier || 'bronze'));
  const [scoreRaw, setScoreRaw] = useState(formatScore(profile.destructionScore));
  const [combatPowerRaw, setCombatPowerRaw] = useState(formatScore(profile.combatPower));
  const [photoPreview, setPhotoPreview] = useState(profile.photoURL || null);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const blobUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, []);

  const form = {
    nickname: nickname.trim(), tier, arenaLeague, arenaTier,
    score: parseScore(scoreRaw), power: parseScore(combatPowerRaw), photo: file ? photoPreview : '',
  };
  const formKey = JSON.stringify(form);
  const [savedKey] = useState(formKey);
  const dirty = formKey !== savedKey;
  const guardClose = useUnsavedGuard(!mandatory, form);

  const handleFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const url = URL.createObjectURL(f);
    blobUrlRef.current = url;
    setPhotoPreview(url);
  };

  const handleScoreChange = (e) => {
    const num = parseScore(e.target.value);
    setScoreRaw(num ? formatScore(num) : '');
  };

  const handleCombatPowerChange = (e) => {
    const num = parseScore(e.target.value);
    setCombatPowerRaw(num ? formatScore(num) : '');
  };

  const handleSave = async () => {
    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 12) {
      setError('닉네임은 2~12자로 입력해 주세요.');
      return;
    }
    if (/[<>"'&\\]/.test(trimmed)) {
      setError('닉네임에 특수문자(<>"\'&\\)는 사용할 수 없습니다.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      if (me && !me.isSuperAdminObserver && String(me.nickname || '').trim() !== trimmed) {
        await updateMyNickname(trimmed);
      }
      let photoURL = profile.photoURL || null;
      if (file && authUser?.uid) {
        photoURL = await uploadAvatar(authUser.uid, file);
      }
      await saveProfile({
        nickname: trimmed,
        totalwarTier: tier,
        ...(arenaLeague ? { arenaLeague } : {}),
        arenaTier,
        destructionScore: parseScore(scoreRaw),
        combatPower: parseScore(combatPowerRaw),
        photoURL,
      });
      onClose();
    } catch (err) {
      setError(err.message || '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalScrim
      style={mandatory ? { zIndex: 9700 } : undefined}
      {...(mandatory ? {} : backdropDismissProps(guardClose(onClose)))}
    >
      <div
        className={`glass-modal mypage-modal${mandatory ? ' is-first' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="mypage-head">
          <h2>{mandatory ? '닉네임 설정' : '마이페이지'}</h2>
          {mandatory ? null : (
            <button type="button" className="mypage-close-btn" onClick={guardClose(onClose)} aria-label="닫기">
              <Icon name="closeBtn" size={18} />
            </button>
          )}
        </header>

        <div className="mypage-body">
          {mandatory ? (
            <p className="mypage-first-note">
              사이트에서 사용할 닉네임을 정해 주세요. 길드 허브에서도 이 이름으로 보입니다.
              사진과 게임 정보는 나중에 마이페이지에서 넣을 수 있어요.
            </p>
          ) : null}

          <section className="mypage-me" aria-label="프로필">
            <button
              type="button"
              className="mypage-avatar"
              onClick={() => fileRef.current?.click()}
              aria-label="프로필 사진 변경"
            >
              {photoPreview
                ? <img src={photoPreview} alt="" />
                : <Icon name="user" size={34} color="rgba(255,255,255,0.35)" />}
              <span>사진 변경</span>
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png" onChange={handleFile} hidden />
            <div className="mypage-me-fields">
              <label htmlFor="mypage-nickname">닉네임 <small>2~12자</small></label>
              <input
                id="mypage-nickname"
                className="mypage-input"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="닉네임 입력"
                maxLength={12}
              />
              {mandatory ? null : (
                <p title="다른 유저가 내 공개 프로필에서 누른 추천 수">
                  받은 추천 {(Number(profile.recommendCount) || 0).toLocaleString('ko-KR')}
                </p>
              )}
            </div>
          </section>

          {mandatory ? null : (
            <section className="mypage-game" aria-label="게임 정보">
              <div className="mypage-game-head">
                <h3>게임 정보</h3>
                <p>내 공개 프로필에 보여요</p>
              </div>
              <ChoiceRow label="총력전 등급" options={ALL_TIERS} value={tier} onChange={setTier} />
              <ChoiceRow label="결투장 리그" options={ARENA_LEAGUES} value={arenaLeague} onChange={setArenaLeague} />
              <ChoiceRow
                label="결투장 티어"
                options={arenaLeague ? ARENA_TIERS : null}
                value={arenaTier}
                onChange={setArenaTier}
                note="리그를 먼저 고르면 티어를 고를 수 있어요"
              />
              <div className="mypage-row">
                <label className="mypage-row-label" htmlFor="mypage-destruction-score">파괴신 3합 평균</label>
                <input
                  id="mypage-destruction-score"
                  className="mypage-input"
                  value={scoreRaw}
                  onChange={handleScoreChange}
                  placeholder="예: 34,555,000"
                  inputMode="numeric"
                />
              </div>
              <div className="mypage-row">
                <label className="mypage-row-label" htmlFor="mypage-combat-power">전투력 총합</label>
                <input
                  id="mypage-combat-power"
                  className="mypage-input"
                  value={combatPowerRaw}
                  onChange={handleCombatPowerChange}
                  placeholder="예: 416,757"
                  inputMode="numeric"
                />
              </div>
            </section>
          )}
        </div>

        <footer className="mypage-foot">
          <p className={error ? 'is-error' : ''} role={error ? 'alert' : undefined}>
            {error || (dirty && !mandatory ? '저장하지 않은 변경이 있어요' : '')}
          </p>
          <button
            type="button"
            className="btn-ops"
            disabled={saving || (mandatory ? !nickname.trim() : !dirty)}
            onClick={handleSave}
          >
            {saving ? '저장 중…' : (mandatory ? '저장하고 시작하기' : '저장')}
          </button>
        </footer>
      </div>
    </ModalScrim>
  );
}
