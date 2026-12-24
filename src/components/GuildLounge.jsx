import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { doc, setDoc } from 'firebase/firestore';
import { heroes } from '../data/heroes';
import InGameDeckCard from './InGameDeckCard';
import GuildWarAttackPanel from './GuildWarAttackPanel';
import GuildWarDefensePanel from './GuildWarDefensePanel';
import TotalWarPanel from './TotalWarPanel';
import { TOTALWAR_TIERS } from '../data/totalwarTiers';
import { pets } from '../data/pets';
import { SKILL_RESERVE_ICON_SIZE } from '../lib/skillReserveIcon';
import { SkillReservePlateIcon } from './icons/GameIconPlate';
import Icon from './icons/Icon';
import HeroPortraitCard from './HeroPortraitCard';
import { nextEmptySlotAfter } from '../lib/deckSlots';
import SkillTimelineSteps from './SkillTimelineSteps';
import { resetDeckDragState } from '../utils/deckDrag';
import { useLounge } from '../context/LoungeContext';
import { db } from '../lib/firebase';
import { onConfirmedDoc } from '../lib/confirmedDoc';
import { showToast } from './Toast';
import PvpModeToggle, { PvpModeBadge } from './PvpModeToggle';
import ArenaDeckKindToggle, { ArenaDeckKindBadge, arenaKindTheme, normalizeArenaKind } from './ArenaDeckKind';
import { LoungeLanding, InviteReadyModal, LoungeJoinModal } from './lounge/LoungeGate';
import LoungeHome from './lounge/LoungeHome';
import LoungeHubHeader from './lounge/LoungeHubHeader';
import HubRenewPrompt from './lounge/HubRenewPrompt';
import BossStage from './BossStage';
import GwCounterModal from './GwCounterModal';
import GuildWarOrders, { GuildWarGuide } from './lounge/GuildWarOrders';
import { useGuildWarStatus, useGwOrders, useGwResults } from '../lib/guildWarOrders';
import { SIEGE_DAYS, todaySiegeDay } from '../data/siegeDays';
import DeckEditPanel from './DeckEditPanel';
import SkillStepAdder from './SkillStepAdder';
import { useDeckEditView } from '../lib/deckEditView';
import { dropHeroReservations } from '../lib/skillReservations';
import DeckLikeButton, { likedByList, toggleLikedBy } from './DeckLikeButton';
import SkillReservationBoard from './SkillReservationBoard';
import { backdropDismissProps } from '../utils/backdropDismiss';
import { useUnsavedGuard } from '../utils/unsavedGuard';
import { closeOverlayFromUI, collapseOverlayHistory, pushHubTab, pushOverlay } from '../utils/overlayHistory';
import { parseInviteCode } from '../lib/invite';
import ModalScrim from './ModalScrim';
import { deckEditScrollBodyWrapperProps, deckEditScrollGridBodyStyle, deckEditScrollModalClassSuffix, getDeckEditScrollKind, useDeckEditScrollWheelForward } from '../lib/deckEditScrollModal';
import PublicProfileModal, { AuthorMeta } from './PublicProfileModal';
import OverflowTitle from './OverflowTitle';
import DeckTierStars, { DeckTierBlock, normalizeDeckTier } from './DeckTierStars';
import { DeckEditDetailField, DeckEditField, DeckEditFields, DeckEditTitleField } from './DeckEditHeader';
import { useUserProfile } from '../context/UserProfileContext';
import { LOUNGE_STORAGE_KEYS } from '../data/loungeMeta';
import { heroLabel } from '../lib/heroName';

// 정확 일치 우선 탐색 — 짧은 이름(예: '린')이 다른 영웅 이름(예: '카린', '아일린')의
// 부분 문자열로 오탐되는 것을 방지하기 위해 느슨한 부분일치는 최후 수단으로만 사용
function resolveHeroByName(name) {
  if (!name || !String(name).trim()) return null;
  const raw = String(name);
  const clean = raw.replace('(각성)', '').trim();
  if (!clean) return null;
  return (
    heroes.find(x => x.name === raw) ||
    heroes.find(x => x.name.replace('(각성)', '').trim() === clean) ||
    (clean.length >= 2
      ? heroes.find(x => {
          const xn = x.name.replace('(각성)', '').trim();
          return x.name.includes(clean) || (xn.length >= 2 && clean.includes(xn));
        })
      : null) ||
    null
  );
}

function parseRoundNumber(round) {
  const s = String(round || '');
  // 0-1 합침 버튼 — 잠금·정렬은 1턴으로 취급
  if (/0\s*[-~∼]\s*1/.test(s)) return 1;
  const m = s.match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

/** 스킬 시전 순서 턴 라벨 표시 (저장값이 1라여도 1턴으로 보이게 · 0-1턴 포함) */
function formatSkillTurnLabel(round) {
  const s = String(round || '').trim();
  if (!s) return '';
  if (/0\s*[-~∼]\s*1/.test(s)) return '0-1턴';
  const m = s.match(/(\d+)/);
  if (m) return `${Number(m[1])}턴`;
  return s.replace(/라/g, '턴');
}

/** 덱 수정 · 스킬 시전 순서 추가 — 턴 고르기 (4턴 간격 · 6×3) */
const SKILL_TURN_PICKS = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 68];
/** 「전체 턴 세부 설정」 켬 — 0~69턴 전부 (10열 × 7줄) */
const SKILL_TURN_PICKS_FINE = Array.from({ length: 70 }, (_, i) => i);

function snapSkillTurnPick(minRound, fine = false) {
  const n = Math.max(0, Number(minRound) || 0);
  const picks = fine ? SKILL_TURN_PICKS_FINE : SKILL_TURN_PICKS;
  const hit = picks.find((t) => t >= n);
  return `${hit != null ? hit : picks[picks.length - 1]}턴`;
}

function SkillDirBadge({ dir }) {
  const meta = dir === 'basic'
    ? { label: '평타', bg: '#94a3b8' }
    : dir === 'upper'
    ? { label: '위 스킬', bg: '#5eb0ff' }
    : dir === 'down'
      ? { label: '아래 스킬', bg: '#ff7a7a' }
      : dir === 'awaken'
        ? { label: '각성', bg: '#e879f9' }
        : null;
  if (!meta) return null;
  return (
    <span className="kind-pill kind-pill--xs skill-dir-badge" style={{ background: meta.bg }}>
      {meta.label}
    </span>
  );
}

function RoundMark({ round }) {
  return <span className="round-mark">{formatSkillTurnLabel(round)}</span>;
}

const defaultGear5 = () => Array.from({ length: 5 }, () => ({
  setName: '복수자',
  weapon1: '치명타 확률',
  weapon2: '치명타 확률',
  armor1: '모든 공격력(%)',
  armor2: '모든 공격력(%)',
  accessory: '불사의 반지',
  optionCode: '',
  detailNote: '',
}));

const padHeroNames5 = (names = []) => {
  const next = (names || []).map(n => n || '');
  while (next.length < 5) next.push('');
  return next.slice(0, 5);
};

const emptyExpeditionRound = () => ({
  formationId: 'protect',
  petId: pets[0]?.id || 'pet_1',
  heroNames: ['', '', '', '', ''],
  skillSequence: [],
  speedOrderNames: [],
  speedIgnoredNames: [],
  heroGearConfigs: defaultGear5(),
});

const roundFromFields = (src = {}) => ({
  formationId: src.formationId || 'protect',
  petId: src.petId || pets[0]?.id || 'pet_1',
  heroNames: padHeroNames5(src.heroNames),
  skillSequence: [...(src.skillSequence || [])],
  speedOrderNames: [...(src.speedOrderNames || [])],
  speedIgnoredNames: [...(src.speedIgnoredNames || [])],
  heroGearConfigs: Array.from({ length: 5 }, (_, i) => ({
    ...defaultGear5()[0],
    ...(src.heroGearConfigs?.[i] || {}),
  })),
});

const editorRoundSnapshot = (src) => {
  const next = roundFromFields(src);
  return {
    ...next,
    speedOrderNames: next.speedOrderNames.length ? next.speedOrderNames : next.heroNames.filter(Boolean),
  };
};

const normalizeExpeditionRounds = (build = {}) => {
  // 구형: 빌드에만 petId 있던 경우 → 라운드에 폴백 (서로 다른 펫은 라운드별 petId)
  const legacyPet = build.petId || pets[0]?.id || 'pet_1';
  const raw1 = build.rounds?.[1] || build.round1 || (build.heroNames ? build : {});
  const raw2 = build.rounds?.[2] || build.round2 || {};
  return {
    1: roundFromFields({ ...raw1, petId: raw1.petId || legacyPet }),
    2: roundFromFields({ ...raw2, petId: raw2.petId || legacyPet }),
  };
};

const emptyTotalwarDeck = () => ({
  formationId: 'protect',
  petId: pets[0]?.id || 'pet_1',
  heroNames: ['', '', '', '', ''],
  reservedSkills: [],
  mode: '속공',
  heroGearConfigs: defaultGear5(),
});

const totalwarDeckFromFields = (src = {}) => ({
  formationId: src.formationId || 'protect',
  petId: src.petId || pets[0]?.id || 'pet_1',
  heroNames: padHeroNames5(src.heroNames),
  reservedSkills: [...(src.reservedSkills || src.skillSequence || [])],
  mode: src.mode === '내실' ? '내실' : '속공',
  heroGearConfigs: Array.from({ length: 5 }, (_, i) => ({
    ...defaultGear5()[0],
    ...(src.heroGearConfigs?.[i] || {}),
  })),
});

const normalizeTotalwarDecks = (build = {}, count = 2) => {
  const raw = Array.isArray(build.decks) ? build.decks : [];
  const next = raw.map(totalwarDeckFromFields);
  while (next.length < count) next.push(emptyTotalwarDeck());
  return next.slice(0, count);
};

const resolvePetById = (petId) => pets.find(p => p.id === petId) || pets[0];

const CONTENT_META = {
  siege:      { mode: 'pve', slotCount: 5 },
  expedition: { mode: 'pve', slotCount: 5 },
  arena:      { mode: 'pvp', slotCount: 5 },
  totalwar:   { mode: 'pvp', slotCount: 5 },
  gw_attack:  { mode: 'pvp', slotCount: 3 },
  gw_defense: { mode: 'pvp', slotCount: 3 },
};

// 공성전/강림원정대: 수정 버튼은 우측 타이틀 영역 (조회는 덱 카드의 세팅 확인)
const editButtonOnRight = (category) => category === 'siege' || category === 'expedition' || category === 'arena';

const EXPEDITION_BOSS_THEMES = {
  taeho:   { id: 'taeho',   label: '태오',   kind: 'shadow', accent: '#60a5fa', soft: 'rgba(96,165,250,0.22)',  border: 'rgba(147,197,253,0.32)', text: '#93c5fd' },
  yeonhee: { id: 'yeonhee', label: '연희',   kind: 'shadow', accent: '#facc15', soft: 'rgba(250,204,21,0.20)',  border: 'rgba(253,224,71,0.32)', text: '#fde047' },
  kyle:    { id: 'kyle',    label: '카일',   kind: 'shadow', accent: '#f87171', soft: 'rgba(248,113,113,0.22)', border: 'rgba(252,165,165,0.38)', text: '#fca5a5' },
  karma:   { id: 'karma',   label: '카르마', kind: 'shadow', accent: '#2dd4bf', soft: 'rgba(45,212,191,0.20)',  border: 'rgba(94,234,212,0.32)', text: '#5eead4' },
  god:     { id: 'god',     label: '파괴신', kind: 'god',    accent: '#94a3b8', soft: 'rgba(148,163,184,0.18)', border: 'rgba(148,163,184,0.38)', text: '#cbd5e1' },
};

const SIEGE_DAY_HISTORY_LABEL = {
  mon: '월·루디', tue: '화·아일린', wed: '수·레이첼', thu: '목·델론즈',
  fri: '금·제이브', sat: '토·스파이크', sun: '일·크리스',
};

const buildCountHint = (list) => (list?.length ? `등록된 공략 ${list.length}개` : '아직 등록된 공략이 없습니다');

const buildHistoryScopeLabel = (category, { siegeDay, expeditionBoss, totalwarTier } = {}) => {
  if (category === 'siege') {
    return `공성전 · ${SIEGE_DAY_HISTORY_LABEL[siegeDay] || siegeDay || ''}`.trim();
  }
  if (category === 'expedition') {
    const boss = EXPEDITION_BOSS_THEMES[expeditionBoss]?.label || expeditionBoss || '';
    return boss ? `강림 원정대 · ${boss}` : '강림 원정대';
  }
  if (category === 'arena') return '결투장';
  if (category === 'totalwar') {
    const tierLabel = TOTALWAR_TIERS.find((t) => t.id === totalwarTier)?.label;
    return tierLabel ? `총력전 · ${tierLabel}` : '총력전';
  }
  return '공략';
};

const expeditionThemeVars = (theme) => ({
  '--exp-accent': theme.text,
  '--exp-fill': theme.accent,
  '--exp-soft': theme.soft,
  '--exp-border': theme.border,
});

const EMPTY_ASSIGNMENTS = { taeho: [], yeonhee: [], kyle: [], karma: [] };

/** Firestore 문서 한도(1MiB)에 여유를 둔 공략 번들 저장 상한 */
const BUILDS_DOC_SAFE_BYTES = 900_000;

/** 신규 허브는 공략 없이 시작. 데모 시드(INITIAL_*)는 UI 폴백에 쓰지 않는다. */
const emptyBuildBundle = () => ({
  siege: {},
  expedition: {},
  arena: [],
  totalwar: {},
  gwAttacks: [],
  gwDefenses: [],
  expeditionAssignments: { ...EMPTY_ASSIGNMENTS },
});

const applyBuildBundle = (saved, setters) => {
  const data = saved && typeof saved === 'object' ? saved : {};
  const siege = (data.siege && typeof data.siege === 'object') ? data.siege : {};
  const expedition = (data.expedition && typeof data.expedition === 'object') ? data.expedition : {};
  const arena = Array.isArray(data.arena) ? data.arena : [];
  const totalwar = (data.totalwar && typeof data.totalwar === 'object') ? data.totalwar : {};
  const gwAttacks = Array.isArray(data.gwAttacks) ? data.gwAttacks : [];
  const gwDefenses = Array.isArray(data.gwDefenses) ? data.gwDefenses : [];
  setters.setSiegeBuilds(siege);
  setters.setExpeditionBuilds(expedition);
  setters.setArenaBuilds(arena);
  setters.setTotalwarBuilds(totalwar);
  setters.setGwAttacks(gwAttacks);
  setters.setGwDefenses(gwDefenses);
  // 기본은 접힘. 이미 열어 둔 덱이 목록에 있으면 유지(실시간 동기화 시 강제 접힘 방지)
  setters.setSelectedGwAttackId((prev) => (
    prev && gwAttacks.some((g) => g.id === prev) ? prev : null
  ));
  if (setters.setExpeditionAssignments) {
    setters.setExpeditionAssignments(data.expeditionAssignments || EMPTY_ASSIGNMENTS);
  }
};

/** Firestore는 undefined 필드를 거절함 */
const stripUndefined = (value) => {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = stripUndefined(v);
    }
    return out;
  }
  return value;
};

const buildsContentKey = ({ siege, expedition, arena, totalwar, gwAttacks, gwDefenses, expeditionAssignments }) => (
  JSON.stringify({ siege, expedition, arena, totalwar, gwAttacks, gwDefenses, expeditionAssignments })
);

export default function GuildLounge() {
  const {
    activeLounge, me, session, canEditBuilds, isAdmin,
    logBuildHistory, freshInvite, dismissFreshInvite,
    authReady, authUser, hubLoadStalled, retryHubLoad,
    isAllianceGuestView, exitAllianceHostView,
  } = useLounge();
  const { profile, profileReady, profileConfirmed } = useUserProfile();

  /** 공략 수정·삭제: 마스터·관리자(슈퍼 포함) 또는 작성자만 */
  const canDeleteBuild = (build) => {
    if (!me || !canEditBuilds || !build) return false;
    if (isAdmin) return true;
    if (build.authorId && build.authorId === me.id) return true;
    if (!build.authorId && build.author && build.author === me.nickname) return true;
    return false;
  };

  const [activeTab, setActiveTab]           = useState('home');
  const [siegeDay, setSiegeDay]             = useState(() => todaySiegeDay());
  const guildWar = useGuildWarStatus();
  const gwOrders = useGwOrders(activeLounge?.id);
  const isRealMember = canEditBuilds && Boolean(activeLounge?.members?.some((m) => m.id === me?.id));
  const gwResults = useGwResults(activeLounge?.id, me?.id, {
    // 성공 · 실패는 길드전이 열려 있을 때만 누를 수 있음 (합계는 늘 보임)
    canRecord: isRealMember && Boolean(guildWar?.burning),
    canReadNotes: isRealMember,
    round: guildWar?.round,
    enabled: activeTab === 'home' || activeTab === 'gw_attack',
  });
  /** 홈 오더에서 연 파생 덱 — 공격 탭이 처음 뜰 때만 씀 */
  const [gwOpenAltId, setGwOpenAltId] = useState(null);
  /** 홈 오더에서 연 공격 덱의 상대 덱 — 홈에서 바로 창을 띄움 */
  const [gwHomeTarget, setGwHomeTarget] = useState(null);
  const [expeditionBoss, setExpeditionBoss] = useState('taeho');

  const [siegeBuilds, setSiegeBuilds]           = useState({});
  const [expeditionBuilds, setExpeditionBuilds] = useState({});
  const [arenaBuilds, setArenaBuilds]           = useState([]);
  const [totalwarBuilds, setTotalwarBuilds]     = useState({});
  const [gwAttacks, setGwAttacks]               = useState([]);
  const [gwDefenses, setGwDefenses]             = useState([]);
  const [selectedGwAttackId, setSelectedGwAttackId] = useState(null);
  const [expeditionAssignments, setExpeditionAssignments] = useState(EMPTY_ASSIGNMENTS);
  /** 공성·강림 공략 카드 접힘/펼침 (길드전 방어 community-pvp-card 와 동일) */
  const [expandedHubBuildId, setExpandedHubBuildId] = useState(null);
  /** 강림원정대 카드 드래그 순서 (길드전 방어와 동일) */
  const [expeditionDragGhost, setExpeditionDragGhost] = useState(null);
  const expeditionDragGhostRef = useRef(null);
  const [assignModalBoss, setAssignModalBoss] = useState(null);
  const [inspectingCounter, setInspectingCounter]   = useState(null);
  const [profileUid, setProfileUid] = useState(null);
  const [inviteJoinOpen, setInviteJoinOpen] = useState(false);
  const inviteJoinKeyRef = useRef('');
  const pendingInvite = useMemo(() => {
    const fromUrl = parseInviteCode(window.location.search);
    if (fromUrl) {
      try { localStorage.setItem(LOUNGE_STORAGE_KEYS.inviteHint, fromUrl); } catch { /* ignore */ }
      return fromUrl;
    }
    return '';
  }, []);

  // 이미 다른 허브에 있는 채 초대 링크로 들어온 경우만 Join 모달 (미로그인·닉 없음은 LoungeLanding)
  useEffect(() => {
    if (!authUser) inviteJoinKeyRef.current = '';
  }, [authUser]);

  useEffect(() => {
    if (!pendingInvite) return undefined;
    if (!authReady || !authUser || !profileReady) return undefined;
    if (!String(profile?.nickname || '').trim()) return undefined;
    if (!activeLounge) return undefined;
    if (pendingInvite === activeLounge.inviteCode) return undefined;
    const key = `${authUser.uid}:${pendingInvite}`;
    if (inviteJoinKeyRef.current === key) return undefined;
    const t = window.setTimeout(() => {
      inviteJoinKeyRef.current = key;
      setInviteJoinOpen(true);
    }, 180);
    return () => window.clearTimeout(t);
  }, [pendingInvite, authReady, authUser, profileReady, profile?.nickname, activeLounge, activeLounge?.inviteCode]);

  const buildsReady = useRef(false);
  /** 공략을 실제로 읽어 온 허브 id. 그 전에는 탭 내용을 안 그림 — 빈 화면에서 덱을 만들어 저장하면 기존 공략을 덮음 */
  const [buildsLoadedFor, setBuildsLoadedFor] = useState(null);
  /** 원격 스냅샷 반영 직후 1회 저장 스킵 (다른 사람 최신본을 옛 데이터로 덮는 레이스 방지) */
  const skipNextSave = useRef(true);
  const loadedLoungeId = useRef(null);
  const lastAppliedKey = useRef('');
  const lastSavedKey = useRef('');
  /** 용량 초과 안내를 같은 내용으로 반복해서 띄우지 않기 위한 표시 */
  const oversizeWarnedKey = useRef('');

  const guildRoom = useMemo(() => {
    if (!activeLounge || !me) {
      return { name: '', code: '', myNickname: '', masterNickname: '', myMemberId: '' };
    }
    const master = activeLounge.members.find(m => m.role === 'master');
    return {
      name: activeLounge.name,
      code: activeLounge.inviteCode,
      myNickname: me.nickname,
      myMemberId: me.id || '',
      masterNickname: master?.nickname || '',
    };
  }, [activeLounge, me]);

  // Firestore 공략 번들 구독
  useEffect(() => {
    if (!activeLounge?.id) return undefined;
    buildsReady.current = false;
    skipNextSave.current = true;
    lastAppliedKey.current = '';
    lastSavedKey.current = '';
    oversizeWarnedKey.current = '';
    loadedLoungeId.current = activeLounge.id;
    setActiveTab('home');

    const ref = doc(db, 'hubs', activeLounge.id, 'builds', 'main');
    const unsub = onConfirmedDoc(ref, (snap) => {
      // 내가 보낸 쓰기 echo는 무시 (로컬 state가 이미 최신)
      if (snap.metadata.hasPendingWrites) return;

      const data = snap.exists() ? snap.data() : null;
      const key = data
        ? buildsContentKey(data)
        : buildsContentKey(emptyBuildBundle());
      if (key === lastAppliedKey.current || key === lastSavedKey.current) {
        buildsReady.current = true;
        setBuildsLoadedFor(activeLounge.id);
        return;
      }

      skipNextSave.current = true;
      lastAppliedKey.current = key;
      applyBuildBundle(data, {
        setSiegeBuilds, setExpeditionBuilds, setArenaBuilds,
        setTotalwarBuilds, setGwAttacks, setGwDefenses, setSelectedGwAttackId,
        setExpeditionAssignments,
      });
      buildsReady.current = true;
      setBuildsLoadedFor(activeLounge.id);
    }, (err) => {
      // 못 읽었거나 구독이 끊긴 상태 — 저장을 열어 두면 최신 공략을 옛 내용·빈 내용으로 덮음
      console.error('builds snapshot', err);
      buildsReady.current = false;
      skipNextSave.current = true;
      setBuildsLoadedFor(null);
    });

    return () => unsub();
  }, [activeLounge?.id]);

  // 로컬 변경 → Firestore 저장 (원격 반영분·중복·지연 덮어쓰기 방지)
  useEffect(() => {
    if (!canEditBuilds) return;
    if (!activeLounge?.id || !buildsReady.current) return;
    if (loadedLoungeId.current !== activeLounge.id) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }

    const content = {
      siege: siegeBuilds,
      expedition: expeditionBuilds,
      arena: arenaBuilds,
      totalwar: totalwarBuilds,
      gwAttacks,
      gwDefenses,
      expeditionAssignments,
    };
    const key = buildsContentKey(content);
    if (key === lastSavedKey.current || key === lastAppliedKey.current) return;

    const hubId = activeLounge.id;
    const timer = window.setTimeout(async () => {
      const payload = stripUndefined({
        ...content,
        updatedAt: new Date().toISOString(),
      });
      // Firestore 문서 한도는 1MiB. 넘기면 저장이 통째로 실패하니 미리 막고 알린다.
      if (new Blob([JSON.stringify(payload)]).size > BUILDS_DOC_SAFE_BYTES) {
        if (oversizeWarnedKey.current !== key) {
          oversizeWarnedKey.current = key;
          showToast('공략 데이터가 너무 커서 저장하지 못했습니다. 오래된 덱을 정리해 주세요.', 'error');
        }
        return;
      }
      try {
        await setDoc(doc(db, 'hubs', hubId, 'builds', 'main'), payload, { merge: true });
        lastSavedKey.current = key;
      } catch (err) {
        console.error('builds save failed', err);
        lastSavedKey.current = '';
        lastAppliedKey.current = '';
        showToast('공략 저장에 실패했습니다. 네트워크를 확인하고 다시 시도해 주세요.', 'error');
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [canEditBuilds, activeLounge?.id, siegeBuilds, expeditionBuilds, arenaBuilds, totalwarBuilds, gwAttacks, gwDefenses, expeditionAssignments]);

  // ── 덱 수정/생성 모달 state ──
  const [editingBuild, setEditingBuild]               = useState(null);
  useEffect(() => {
    if (!editingBuild) resetDeckDragState();
  }, [editingBuild]);
  const [isNewCreateMode, setIsNewCreateMode]         = useState(false);
  const [editingCategory, setEditingCategory]         = useState('siege');
  const [buildTitle, setBuildTitle]                   = useState('');
  const [editingDeckTier, setEditingDeckTier]         = useState(3);
  const [editingOtherDetail, setEditingOtherDetail]   = useState('');
  const [editingHeroNames, setEditingHeroNames]       = useState(['미호', '나타', '리나', '에반', '비스킷']);
  const [targetSlotIdx, setTargetSlotIdx]             = useState(0);
  const [editingSpeedOrder, setEditingSpeedOrder]     = useState([]);
  const [editingSpeedIgnored, setEditingSpeedIgnored] = useState([]);
  
  // 우측 스킬 타임라인
  const [editingSkillTimeline, setEditingSkillTimeline] = useState([]);
  const [editingPvpMode, setEditingPvpMode]             = useState('속공');
  const [editingArenaKind, setEditingArenaKind]         = useState('attack');
  const [turnNumberInput, setTurnNumberInput]           = useState('0턴');
  const [newSkillHero, setNewSkillHero]               = useState('미호');
  const [fineTurnPick, setFineTurnPick]               = useState(false);
  const [newSkillText, setNewSkillText]               = useState('');
  const [editingExpeditionRound, setEditingExpeditionRound] = useState(1);
  const [editingExpeditionRounds, setEditingExpeditionRounds] = useState(() => ({
    1: emptyExpeditionRound(),
    2: emptyExpeditionRound(),
  }));
  const [editingPetId, setEditingPetId] = useState(pets[0]?.id || 'pet_1');
  const skillTimelineScrollerRef = useRef(null);
  const [showTotalwarTeamPick, setShowTotalwarTeamPick] = useState(false);
  const [editingTotalwarTier, setEditingTotalwarTier] = useState('legend');
  const [editingTotalwarDeckCount, setEditingTotalwarDeckCount] = useState(5);
  const [editingTotalwarDecks, setEditingTotalwarDecks] = useState(() => [emptyTotalwarDeck()]);
  const [editingTotalwarTeam, setEditingTotalwarTeam] = useState(0);
  const [editingTotalwarId, setEditingTotalwarId] = useState(null);

  const lastReservedRound = Math.max(0, ...editingSkillTimeline.map(s => parseRoundNumber(s.round)));

  useEffect(() => {
    if (lastReservedRound > 0 && parseRoundNumber(turnNumberInput) < lastReservedRound) {
      setTurnNumberInput(snapSkillTurnPick(lastReservedRound, fineTurnPick));
    }
  }, [lastReservedRound, turnNumberInput, fineTurnPick]);

  const toggleFineTurnPick = () => {
    if (fineTurnPick) {
      setTurnNumberInput(snapSkillTurnPick(Math.max(lastReservedRound, parseRoundNumber(turnNumberInput))));
    }
    setFineTurnPick(!fineTurnPick);
  };
  
  // 6슬롯 정밀 실전 장비 세팅 state
  const [selectedHeroGearIdx, setSelectedHeroGearIdx] = useState(0);
  const [heroGearConfigs, setHeroGearConfigs] = useState([
    { setName: '복수자', weapon1: '치명타 확률', weapon2: '치명타 확률', armor1: '모든 공격력(%)', armor2: '모든 공격력(%)', accessory: '불사의 반지', detailNote: '' },
    { setName: '복수자', weapon1: '치명타 확률', weapon2: '치명타 확률', armor1: '모든 공격력(%)', armor2: '모든 공격력(%)', accessory: '불사의 반지', detailNote: '' },
    { setName: '성기사', weapon1: '효과 적중', weapon2: '효과 적중', armor1: '받는 피해 감소', armor2: '생명력(%)', accessory: '권능의 반지', detailNote: '' },
    { setName: '수문장', weapon1: '약점 공격 확률', weapon2: '약점 공격 확률', armor1: '막기 확률', armor2: '방어력(%)', accessory: '부활의 반지', detailNote: '' },
    { setName: '선봉장', weapon1: '치명타 피해', weapon2: '치명타 피해', armor1: '모든 공격력(%)', armor2: '모든 공격력(%)', accessory: '부활의 반지', detailNote: '' },
  ]);

  const handleUpdateSelectedHeroGear = (field, value) => {
    setHeroGearConfigs(prev => {
      const next = [...prev];
      if (!next[selectedHeroGearIdx]) {
        next[selectedHeroGearIdx] = { setName: '복수자', weapon1: '치명타 확률', weapon2: '치명타 확률', armor1: '모든 공격력(%)', armor2: '모든 공격력(%)', accessory: '불사의 반지', detailNote: '' };
      }
      next[selectedHeroGearIdx] = { ...next[selectedHeroGearIdx], [field]: value };
      return next;
    });
  };

  const captureCurrentRound = () => ({
    formationId: editingBuild?.formationId || 'protect',
    petId: editingPetId,
    heroNames: padHeroNames5(editingHeroNames),
    skillSequence: [...editingSkillTimeline],
    speedOrderNames: [...editingSpeedOrder],
    speedIgnoredNames: [...editingSpeedIgnored],
    heroGearConfigs: heroGearConfigs.map(g => ({ ...g })),
  });

  const applyRoundToEditor = (round = emptyExpeditionRound()) => {
    const next = roundFromFields(round);
    setEditingBuild(prev => prev ? { ...prev, formationId: next.formationId } : prev);
    setEditingPetId(next.petId);
    setEditingHeroNames(next.heroNames);
    setEditingSkillTimeline(next.skillSequence);
    setEditingSpeedOrder(next.speedOrderNames.length ? next.speedOrderNames : next.heroNames.filter(Boolean));
    setEditingSpeedIgnored(next.speedIgnoredNames);
    setHeroGearConfigs(next.heroGearConfigs);
    setTargetSlotIdx(0);
    setSelectedHeroGearIdx(0);
    setNewSkillHero(next.heroNames.find(Boolean) || '');
    const lastRound = Math.max(0, ...next.skillSequence.map(s => parseRoundNumber(s.round)));
    setTurnNumberInput(`${lastRound}턴`);
  };

  const switchExpeditionRound = (nextRound) => {
    if (nextRound === editingExpeditionRound) return;
    const nextRounds = { ...editingExpeditionRounds, [editingExpeditionRound]: captureCurrentRound() };
    setEditingExpeditionRounds(nextRounds);
    applyRoundToEditor(nextRounds[nextRound] || emptyExpeditionRound());
    setEditingExpeditionRound(nextRound);
  };

  const NEW_BUILD_TITLE = {
    siege: '새 공성전 전술 빌드',
    expedition: '새 강림원정대 전술 빌드',
    arena: '새 결투장 전술 빌드',
    totalwar: '새 총력전 전술 빌드',
  };

  const captureCurrentTotalwarDeck = () => ({
    formationId: editingBuild?.formationId || 'protect',
    petId: editingPetId,
    heroNames: padHeroNames5(editingHeroNames),
    reservedSkills: editingSkillTimeline.filter(Boolean),
    mode: editingPvpMode === '내실' ? '내실' : '속공',
    heroGearConfigs,
  });

  const applyTotalwarDeckToEditor = (deck = emptyTotalwarDeck()) => {
    const next = totalwarDeckFromFields(deck);
    setEditingBuild(prev => prev ? { ...prev, formationId: next.formationId } : { id: editingTotalwarId || ('new_' + Date.now()), formationId: next.formationId });
    setEditingHeroNames(next.heroNames);
    setEditingSkillTimeline(next.reservedSkills);
    setEditingPvpMode(next.mode);
    setHeroGearConfigs(next.heroGearConfigs);
    setEditingPetId(next.petId);
    setTargetSlotIdx(0);
    setSelectedHeroGearIdx(0);
    setNewSkillHero(next.heroNames.find(Boolean) || '');
  };

  const openTotalwarTeamEditor = (teamIdx) => {
    const decks = [...editingTotalwarDecks];
    applyTotalwarDeckToEditor(decks[teamIdx] || emptyTotalwarDeck());
    setEditingTotalwarTeam(teamIdx);
    setShowTotalwarTeamPick(false);
  };

  const switchTotalwarTeam = (teamIdx) => {
    if (teamIdx === editingTotalwarTeam) return;
    const next = [...editingTotalwarDecks];
    next[editingTotalwarTeam] = captureCurrentTotalwarDeck();
    setEditingTotalwarDecks(next);
    applyTotalwarDeckToEditor(next[teamIdx] || emptyTotalwarDeck());
    setEditingTotalwarTeam(teamIdx);
  };

  const editingCategoryRef = useRef(editingCategory);
  editingCategoryRef.current = editingCategory;

  const returnToTotalwarTeamPickInternal = () => {
    const next = [...editingTotalwarDecks];
    next[editingTotalwarTeam] = captureCurrentTotalwarDeck();
    setEditingTotalwarDecks(next);
    setEditingBuild(null);
    setShowTotalwarTeamPick(true);
  };

  const closeTotalwarTeamPick = () => {
    closeOverlayFromUI(() => {
      setShowTotalwarTeamPick(false);
      setEditingBuild(null);
    });
  };
  const [totalwarDeckClipboard, setTotalwarDeckClipboard] = useState(null);
  const totalwarDeckSourceKey = (teamIdx) => `${editingTotalwarId}:${teamIdx}`;
  const copyTotalwarDeck = (teamIdx) => {
    const deck = editingTotalwarDecks[teamIdx];
    if (!deck) return;
    setTotalwarDeckClipboard({
      deck: JSON.parse(JSON.stringify(totalwarDeckFromFields(deck))),
      source: totalwarDeckSourceKey(teamIdx),
    });
    showToast(`${teamIdx + 1}팀 덱을 복사했어요. 붙여넣을 팀의 붙여넣기 버튼을 누르세요.`, 'success');
  };
  const pasteTotalwarDeck = (teamIdx) => {
    if (!totalwarDeckClipboard) return;
    const target = editingTotalwarDecks[teamIdx];
    if ((target?.heroNames || []).some(Boolean) && !window.confirm(`${teamIdx + 1}팀 덱을 복사한 덱으로 바꿀까요?`)) return;
    const pasted = JSON.parse(JSON.stringify(totalwarDeckClipboard.deck));
    setEditingTotalwarDecks(prev => prev.map((d, k) => (k === teamIdx ? pasted : d)));
    showToast(`${teamIdx + 1}팀에 붙여넣었어요. 「공략 저장」을 눌러야 저장돼요.`, 'success');
  };
  const totalwarFlowOpen = showTotalwarTeamPick || (!!editingBuild && editingCategory === 'totalwar');
  const guardTotalwarPickClose = useUnsavedGuard(
    totalwarFlowOpen,
    totalwarFlowOpen ? { buildTitle, decks: editingTotalwarDecks.map(totalwarDeckFromFields) } : null,
  );
  const buildEditorOpen = !!editingBuild && editingCategory !== 'totalwar';
  const guardEditorClose = useUnsavedGuard(
    buildEditorOpen,
    buildEditorOpen
      ? {
          buildTitle,
          tier: editingDeckTier,
          otherDetail: editingOtherDetail,
          mode: editingPvpMode,
          deckKind: editingArenaKind,
          ...(editingCategory === 'expedition'
            ? {
                rounds: [1, 2].map((r) => editorRoundSnapshot(
                  r === editingExpeditionRound ? captureCurrentRound() : editingExpeditionRounds[r],
                )),
              }
            : {
                formationId: editingBuild.formationId || 'protect',
                petId: editingPetId,
                heroNames: padHeroNames5(editingHeroNames),
                skillSequence: editingSkillTimeline.filter(Boolean),
                speedOrderNames: editingSpeedOrder,
                speedIgnoredNames: editingSpeedIgnored,
                heroGearConfigs,
              }),
        }
      : null,
  );

  const returnToTotalwarTeamPick = () => {
    closeOverlayFromUI(returnToTotalwarTeamPickInternal);
  };

  const closeEditorModal = () => {
    closeOverlayFromUI(() => {
      if (editingCategoryRef.current === 'totalwar') {
        returnToTotalwarTeamPickInternal();
        return;
      }
      setEditingBuild(null);
    });
  };

  useEffect(() => {
    const onHubTabPop = (e) => {
      setActiveTab(e.detail?.tab || 'home');
    };
    window.addEventListener('app:hub-tab-pop', onHubTabPop);
    return () => window.removeEventListener('app:hub-tab-pop', onHubTabPop);
  }, []);

  useEffect(() => {
    if (!showTotalwarTeamPick) return;
    pushOverlay(() => {
      setShowTotalwarTeamPick(false);
      setEditingBuild(null);
    });
  }, [showTotalwarTeamPick]);

  const isEditingBuildOpen = !!editingBuild;
  const isInspectingCounterOpen = !!inspectingCounter;

  useEffect(() => {
    if (!isEditingBuildOpen) return;
    pushOverlay(() => {
      if (editingCategoryRef.current === 'totalwar') {
        returnToTotalwarTeamPickInternal();
        return;
      }
      setEditingBuild(null);
    });
    // 진형·제목 등 editingBuild 내용 변경 시마다 push하지 않음 (열림 한 번만)
  }, [isEditingBuildOpen]);

  useEffect(() => {
    if (!assignModalBoss) return;
    pushOverlay(() => setAssignModalBoss(null));
  }, [assignModalBoss]);

  useEffect(() => {
    if (!isInspectingCounterOpen) return;
    pushOverlay(() => setInspectingCounter(null));
  }, [isInspectingCounterOpen]);

  useEffect(() => {
    setExpandedHubBuildId(null);
  }, [activeTab, siegeDay, expeditionBoss]);

  useEffect(() => {
    expeditionDragGhostRef.current = expeditionDragGhost;
  }, [expeditionDragGhost]);

  const navigateHubTab = (tabId) => {
    if (tabId === activeTab) return;
    setGwOpenAltId(null);
    pushHubTab(tabId);
    setActiveTab(tabId);
  };

  const persistTotalwarBuild = (decks) => {
    if (!buildTitle) {
      alert('공략 제목을 입력해 주세요!');
      return false;
    }
    if (!isNewCreateMode) {
      const existing = (totalwarBuilds[editingTotalwarTier] || []).find((b) => b.id === editingTotalwarId);
      if (!canDeleteBuild(existing)) {
        alert('공략 수정은 길드마스터·관리자 또는 작성자만 할 수 있습니다.');
        return false;
      }
    }
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const payload = {
      id: editingTotalwarId || ('tw_' + Date.now()),
      title: buildTitle,
      decks,
      author: guildRoom.myNickname,
      authorId: me?.id || authUser?.uid || '',
      updatedAt: now,
      likedBy: likedByList((totalwarBuilds[editingTotalwarTier] || []).find(b => b.id === (editingTotalwarId || ''))),
    };
    setTotalwarBuilds(prev => {
      const list = prev[editingTotalwarTier] || [];
      const exists = list.some(b => b.id === payload.id);
      return {
        ...prev,
        [editingTotalwarTier]: exists
          ? list.map(b => b.id === payload.id ? { ...payload, likedBy: likedByList(b) } : b)
          : [...list, { ...payload, likedBy: [] }],
      };
    });
    logBuildHistory(
      isNewCreateMode ? 'create_build' : 'update_build',
      buildTitle,
      buildHistoryScopeLabel('totalwar', { totalwarTier: editingTotalwarTier })
    );
    setShowTotalwarTeamPick(false);
    setEditingBuild(null);
    collapseOverlayHistory();
    alert(`'${guildRoom.myNickname}' 닉네임으로 공략이 저장 고정되었습니다!`);
    return true;
  };

  const toggleShareLike = (category, buildId, tierId) => {
    if (!me?.id) {
      alert('로그인된 구글 계정으로만 좋아요를 누를 수 있습니다.');
      return;
    }
    const apply = (list) => list.map((b) => (
      b.id === buildId ? { ...b, likedBy: toggleLikedBy(b.likedBy, me.id) } : b
    ));
    if (category === 'arena') {
      setArenaBuilds(prev => apply(prev));
      return;
    }
    if (category === 'totalwar' && tierId) {
      setTotalwarBuilds(prev => ({ ...prev, [tierId]: apply(prev[tierId] || []) }));
    }
  };

  const handleOpenCreateTotalwar = (tierId, deckCount) => {
    if (!canEditBuilds) {
      alert('허브 멤버만 공략을 생성할 수 있습니다.');
      return;
    }
    setIsNewCreateMode(true);
    setEditingCategory('totalwar');
    setEditingTotalwarTier(tierId);
    setEditingTotalwarDeckCount(deckCount);
    setEditingTotalwarDecks(Array.from({ length: deckCount }, () => emptyTotalwarDeck()));
    setEditingTotalwarTeam(0);
    setEditingTotalwarId('tw_' + Date.now());
    setBuildTitle(NEW_BUILD_TITLE.totalwar);
    setEditingPvpMode('속공');
    setEditingPetId(pets[0]?.id || 'pet_1');
    setShowTotalwarTeamPick(true);
  };

  const handleStartEditTotalwar = (build, tierId, deckCount) => {
    if (!canDeleteBuild(build)) {
      alert('공략 수정은 길드마스터·관리자 또는 작성자만 할 수 있습니다.');
      return;
    }
    setIsNewCreateMode(false);
    setEditingCategory('totalwar');
    setEditingTotalwarTier(tierId);
    setEditingTotalwarDeckCount(deckCount);
    setEditingTotalwarDecks(normalizeTotalwarDecks(build, deckCount));
    setEditingTotalwarTeam(0);
    setEditingTotalwarId(build.id);
    setBuildTitle(build.title);
    setShowTotalwarTeamPick(true);
  };

  const handleOpenCreateModal = (cat) => {
    setIsNewCreateMode(true);
    setEditingCategory(cat);
    setBuildTitle('');
    setTurnNumberInput('0턴');
    setNewSkillText('');
    setEditingDeckTier(3);
    setEditingOtherDetail('');
    setFineTurnPick(false);
    setEditingPvpMode('속공');
    setEditingArenaKind('attack');
    if (cat === 'expedition') {
      const round1 = emptyExpeditionRound();
      const rounds = { 1: round1, 2: emptyExpeditionRound() };
      setEditingExpeditionRounds(rounds);
      setEditingExpeditionRound(1);
      setEditingBuild({ id: 'new_' + Date.now(), formationId: round1.formationId });
      setEditingPetId(pets[0]?.id || 'pet_1');
      applyRoundToEditor(round1);
    } else if (cat === 'arena') {
      setEditingHeroNames(['', '', '', '', '']);
      setEditingSkillTimeline([]);
      setEditingSpeedOrder([]);
      setEditingSpeedIgnored([]);
      setHeroGearConfigs(defaultGear5());
      setEditingBuild({ id: 'new_' + Date.now(), formationId: 'protect' });
      setEditingPetId(pets[0]?.id || 'pet_1');
      setTargetSlotIdx(0);
      setSelectedHeroGearIdx(0);
      setNewSkillHero('');
    } else {
      setEditingHeroNames(['', '', '', '', '']);
      setEditingSkillTimeline([]);
      setEditingSpeedOrder([]);
      setEditingSpeedIgnored([]);
      setHeroGearConfigs(defaultGear5());
      setEditingBuild({ id: 'new_' + Date.now(), formationId: 'protect' });
      setEditingPetId(pets[0]?.id || 'pet_1');
      setTargetSlotIdx(0);
      setSelectedHeroGearIdx(0);
      setNewSkillHero('');
    }
  };

  const handleStartEditBuild = (build, cat) => {
    setIsNewCreateMode(false);
    setEditingBuild(build);
    setEditingCategory(cat);
    setBuildTitle(build.title);
    setEditingDeckTier(normalizeDeckTier(build.tier));
    setEditingOtherDetail(typeof build.otherDetail === 'string' ? build.otherDetail : '');
    setFineTurnPick(false);
    setEditingPvpMode(build.mode === '내실' ? '내실' : '속공');
    setEditingArenaKind(normalizeArenaKind(build.deckKind));
    if (cat === 'expedition') {
      const rounds = normalizeExpeditionRounds(build);
      setEditingExpeditionRounds(rounds);
      setEditingExpeditionRound(1);
      applyRoundToEditor(rounds[1]);
      return;
    }
    setEditingHeroNames([...(build.heroNames || [])]);
    setEditingSkillTimeline([...(build.skillSequence || [])]);
    setEditingSpeedOrder([...(build.speedOrderNames || (build.heroNames || []).filter(Boolean))]);
    setEditingSpeedIgnored([...(build.speedIgnoredNames || [])]);
    if (Array.isArray(build.heroGearConfigs) && build.heroGearConfigs.length) {
      const next = Array.from({ length: 5 }, (_, i) => ({
        ...defaultGear5()[0],
        ...(build.heroGearConfigs[i] || {}),
      }));
      setHeroGearConfigs(next);
    } else {
      setHeroGearConfigs(defaultGear5());
    }
    setTargetSlotIdx(0);
    setNewSkillHero((build.heroNames || [])[0] || '미호');
    setEditingPetId(build.petId || pets[0]?.id || 'pet_1');
    const lastRound = Math.max(0, ...(build.skillSequence || []).map(s => parseRoundNumber(s.round)));
    setTurnNumberInput(`${lastRound}턴`);
  };

  const selectSlot = (idx) => {
    setTargetSlotIdx(idx);
    setSelectedHeroGearIdx(idx);
  };

  const editView = useDeckEditView({
    heroNames: editingHeroNames,
    resetKey: editingBuild ? `${editingCategory}:${editingBuild.id}:${editingExpeditionRound}:${editingTotalwarTeam}` : '',
  });

  /** 넣은 영웅 빼기 — 그 칸 장비 · 스킬 예약(PvP)도 비움. PvE 스킬 시전 순서는 실수로 날리지 않게 그대로 둠 */
  const handleHeroRemove = (idx) => {
    const removed = editingHeroNames[idx];
    if (!removed) return;
    setEditingHeroNames(editingHeroNames.map((n, i) => (i === idx ? '' : n)));
    setHeroGearConfigs(prev => prev.map((g, i) => (i === idx ? { ...defaultGear5()[0] } : g)));
    if ((CONTENT_META[editingCategory] || CONTENT_META.siege).mode === 'pvp') {
      setEditingSkillTimeline(prev => dropHeroReservations(prev, removed));
    }
    selectSlot(idx);
  };

  const handleSelectHeroFromBottom = (hName) => {
    // 다른 슬롯에 이미 있으면된 영웅은 선택 불가
    if (editingHeroNames.some((n, i) => n === hName && i !== targetSlotIdx)) {
      alert('이미 다른 슬롯에 배치된 영웅입니다.');
      return;
    }
    const next = [...editingHeroNames];
    while (next.length < 5) next.push('');
    next[targetSlotIdx] = hName;
    setEditingHeroNames(next);
    const nextEmpty = nextEmptySlotAfter(next, targetSlotIdx);
    if (nextEmpty !== -1) {
      setTargetSlotIdx(nextEmpty);
      setSelectedHeroGearIdx(nextEmpty);
    }
  };

  const swapHeroGearSlots = (a, b) => {
    if (a === b) return;
    setHeroGearConfigs(prev => {
      const next = Array.from({ length: Math.max(5, prev.length) }, (_, i) => prev[i] || { ...defaultGear5()[0] });
      const tmp = next[a];
      next[a] = next[b];
      next[b] = tmp;
      return next;
    });
  };

  const handleHeroDrop = (payload, toIdx) => {
    const next = [...editingHeroNames];
    while (next.length < 5) next.push('');
    if (payload?.source === 'slot' && typeof payload.fromIdx === 'number') {
      const tmp = next[toIdx];
      next[toIdx] = next[payload.fromIdx];
      next[payload.fromIdx] = tmp;
      setEditingHeroNames(next);
      swapHeroGearSlots(toIdx, payload.fromIdx);
      setTargetSlotIdx(toIdx);
      setSelectedHeroGearIdx(toIdx);
      return;
    }
    if (payload?.source === 'picker' && payload.name) {
      const existingIdx = next.findIndex((n, i) => i !== toIdx && n === payload.name);
      if (existingIdx !== -1) {
        const tmp = next[toIdx];
        next[toIdx] = next[existingIdx];
        next[existingIdx] = tmp;
        swapHeroGearSlots(toIdx, existingIdx);
      } else {
        next[toIdx] = payload.name;
      }
      setEditingHeroNames(next);
      setTargetSlotIdx(toIdx);
      setSelectedHeroGearIdx(toIdx);
    }
  };

  const skillStepHero = newSkillHero && editingHeroNames.includes(newSkillHero)
    ? newSkillHero
    : (editingHeroNames.find(Boolean) || '');

  const handleAddSkillStep = (dir) => {
    if (!skillStepHero) return;
    const raw = String(turnNumberInput || '').trim();
    const turnMatch = raw.match(/(\d+)/);
    const picked = turnMatch ? Number(turnMatch[1]) : 0;
    if (lastReservedRound > 0 && picked < lastReservedRound) {
      alert(`${lastReservedRound}턴 이전은 선택할 수 없습니다. ${lastReservedRound}턴부터 추가해 주세요.`);
      setTurnNumberInput(snapSkillTurnPick(lastReservedRound, fineTurnPick));
      return;
    }
    const roundStr = `${picked}턴`;
    const newStep = {
      round: roundStr,
      heroName: skillStepHero,
      dir,
      text: newSkillText || ''
    };
    setEditingSkillTimeline([...editingSkillTimeline, newStep]);
    setNewSkillText('');
    requestAnimationFrame(() => {
      const scroller = skillTimelineScrollerRef.current;
      if (!scroller) return;
      scroller.scrollTop = scroller.scrollHeight;
    });
  };

  const handleRemoveSkillStep = (idx) => {
    setEditingSkillTimeline(editingSkillTimeline.filter((_, i) => i !== idx));
  };

  const handleSaveEditedBuild = () => {
    if (!isNewCreateMode && !canDeleteBuild(editingBuild)) {
      alert('공략 수정은 길드마스터·관리자 또는 작성자만 할 수 있습니다.');
      return;
    }

    // 제목을 비우면 덱 영웅 이름으로 — 「새 공성전 전술 빌드」만 줄줄이 쌓이지 않게
    const titleHeroes = (editingCategory === 'expedition' && editingExpeditionRound === 2
      ? editingExpeditionRounds[1]?.heroNames
      : editingHeroNames) || [];
    const saveTitle = buildTitle.trim()
      || titleHeroes.filter(Boolean).slice(0, 3).map(heroLabel).join(' · ')
      || NEW_BUILD_TITLE[editingCategory]
      || '새 전술 빌드';

    const updated = editingCategory === 'expedition'
      ? (() => {
          const rounds = {
            ...editingExpeditionRounds,
            [editingExpeditionRound]: captureCurrentRound(),
          };
          return {
            id: editingBuild.id,
            title: saveTitle,
            tier: normalizeDeckTier(editingDeckTier),
            otherDetail: editingOtherDetail.trim(),
            // 구형 폴백용(1라운드 펫). 실제 표시·편집은 rounds[n].petId
            petId: rounds[1]?.petId || editingPetId,
            rounds,
            author: guildRoom.myNickname,
            authorId: me?.id || authUser?.uid || '',
            updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          };
        })()
      : editingCategory === 'totalwar'
      ? null
      : {
          id: editingBuild.id,
          title: saveTitle,
          tier: (editingCategory === 'siege') ? normalizeDeckTier(editingDeckTier) : editingBuild.tier,
          otherDetail: editingCategory === 'siege' ? editingOtherDetail.trim() : editingBuild.otherDetail,
          formationId: editingBuild.formationId || 'protect',
          petId: editingPetId,
          heroNames: editingHeroNames,
          skillSequence: editingSkillTimeline.filter(Boolean),
          mode: (CONTENT_META[editingCategory] || CONTENT_META.siege).mode === 'pvp'
            ? (editingPvpMode === '내실' ? '내실' : '속공')
            : undefined,
          deckKind: editingCategory === 'arena' ? normalizeArenaKind(editingArenaKind) : undefined,
          speedOrderNames: editingSpeedOrder.length ? editingSpeedOrder : editingHeroNames.filter(Boolean),
          speedIgnoredNames: editingSpeedIgnored,
          heroGearConfigs: heroGearConfigs,
          author: guildRoom.myNickname,
          authorId: me?.id || authUser?.uid || '',
          updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          likedBy: likedByList(editingBuild),
        };

    if (editingCategory === 'totalwar') {
      const decks = [...editingTotalwarDecks];
      decks[editingTotalwarTeam] = captureCurrentTotalwarDeck();
      persistTotalwarBuild(decks);
      return;
    }

    const saveIntoKeyedState = (state, setState, key) => {
      const list = state[key] || [];
      const exists = list.some(b => b.id === updated.id);
      setState({ ...state, [key]: exists ? list.map(b => b.id === updated.id ? updated : b) : [...list, updated] });
    };
    const saveIntoFlatState = (setState) => {
      setState(prev => {
        const exists = prev.some(b => b.id === updated.id);
        return exists
          ? prev.map(b => b.id === updated.id ? { ...updated, likedBy: likedByList(b) } : b)
          : [...prev, { ...updated, likedBy: likedByList(updated) }];
      });
    };

    if (editingCategory === 'siege') {
      saveIntoKeyedState(siegeBuilds, setSiegeBuilds, siegeDay);
    } else if (editingCategory === 'expedition') {
      saveIntoKeyedState(expeditionBuilds, setExpeditionBuilds, expeditionBoss);
    } else if (editingCategory === 'arena') {
      saveIntoFlatState(setArenaBuilds);
    }

    logBuildHistory(
      isNewCreateMode ? 'create_build' : 'update_build',
      saveTitle,
      buildHistoryScopeLabel(editingCategory, { siegeDay, expeditionBoss })
    );

    setEditingBuild(null);
    collapseOverlayHistory();
    showToast('공략을 저장했어요.', 'success');
  };

  // 공성전/강림원정대(PvE)와 결투장/총력전(PvP) 공략 게시판 카드 — 공통 렌더러
  const renderCollapseHeroes = (heroNames = []) => (
    <div className="community-pvp-card-heroes">
      {heroNames.filter(Boolean).map((name, i) => {
        const h = resolveHeroByName(name);
        return (
          <div key={`${name}-${i}`} className="community-pvp-card-hero">
            <div className="community-pvp-card-hero-face">
              {h ? <HeroPortraitCard hero={h} showStars showRole showName={false} /> : null}
            </div>
            <span className="community-pvp-card-hero-name">{heroLabel(name)}</span>
          </div>
        );
      })}
    </div>
  );

  const renderBuildOtherDetail = (raw) => {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) return null;
    return (
      <div className="gw-defense-other-detail">
        <div className="gw-defense-note-label">
          <Icon name="news" size={12} color="#94a3b8" />
          기타 디테일
        </div>
        <div className="gw-defense-note-text">{text}</div>
      </div>
    );
  };

  const renderBuildPanel = (build, category, idx = 0) => {
    const meta = CONTENT_META[category] || CONTENT_META.siege;
    const isPvp = meta.mode === 'pvp';
    const editOnRight = editButtonOnRight(category);
    const arenaKind = category === 'arena' ? arenaKindTheme(build.deckKind) : null;
    const useCollapse = category === 'siege';
    const isExpanded = expandedHubBuildId === build.id;

    const requestEdit = () => {
      if (!canDeleteBuild(build)) {
        alert('공략 수정은 길드마스터·관리자 또는 작성자만 할 수 있습니다.');
        return;
      }
      handleStartEditBuild(build, category);
    };

    const deleteLabel = category === 'arena'
      ? '이 결투장 공략을 삭제할까요?'
      : category === 'siege'
        ? '이 공성전 공략을 삭제할까요?'
        : '이 공략을 삭제할까요?';

    const requestDelete = () => {
      if (!canDeleteBuild(build)) {
        alert('공략 삭제는 길드마스터·관리자 또는 작성자만 할 수 있습니다.');
        return;
      }
      if (!confirm(deleteLabel)) return;
      if (category === 'arena') {
        setArenaBuilds((prev) => prev.filter((b) => b.id !== build.id));
        logBuildHistory('delete_build', build.title || build.id, '결투장');
      } else if (category === 'siege') {
        setSiegeBuilds((prev) => ({
          ...prev,
          [siegeDay]: (prev[siegeDay] || []).filter((b) => b.id !== build.id),
        }));
        logBuildHistory('delete_build', build.title || build.id, buildHistoryScopeLabel('siege', { siegeDay }));
      }
      if (expandedHubBuildId === build.id) setExpandedHubBuildId(null);
    };

    const actionButtons = (
      <div className="community-pvp-card-actions" onClick={(e) => e.stopPropagation()}>
        {category === 'arena' && (
          <DeckLikeButton
            likedBy={build.likedBy}
            myId={me?.id}
            onToggle={() => toggleShareLike('arena', build.id)}
          />
        )}
        {editOnRight && canDeleteBuild(build) && (
          <button type="button" onClick={requestEdit} className="btn-edit">
            <Icon name="edit" size={14} /> 수정
          </button>
        )}
        {canDeleteBuild(build) && (
          <button type="button" onClick={requestDelete} className="btn-danger-solid">
            <Icon name="close" size={14} /> 삭제
          </button>
        )}
      </div>
    );

    const expandedBody = (
      <>
        <div className="build-panel-deck">
          <InGameDeckCard
            embedded
            teamName=""
            overviewTitle={build.title || ''}
            formationId={build.formationId}
            petObj={resolvePetById(build.petId)}
            heroList={(build.heroNames || []).map((name, idx) => {
              const baseHero = resolveHeroByName(name);
              return baseHero ? { hero: baseHero, gearConfig: (build.heroGearConfigs || [])[idx] } : name;
            })}
            contentMode={meta.mode}
            reservedSkills={build.skillSequence || build.reservedSkills}
            speedOrderNames={build.speedOrderNames}
            speedIgnoredNames={build.speedIgnoredNames}
            onEditClick={editOnRight || !canDeleteBuild(build) ? undefined : requestEdit}
            pvpMode={isPvp ? build.mode : null}
            headerSlot={isPvp && !useCollapse ? (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {arenaKind ? <ArenaDeckKindBadge kind={build.deckKind} /> : null}
                <PvpModeBadge mode={build.mode} size="sm" />
              </div>
            ) : null}
          />
        </div>

        <div className="build-panel-body">
          {!useCollapse && (
            <div className="build-title-strip">
              <div className="build-title-heading" style={{ minWidth: 0, flex: '1 1 180px' }}>
                <h3 className="build-title-name">{build.title}</h3>
                <AuthorMeta
                  author={build.author}
                  authorId={build.authorId}
                  updatedAt={build.updatedAt}
                  onOpenProfile={setProfileUid}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: 'auto' }}>
                {category === 'arena' && (
                  <DeckLikeButton
                    likedBy={build.likedBy}
                    myId={me?.id}
                    onToggle={() => toggleShareLike('arena', build.id)}
                  />
                )}
                {editOnRight && canDeleteBuild(build) && (
                  <button type="button" onClick={requestEdit} className="btn-edit">
                    <Icon name="edit" size={14} /> 수정
                  </button>
                )}
                {canDeleteBuild(build) && (
                  <button type="button" onClick={requestDelete} className="btn-danger-solid">
                    <Icon name="close" size={14} /> 삭제
                  </button>
                )}
              </div>
            </div>
          )}

          {isPvp ? (
            <div className="build-panel-playbook">
              <div className="build-panel-playbook-title">
                <SkillReservePlateIcon reservedSkills={build.skillSequence || build.reservedSkills} size={SKILL_RESERVE_ICON_SIZE} />
                스킬 예약
              </div>
              <SkillReservationBoard
                heroNames={build.heroNames || []}
                resolveHeroByName={resolveHeroByName}
                value={build.skillSequence || build.reservedSkills || []}
                readOnly
              />
            </div>
          ) : (
            <div className="build-panel-timeline">
              <div className="build-panel-timeline-title">
                <Icon name="clock" size={15} />
                스킬 시전 순서 타임라인 (최대 70턴)
              </div>
              <SkillTimelineSteps
                steps={build.skillSequence || []}
                resolveHeroByName={resolveHeroByName}
                formatRound={(round) => <RoundMark round={round} />}
                renderDir={(dir) => <SkillDirBadge dir={dir} />}
                arrowColor="var(--gold-primary)"
                arrowSize={13}
              />
            </div>
          )}
          {!isPvp ? renderBuildOtherDetail(build.otherDetail) : null}
        </div>
      </>
    );

    if (!useCollapse) {
      return (
        <div key={build.id} className="luxury-panel build-panel">
          {expandedBody}
        </div>
      );
    }

    const isDragging = expeditionDragGhost?.fromId === build.id;

    return (
      <div
        key={build.id}
        data-siege-id={build.id}
        className={`luxury-panel community-pvp-card siege-collapse-card${canEditBuilds ? ' is-reorderable' : ''}${isExpanded ? ' is-expanded' : ''}${isDragging ? ' is-dragging-source' : ''}`}
        onDragOver={(e) => {
          if (!canEditBuilds) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          e.currentTarget.classList.add('is-drop-target');
        }}
        onDragLeave={(e) => {
          e.currentTarget.classList.remove('is-drop-target');
        }}
        onDrop={(e) => {
          if (!canEditBuilds) return;
          e.preventDefault();
          e.stopPropagation();
          clearExpeditionDropHighlight('siege');
          const fromId = e.dataTransfer.getData(COLLAPSE_REORDER.siege.mime) || e.dataTransfer.getData('text/plain');
          reorderExpeditionBuilds(fromId, build.id, 'siege');
        }}
      >
        <div
          className={`community-pvp-card-head${isExpanded ? ' is-on' : ''}`}
          onClick={() => {
            if (expeditionDragGhost) return;
            setExpandedHubBuildId(isExpanded ? null : build.id);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (expeditionDragGhost) return;
              setExpandedHubBuildId(isExpanded ? null : build.id);
            }
          }}
        >
          <div className="community-pvp-card-main">
            {canEditBuilds ? (
              <div className="gw-defense-lead siege-collapse-lead">
                {renderExpeditionDragHandle(build, idx, 'siege')}
                <span className="community-pvp-card-rule" aria-hidden>|</span>
              </div>
            ) : null}
            <div className="pve-collapse-title-block">
              <OverflowTitle
                className="community-pvp-card-title"
                text={build.title || '이름 없는 공략'}
                stopClickPropagation
              />
              <DeckTierBlock
                tier={normalizeDeckTier(build.tier)}
                readOnly
                label="추천도"
                layout="inline"
                className="pve-collapse-recommend"
              />
            </div>
            <span className="community-pvp-card-rule" aria-hidden>|</span>
            <div className="community-pvp-card-stage">
              <div className="community-pvp-card-heroes-row">
                {renderCollapseHeroes(build.heroNames)}
              </div>
            </div>
            <span className="community-pvp-card-rule" aria-hidden>|</span>
            <div className="community-pvp-card-author">
              <div className="community-pvp-card-author-hit" onClick={(e) => e.stopPropagation()}>
                <AuthorMeta
                  author={build.author}
                  authorId={build.authorId}
                  updatedAt={build.updatedAt}
                  onOpenProfile={setProfileUid}
                />
              </div>
            </div>
          </div>
          {actionButtons}
        </div>
        {isExpanded ? (
          <div className="community-pvp-card-body build-panel">
            {expandedBody}
          </div>
        ) : null}
      </div>
    );
  };

  const todaySiege = SIEGE_DAYS.find((d) => d.id === todaySiegeDay()) || SIEGE_DAYS[0];

  // 홈 맨 위: 길드전 날(매칭 08:00 ~ 다음 날 02:00)엔 오더만, 그 외엔 공성전만.
  const showGwOrders = Boolean(guildWar?.burning) || guildWar?.frontStatus === '상대 길드 매칭';
  const gwOrdersStage = (
    <>
    <GuildWarOrders
      hubId={activeLounge?.id}
      nickname={me?.nickname}
      orders={gwOrders}
      gwAttacks={gwAttacks}
      results={gwResults}
      canManage={isAdmin}
      war={guildWar}
      members={activeLounge?.members}
      resolveHeroByName={resolveHeroByName}
      onOpenAttack={() => navigateHubTab('gw_attack')}
      onOpenGuide={(guide) => {
        if (guide.counter) {
          setGwHomeTarget(guide.target);
          setInspectingCounter(guide.counter);
          return;
        }
        navigateHubTab('gw_attack');
        setSelectedGwAttackId(guide.targetId);
        setGwOpenAltId(guide.altId || null);
      }}
    />
    {inspectingCounter ? (
      <GwCounterModal counter={inspectingCounter} target={gwHomeTarget} results={gwResults}
        resolveHeroByName={resolveHeroByName} onClose={() => closeOverlayFromUI(() => setInspectingCounter(null))} />
    ) : null}
    </>
  );
  const siegeInfo = SIEGE_DAYS.find((d) => d.id === siegeDay) || SIEGE_DAYS[0];
  const expTheme = EXPEDITION_BOSS_THEMES[expeditionBoss] || EXPEDITION_BOSS_THEMES.taeho;
  /** 강림 편성 창 라운드 색 — 1라운드 = 보스 고유 색, 2라운드 = 빨강 (밍봉 확정) */
  const roundTones = {
    1: { text: expTheme.text, soft: expTheme.soft, idle: expTheme.border },
    2: { text: '#fca5a5', soft: 'rgba(239,68,68,0.22)', idle: 'rgba(248,113,113,0.45)' },
  };
  const roundText = (roundTones[editingExpeditionRound] || roundTones[1]).text;
  const assignedMembers = expeditionAssignments[expeditionBoss] || [];
  const deckEditScrollKind = editingBuild ? getDeckEditScrollKind(editingCategory) : null;
  const deckEditScrollBodyRef = useRef(null);
  useDeckEditScrollWheelForward(deckEditScrollBodyRef, !!editingBuild && !!deckEditScrollKind);

  const renderExpeditionRoundDeck = (round, guideTitle = '') => (
    <div className="expedition-round-deck">
      <InGameDeckCard
        teamName=""
        overviewTitle={guideTitle}
        formationId={round.formationId}
        petObj={resolvePetById(round.petId)}
        heroList={(round.heroNames || []).map((name, idx) => {
          const baseHero = resolveHeroByName(name);
          return baseHero ? { hero: baseHero, gearConfig: (round.heroGearConfigs || [])[idx] } : name;
        })}
        contentMode="pve"
        speedOrderNames={round.speedOrderNames}
        speedIgnoredNames={round.speedIgnoredNames}
      />
    </div>
  );

  const renderExpeditionRoundGuide = (roundNo, round) => {
    const seq = round.skillSequence || [];
    return (
      <div className="expedition-round-guide">
        <div style={{ fontSize: '16px', fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Icon name="clock" size={15} />
          {roundNo}라운드 스킬 시전 순서
        </div>
        <SkillTimelineSteps
          steps={seq}
          resolveHeroByName={resolveHeroByName}
          formatRound={(round) => <RoundMark round={round} />}
          renderDir={(dir) => <SkillDirBadge dir={dir} />}
          arrowColor={expTheme.text}
          arrowSize={16}
        />
      </div>
    );
  };

  const COLLAPSE_REORDER = {
    expedition: { card: '.expedition-collapse-card', attr: 'data-expedition-id', mime: 'application/x-expedition-build-id' },
    siege: { card: '.siege-collapse-card', attr: 'data-siege-id', mime: 'application/x-siege-build-id' },
  };

  const clearExpeditionDropHighlight = (kind = 'expedition') => {
    document.querySelectorAll(`${COLLAPSE_REORDER[kind].card}.is-drop-target`).forEach((el) => {
      el.classList.remove('is-drop-target');
    });
  };

  const clearCollapseDraggingSource = (kind) => {
    document.querySelectorAll(`${COLLAPSE_REORDER[kind].card}.is-dragging-source`).forEach((el) => {
      el.classList.remove('is-dragging-source');
    });
  };

  const moveBuildInList = (list, fromId, toId) => {
    const next = [...(list || [])];
    const fromIdx = next.findIndex((b) => b.id === fromId);
    const toIdx = next.findIndex((b) => b.id === toId);
    if (fromIdx < 0 || toIdx < 0) return null;
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    return next;
  };

  const reorderExpeditionBuilds = (fromId, toId, kind = 'expedition') => {
    if (!canEditBuilds || !fromId || !toId || fromId === toId) return;
    if (kind === 'siege') {
      setSiegeBuilds((prev) => {
        const list = moveBuildInList(prev[siegeDay], fromId, toId);
        return list ? { ...prev, [siegeDay]: list } : prev;
      });
      logBuildHistory('update_build', '공성 공략 순서', buildHistoryScopeLabel('siege', { siegeDay }));
      return;
    }
    setExpeditionBuilds((prev) => {
      const list = moveBuildInList(prev[expeditionBoss], fromId, toId);
      return list ? { ...prev, [expeditionBoss]: list } : prev;
    });
    logBuildHistory('update_build', '강림 공략 순서', buildHistoryScopeLabel('expedition', { expeditionBoss }));
  };

  const finishExpeditionPointerDrag = (clientX, clientY, ghost) => {
    const kind = ghost?.kind || 'expedition';
    const cfg = COLLAPSE_REORDER[kind];
    clearExpeditionDropHighlight(kind);
    clearCollapseDraggingSource(kind);
    if (!ghost) {
      setExpeditionDragGhost(null);
      return;
    }
    const under = document.elementFromPoint(clientX, clientY);
    const card = under?.closest?.(cfg.card);
    const toId = card?.getAttribute(cfg.attr);
    if (toId) reorderExpeditionBuilds(ghost.fromId, toId, kind);
    setExpeditionDragGhost(null);
  };

  const expeditionDragLabel = (build, kind = 'expedition') => {
    const title = String(build?.title || '').trim();
    if (title) return title;
    const heroNames = kind === 'siege'
      ? (build?.heroNames || [])
      : (normalizeExpeditionRounds(build)[1]?.heroNames || []);
    const names = heroNames
      .filter(Boolean)
      .map(heroLabel)
      .slice(0, 3);
    if (names.length) return names.join(' · ');
    return kind === 'siege' ? '공성 공략' : '강림 공략';
  };

  const renderExpeditionDragHandle = (build, idx, kind = 'expedition') => (
    <button
      type="button"
      className="gw-defense-drag-handle"
      draggable
      title="끌어 옮겨 배치 순서 변경"
      aria-label={`${idx + 1}번째 · 드래그로 순서 변경`}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        e.stopPropagation();
        e.preventDefault();
        const card = e.currentTarget.closest(COLLAPSE_REORDER[kind].card);
        if (!card) return;
        const rect = card.getBoundingClientRect();
        e.currentTarget.setPointerCapture(e.pointerId);
        setExpeditionDragGhost({
          kind,
          fromId: build.id,
          title: expeditionDragLabel(build, kind),
          x: rect.left,
          y: rect.top,
          w: rect.width,
          h: Math.min(rect.height, 72),
          ox: e.clientX - rect.left,
          oy: e.clientY - rect.top,
        });
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') return;
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        setExpeditionDragGhost((g) => {
          if (!g) return null;
          return { ...g, x: e.clientX - g.ox, y: e.clientY - g.oy };
        });
        clearExpeditionDropHighlight(kind);
        const under = document.elementFromPoint(e.clientX, e.clientY);
        under?.closest?.(`${COLLAPSE_REORDER[kind].card}:not(.is-dragging-source)`)?.classList.add('is-drop-target');
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'mouse') return;
        finishExpeditionPointerDrag(e.clientX, e.clientY, expeditionDragGhostRef.current);
      }}
      onPointerCancel={() => {
        clearExpeditionDropHighlight(kind);
        clearCollapseDraggingSource(kind);
        setExpeditionDragGhost(null);
      }}
      onDragStart={(e) => {
        e.stopPropagation();
        e.dataTransfer.setData(COLLAPSE_REORDER[kind].mime, build.id);
        e.dataTransfer.setData('text/plain', build.id);
        e.dataTransfer.effectAllowed = 'move';
        const card = e.currentTarget.closest(COLLAPSE_REORDER[kind].card);
        if (card) {
          try {
            e.dataTransfer.setDragImage(card, Math.min(56, card.offsetWidth / 4), Math.min(36, card.offsetHeight / 2));
          } catch { /* ignore */ }
          card.classList.add('is-dragging-source');
        }
      }}
      onDragEnd={() => {
        clearExpeditionDropHighlight(kind);
        clearCollapseDraggingSource(kind);
      }}
    >
      <span className="gw-defense-drag-grip" aria-hidden="true" />
    </button>
  );

  const renderExpeditionBuildPanel = (build, idx = 0) => {
    const rounds = normalizeExpeditionRounds(build);
    const isExpanded = expandedHubBuildId === build.id;
    const isDragging = expeditionDragGhost?.fromId === build.id;
    const r1Heroes = rounds[1]?.heroNames || build.heroNames || [];
    const r2Heroes = rounds[2]?.heroNames || [];
    const requestEdit = () => {
      if (!canDeleteBuild(build)) {
        alert('공략 수정은 길드마스터·관리자 또는 작성자만 할 수 있습니다.');
        return;
      }
      handleStartEditBuild(build, 'expedition');
    };
    const requestDelete = () => {
      if (!canDeleteBuild(build)) {
        alert('공략 삭제는 길드마스터·관리자 또는 작성자만 할 수 있습니다.');
        return;
      }
      if (!confirm('이 강림원정대 공략을 삭제할까요?')) return;
      setExpeditionBuilds((prev) => ({
        ...prev,
        [expeditionBoss]: (prev[expeditionBoss] || []).filter((b) => b.id !== build.id),
      }));
      logBuildHistory('delete_build', build.title || build.id, buildHistoryScopeLabel('expedition', { expeditionBoss }));
      if (expandedHubBuildId === build.id) setExpandedHubBuildId(null);
    };

    const actionButtons = (
      <div className="community-pvp-card-actions" onClick={(e) => e.stopPropagation()}>
        {canDeleteBuild(build) && (
          <button type="button" onClick={requestEdit} className="btn-edit">
            <Icon name="edit" size={14} /> 수정
          </button>
        )}
        {canDeleteBuild(build) && (
          <button type="button" onClick={requestDelete} className="btn-danger-solid">
            <Icon name="close" size={14} /> 삭제
          </button>
        )}
      </div>
    );

    return (
      <div
        key={build.id}
        data-expedition-id={build.id}
        className={`luxury-panel community-pvp-card expedition-collapse-card${isExpanded ? ' is-expanded' : ''}${isDragging ? ' is-dragging-source' : ''}`}
        onDragOver={(e) => {
          if (!canEditBuilds) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          e.currentTarget.classList.add('is-drop-target');
        }}
        onDragLeave={(e) => {
          e.currentTarget.classList.remove('is-drop-target');
        }}
        onDrop={(e) => {
          if (!canEditBuilds) return;
          e.preventDefault();
          e.stopPropagation();
          clearExpeditionDropHighlight();
          const fromId = e.dataTransfer.getData('application/x-expedition-build-id') || e.dataTransfer.getData('text/plain');
          reorderExpeditionBuilds(fromId, build.id);
        }}
      >
        <div
          className={`community-pvp-card-head${isExpanded ? ' is-on' : ''}`}
          onClick={() => {
            if (expeditionDragGhost) return;
            setExpandedHubBuildId(isExpanded ? null : build.id);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (expeditionDragGhost) return;
              setExpandedHubBuildId(isExpanded ? null : build.id);
            }
          }}
        >
          <div className="community-pvp-card-main">
            {canEditBuilds ? (
              <div className="gw-defense-lead expedition-collapse-lead">
                {renderExpeditionDragHandle(build, idx)}
                <span className="community-pvp-card-rule" aria-hidden>|</span>
              </div>
            ) : null}
            <div className="pve-collapse-title-block">
              <OverflowTitle
                className="community-pvp-card-title"
                text={build.title || '이름 없는 공략'}
                stopClickPropagation
              />
              <DeckTierBlock
                tier={normalizeDeckTier(build.tier)}
                readOnly
                label="추천도"
                layout="inline"
                className="pve-collapse-recommend"
              />
            </div>
            <span className="community-pvp-card-rule" aria-hidden>|</span>
            <div className="community-pvp-card-stage expedition-collapse-stage">
              <div className="expedition-collapse-rounds">
                <div className="expedition-collapse-round-row">
                  <span className="expedition-collapse-round-label">1라운드</span>
                  {renderCollapseHeroes(r1Heroes)}
                </div>
                <div className="expedition-collapse-round-row">
                  <span className="expedition-collapse-round-label">2라운드</span>
                  {renderCollapseHeroes(r2Heroes)}
                </div>
              </div>
            </div>
            <span className="community-pvp-card-rule" aria-hidden>|</span>
            <div className="community-pvp-card-author">
              <div className="community-pvp-card-author-hit" onClick={(e) => e.stopPropagation()}>
                <AuthorMeta
                  author={build.author}
                  authorId={build.authorId}
                  updatedAt={build.updatedAt}
                  onOpenProfile={setProfileUid}
                />
              </div>
            </div>
          </div>
          {actionButtons}
        </div>

        {isExpanded ? (
          <div className="community-pvp-card-body expedition-collapse-body">
            <div className="expedition-round-block">
              <div className="expedition-round-title">
                <Icon name="expedition" size={16} />
                1라운드
              </div>
              <div className="expedition-round-row">
                {renderExpeditionRoundDeck(rounds[1], build.title || '')}
                {renderExpeditionRoundGuide(1, rounds[1])}
              </div>
            </div>
            <div className="expedition-round-divider" />
            <div className="expedition-round-block">
              <div className="expedition-round-title">
                <Icon name="expedition" size={16} />
                2라운드
              </div>
              <div className="expedition-round-row">
                {renderExpeditionRoundDeck(rounds[2], build.title || '')}
                {renderExpeditionRoundGuide(2, rounds[2])}
              </div>
            </div>
            {renderBuildOtherDetail(build.otherDetail)}
          </div>
        ) : null}
      </div>
    );
  };

  if (!session || !activeLounge || !me) {
    // 로그인이 풀린 채 로컬 세션만 남아 있으면 허브를 영원히 못 불러온다.
    // 인증이 끝났는데 계정이 없으면 로딩 대신 로그인 화면을 보여준다.
    if (session && (!authReady || authUser)) {
      if (hubLoadStalled) {
        return (
          <div className="container fade-in" style={{ padding: '48px 24px', color: '#fff', fontWeight: 700, textAlign: 'center' }}>
            <p style={{ margin: '0 0 8px', fontSize: 16 }}>허브 연결이 지연되고 있습니다</p>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text-muted)', fontWeight: 600, lineHeight: 1.5 }}>
              네트워크가 불안정하거나 일시적인 오류일 수 있습니다.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn-ops" onClick={retryHubLoad}>
                다시 시도
              </button>
              <button type="button" className="btn-steel" onClick={() => window.location.reload()}>
                새로고침
              </button>
            </div>
          </div>
        );
      }
      return (
        <div className="container fade-in" style={{ padding: '48px 24px', color: '#fff', fontWeight: 700, textAlign: 'center' }}>
          허브를 불러오는 중…
        </div>
      );
    }
    // 소속 허브를 아직 못 읽었을 뿐인데 「허브 생성」을 보여 주면 이미 가입한 길드원이 놀람
    if (!session && authUser && !profileConfirmed) {
      return (
        <div className="container fade-in" style={{ padding: '48px 24px', color: '#fff', fontWeight: 700, textAlign: 'center' }}>
          허브를 불러오는 중…
        </div>
      );
    }
    return <LoungeLanding />;
  }

  const buildsLoaded = buildsLoadedFor === activeLounge.id;

  return (
    <div className="container fade-in lounge-page">
      {freshInvite && (
        <InviteReadyModal hub={freshInvite} onClose={dismissFreshInvite} />
      )}
      {inviteJoinOpen && pendingInvite && pendingInvite !== activeLounge.inviteCode && (
        <LoungeJoinModal
          initialCode={pendingInvite}
          onClose={() => setInviteJoinOpen(false)}
        />
      )}
      
      <LoungeHubHeader compact={activeTab !== 'home'} />
      <HubRenewPrompt />

      {isAllianceGuestView ? (
        <div
          className="luxury-panel"
          style={{
            marginBottom: 16,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            border: '1px solid rgba(125,211,252,0.35)',
            background: 'rgba(14, 116, 144, 0.18)',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: '#e0f2fe', lineHeight: 1.4 }}>
            연합 게스트 · 읽기 전용
            <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'rgba(224,242,254,0.8)', marginTop: 2 }}>
              「{activeLounge.name}」공략을 열람 중입니다. 수정·글쓰기·강퇴는 할 수 없습니다.
            </span>
          </div>
          <button
            type="button"
            className="btn-ops"
            onClick={() => exitAllianceHostView()}
            style={{ flexShrink: 0, padding: '7px 12px', fontSize: 12 }}
          >
            내 허브로 돌아가기
          </button>
        </div>
      ) : null}

      {/* ── 2. 서브 탭: 홈(허브) 분리 + 컨텐츠 모드 ── */}
      <div className="luxury-panel tab-bar-wrap hub-tab-wrap">
        <div className="tab-bar hub-tab-bar" style={{ flex: 1 }}>
          <button
            className={`nav-tab-btn ${activeTab === 'home' ? 'active' : ''}`}
            onClick={() => navigateHubTab('home')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Icon name="main" size={16} />
            <span>홈</span>
          </button>
          <span className="tab-bar-split" aria-hidden="true" />
          {[
            { id: 'siege',      label: '공성전', short: '공성전', icon: 'siege' },
            { id: 'expedition', label: '강림 원정대', short: '원정대', icon: 'expedition' },
            { id: 'gw_attack',  label: '길드전 공격', short: '공격', icon: 'deckEnemy' },
            { id: 'gw_defense', label: '길드전 방어', short: '방어', icon: 'deckAlly' },
            { id: 'arena',      label: '결투장', short: '결투장', icon: 'arena' },
            { id: 'totalwar',   label: '총력전', short: '총력전', icon: 'totalwar' },
          ].map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button key={tab.id}
                className={`nav-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => navigateHubTab(tab.id)}
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Icon name={tab.icon} size={16} />
                <span className="tab-label-full">{tab.label}</span>
                <span className="tab-label-short">{tab.short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'home' && (
        <>
          <div className="hub-home-stage">
            {showGwOrders ? gwOrdersStage : (
              <BossStage
                art={`siege-${todaySiege.id}`}
                tone={todaySiege.color}
                title={todaySiege.boss}
                desc={`오늘의 공성전 · ${todaySiege.day}요일 ${todaySiege.type} · ${buildCountHint(siegeBuilds[todaySiege.id])}`}
                actionLabel="오늘 공략 보기"
                actionIcon="siege"
                onAction={() => { setSiegeDay(todaySiege.id); navigateHubTab('siege'); }}
              />
            )}
          </div>
          <LoungeHome />
        </>
      )}

      {activeTab !== 'home' && !buildsLoaded && (
        <div className="luxury-panel" role="status" style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: 600 }}>
          공략을 불러오는 중…
        </div>
      )}

      {/* ── 3. [공성전] ── */}
      {buildsLoaded && activeTab === 'siege' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          <BossStage
            label="요일"
            art={`siege-${siegeDay}`}
            tone={siegeInfo.color}
            title={siegeInfo.boss}
            desc={`${siegeInfo.day}요일 ${siegeInfo.type} · ${buildCountHint(siegeBuilds[siegeDay])}`}
            tabs={SIEGE_DAYS.map((d) => ({ id: d.id, name: d.day, sub: d.boss }))}
            value={siegeDay}
            onChange={setSiegeDay}
            actionLabel="공략 추가"
            onAction={() => {
              if (!canEditBuilds) { alert('허브 멤버만 공략을 생성할 수 있습니다.'); return; }
              handleOpenCreateModal('siege');
            }}
          />

          {(siegeBuilds[siegeDay] || []).length === 0 ? (
            <div className="list-empty">이 요일에 등록된 공략이 없습니다. 위 「공략 추가」로 첫 공략을 올려 보세요.</div>
          ) : siegeBuilds[siegeDay].map((build, idx) => renderBuildPanel(build, 'siege', idx))}

        </div>
      )}

      {/* ── 4. [강림 원정대] ── */}
      {buildsLoaded && activeTab === 'expedition' && (
        <div className="expedition-themed" style={{ display: 'flex', flexDirection: 'column', gap: '16px', ...expeditionThemeVars(expTheme) }}>
          
          <BossStage
            label="보스"
            art={`exp-${expTheme.id}`}
            tone={expTheme.text}
            title={expTheme.label}
            desc={`${expTheme.kind === 'shadow' ? '파괴의 그림자 · ' : ''}${buildCountHint(expeditionBuilds[expeditionBoss])}`}
            tabs={Object.values(EXPEDITION_BOSS_THEMES).map((b) => {
              const count = (expeditionBuilds[b.id] || []).length;
              return { id: b.id, name: b.label, sub: count ? `공략 ${count}` : '없음' };
            })}
            value={expeditionBoss}
            onChange={setExpeditionBoss}
            actionLabel="공략 추가"
            onAction={() => {
              if (!canEditBuilds) { alert('허브 멤버만 공략을 생성할 수 있습니다.'); return; }
              handleOpenCreateModal('expedition');
            }}
            extra={expTheme.kind === 'shadow' ? (
              <div className="boss-stage-members">
                <span>{assignedMembers.length ? `배치 ${assignedMembers.length}명 · ${assignedMembers.map((m) => m.nickname).join(', ')}` : '배치된 길드원 없음'}</span>
                <button type="button" onClick={() => setAssignModalBoss(expeditionBoss)} className="btn-quiet">
                  <Icon name="users" size={13} /> 길드원 배치
                </button>
              </div>
            ) : null}
          />

          {(expeditionBuilds[expeditionBoss] || []).length === 0 ? (
            <div className="list-empty">등록된 {expTheme.label} 공략이 없습니다. 위 「공략 추가」로 첫 공략을 올려 보세요.</div>
          ) : expeditionBuilds[expeditionBoss].map((build, idx) => renderExpeditionBuildPanel(build, idx))}

        </div>
      )}

      {/* ── 4-1. [결투장] (PvP, 스킬 예약 최대 3개) ── */}
      {buildsLoaded && activeTab === 'arena' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <BossStage
            artUrl="/images/community/arena/arena.png"
            tone="#f0c14b"
            title="결투장"
            desc={arenaBuilds.length ? `등록된 공략 ${arenaBuilds.length}개` : '아직 등록된 공략이 없습니다'}
            actionLabel="공략 추가"
            onAction={() => {
              if (!canEditBuilds) { alert('허브 멤버만 공략을 생성할 수 있습니다.'); return; }
              handleOpenCreateModal('arena');
            }}
          />
          {arenaBuilds.length === 0 && (
            <div className="list-empty">등록된 결투장 공략이 없습니다. 위 「공략 추가」로 첫 공략을 등록해 보세요.</div>
          )}
          {arenaBuilds.map(build => renderBuildPanel(build, 'arena'))}
        </div>
      )}

      {/* ── 4-2. [총력전] (PvP, 등급별 참전 덱 개수 상이) ── */}
      {buildsLoaded && activeTab === 'totalwar' && (
        <TotalWarPanel
          totalwarBuilds={totalwarBuilds}
          resolveHeroByName={resolveHeroByName}
          likeUserId={me?.id}
          canDeleteBuild={canDeleteBuild}
          onToggleLike={(id, tierId) => toggleShareLike('totalwar', id, tierId)}
          onCreate={handleOpenCreateTotalwar}
          onEdit={handleStartEditTotalwar}
          onDelete={(id, title, tierId) => {
            setTotalwarBuilds(prev => ({ ...prev, [tierId]: (prev[tierId] || []).filter(b => b.id !== id) }));
            logBuildHistory('delete_build', title || id, buildHistoryScopeLabel('totalwar', { totalwarTier: tierId }));
          }}
          onOpenProfile={setProfileUid}
        />
      )}

      {/* ── 5. [길드전 공격 3v3] — 상대 덱 탐색형 UI ── */}
      {buildsLoaded && activeTab === 'gw_attack' && (
        <GuildWarAttackPanel
          gwAttacks={gwAttacks}
          setGwAttacks={setGwAttacks}
          selectedGwAttackId={selectedGwAttackId}
          setSelectedGwAttackId={setSelectedGwAttackId}
          inspectingCounter={inspectingCounter}
          setInspectingCounter={setInspectingCounter}
          guildRoom={guildRoom}
          onBuildHistory={logBuildHistory}
          resolveHeroByName={resolveHeroByName}
          heroes={heroes}
          canDeleteBuild={canDeleteBuild}
          guide={<GuildWarGuide orders={gwOrders} />}
          results={gwResults}
          members={activeLounge?.members}
          initialAltId={gwOpenAltId}
        />
      )}

      {/* ── 6. [길드전 방어 3v3] — 구조화된 세팅 카드 UI ── */}
      {buildsLoaded && activeTab === 'gw_defense' && (
        <GuildWarDefensePanel
          gwDefenses={gwDefenses}
          setGwDefenses={setGwDefenses}
          guildRoom={guildRoom}
          onBuildHistory={logBuildHistory}
          resolveHeroByName={resolveHeroByName}
          heroes={heroes}
          canDeleteBuild={canDeleteBuild}
        />
      )}

      {/* ── 총력전 팀 선택 (세팅 창 전 단계) ── */}
      {showTotalwarTeamPick && (
        <ModalScrim ownBack style={{ zIndex: 3490, padding: '16px' }}
          {...backdropDismissProps(guardTotalwarPickClose(closeTotalwarTeamPick))}>
          <div onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} className="glass-modal totalwar-team-pick-modal" style={{
            width: 'min(920px, 96vw)', padding: '24px', borderRadius: '18px',
            display: 'flex', flexDirection: 'column', gap: '18px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Icon name="totalwar" size={18} color="var(--gold-primary)" />
                총력전 팀 선택 · {(TOTALWAR_TIERS.find(t => t.id === editingTotalwarTier) || {}).label || ''} 등급
              </h3>
              <button type="button" onClick={guardTotalwarPickClose(closeTotalwarTeamPick)}
                style={{ background: 'none', border: 'none', color: '#fff', width: '30px', height: '30px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="closeBtn" size={26} />
              </button>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: '#fff', marginBottom: '5px', fontWeight: 700 }}>제목</div>
              <input value={buildTitle} onChange={e => setBuildTitle(e.target.value)} placeholder="예: 전설 등급 5팀 편성"
                style={{ width: '100%', padding: '9px 12px', background: '#07090e', border: '1px solid var(--border-gold)', color: '#fff', borderRadius: '7px', fontSize: '14px', boxSizing: 'border-box' }} />
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fff' }}>세팅할 팀을 고르세요. 장비 · 펫 · 스킬 예약은 결투장과 같은 창에서 설정합니다.</div>
            <div className="totalwar-team-pick-grid" style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(editingTotalwarDeckCount, 5)}, minmax(0, 1fr))`, gap: '10px' }}>
              {editingTotalwarDecks.map((deck, i) => {
                const filled = (deck.heroNames || []).filter(Boolean);
                const leadHero = filled[0] ? resolveHeroByName(filled[0]) : null;
                const isCopySource = !!totalwarDeckClipboard
                  && totalwarDeckClipboard.source === totalwarDeckSourceKey(i)
                  && JSON.stringify(totalwarDeckClipboard.deck) === JSON.stringify(totalwarDeckFromFields(deck));
                return (
                  <div
                    key={i}
                    style={{
                      position: 'relative',
                      padding: '14px 10px', borderRadius: '14px',
                      background: 'rgba(255,255,255,0.04)',
                      border: editingTotalwarTeam === i && editingBuild ? '1.5px solid var(--gold-primary)' : '1px solid var(--border-subtle)',
                      color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px'
                    }}
                  >
                    {totalwarDeckClipboard && !isCopySource && (
                      <button
                        type="button"
                        className="totalwar-team-pick-tool is-paste"
                        onClick={() => pasteTotalwarDeck(i)}
                        title={`복사한 덱을 ${i + 1}팀에 붙여넣기`}
                        aria-label={`복사한 덱을 ${i + 1}팀에 붙여넣기`}
                      >
                        <Icon name="paste" size={14} />
                      </button>
                    )}
                    {filled.length > 0 && (
                      <button
                        type="button"
                        className={`totalwar-team-pick-tool is-copy${isCopySource ? ' is-copied' : ''}`}
                        onClick={() => copyTotalwarDeck(i)}
                        title={isCopySource ? `${i + 1}팀 덱 복사됨` : `${i + 1}팀 덱 복사`}
                        aria-label={isCopySource ? `${i + 1}팀 덱 복사됨` : `${i + 1}팀 덱 복사`}
                      >
                        <Icon name={isCopySource ? 'check' : 'duplicate'} size={14} />
                      </button>
                    )}
                    <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--gold-light)' }}>{i + 1}팀</div>
                    <div className="totalwar-team-lead-face" style={{
                      width: '48px', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      {leadHero
                        ? <HeroPortraitCard hero={leadHero} showStars showRole showName={false} />
                        : <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 700 }}>빈 덱</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => openTotalwarTeamEditor(i)}
                      className="btn-quiet"
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      세팅하기
                    </button>
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={() => persistTotalwarBuild(editingTotalwarDecks)} className="btn-ops" style={{ padding: '12px', justifyContent: 'center', fontSize: '15px' }}>
              공략 저장
            </button>
          </div>
        </ModalScrim>
      )}

      {/* ── 8. 덱 생성/수정 대시보드 모달 (isEditMode 전달 + 영웅 서랍 168px 하단 공백 100% 제거) ── */}
      {editingBuild && (
        <ModalScrim style={{ zIndex: 3500, padding: '16px', overflow: 'hidden' }}>
          <div
            className={`luxury-panel glass-modal editing-build-modal${deckEditScrollModalClassSuffix(deckEditScrollKind)}`}
            onClick={e => e.stopPropagation()}
            onMouseDown={e => e.stopPropagation()}
            style={{ width: '94vw', maxWidth: '1520px', maxHeight: '88vh', padding: '0', display: 'flex', flexDirection: 'column', borderRadius: '28px', minHeight: 0, overflow: 'hidden' }}
          >
            {/* 1. 모달 헤더 */}
            <div className="editing-build-modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
              <div className="editing-build-modal-header-main" style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, flexWrap: 'wrap' }}>
                <div className="editing-build-modal-title-row">
                  <h3 className="editing-build-title" style={{ fontSize: '17px', fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', margin: 0 }}>
                    {isNewCreateMode ? '새 공략' : '공략 수정'}
                  </h3>
                  <button
                    type="button"
                    className="editing-build-modal-close editing-build-modal-close--mobile"
                    onClick={() => guardEditorClose(closeEditorModal)()}
                    title="모달 닫기"
                  >
                    <Icon name="closeBtn" size={26} />
                  </button>
                </div>
                <DeckEditTitleField value={buildTitle} onChange={e => setBuildTitle(e.target.value)} placeholder="비워 두면 영웅 이름으로 저장돼요" />
                {(editingCategory === 'siege' || editingCategory === 'expedition') && (
                  <DeckEditFields>
                    <DeckEditField label="추천도">
                      <DeckTierStars tier={editingDeckTier} onChange={setEditingDeckTier} />
                    </DeckEditField>
                    <DeckEditDetailField value={editingOtherDetail} onChange={e => setEditingOtherDetail(e.target.value)} placeholder="예: 보스 패턴·주의할 점" />
                  </DeckEditFields>
                )}
                {editingCategory === 'arena' ? (
                  <DeckEditFields>
                    <DeckEditField label="세팅">
                      <PvpModeToggle mode={editingPvpMode} onChange={setEditingPvpMode} />
                    </DeckEditField>
                    <DeckEditField label="덱 유형">
                      <ArenaDeckKindToggle kind={editingArenaKind} onChange={setEditingArenaKind} />
                    </DeckEditField>
                  </DeckEditFields>
                ) : (CONTENT_META[editingCategory] || CONTENT_META.siege).mode === 'pvp' ? (
                  <DeckEditFields>
                    <DeckEditField label="세팅">
                      <PvpModeToggle mode={editingPvpMode} onChange={setEditingPvpMode} />
                    </DeckEditField>
                  </DeckEditFields>
                ) : null}
                {editingCategory === 'totalwar' && (
                  <div className="editing-build-round-toggles" style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    {Array.from({ length: editingTotalwarDeckCount }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => switchTotalwarTeam(i)}
                        style={{
                          padding: '8px 14px', fontSize: '13px', fontWeight: 700, borderRadius: '8px', cursor: 'pointer',
                          border: editingTotalwarTeam === i ? '1.5px solid var(--gold-primary)' : '1px solid var(--border-subtle)',
                          background: editingTotalwarTeam === i ? 'rgba(236,232,224,0.28)' : 'rgba(0,0,0,0.35)',
                          color: editingTotalwarTeam === i ? 'var(--gold-light)' : '#94a3b8',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {i + 1}팀
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={returnToTotalwarTeamPick}
                      style={{
                        padding: '8px 12px', fontSize: '12px', fontWeight: 700, borderRadius: '8px', cursor: 'pointer',
                        border: '1px solid var(--border-subtle)', background: 'rgba(0,0,0,0.35)', color: '#94a3b8',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      팀 선택
                    </button>
                  </div>
                )}
                {editingCategory === 'expedition' && (
                  <div className="editing-build-round-toggles" style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    {[1, 2].map(r => {
                      const on = editingExpeditionRound === r;
                      const tone = roundTones[r];
                      return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => switchExpeditionRound(r)}
                        style={{
                          padding: '8px 14px', fontSize: '13px', fontWeight: 700, borderRadius: '8px', cursor: 'pointer',
                          border: on ? `1.5px solid ${tone.text}` : `1px solid ${tone.idle}`,
                          background: on ? tone.soft : 'rgba(0,0,0,0.35)',
                          color: tone.text,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {r}라운드 세팅
                      </button>
                      );
                    })}
                  </div>
                )}
              </div>
              
              <div className="editing-build-author-row" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <button
                  type="button"
                  className="editing-build-modal-close editing-build-modal-close--desktop"
                  onClick={() => guardEditorClose(closeEditorModal)()}
                  title="모달 닫기"
                >
                  <Icon name="closeBtn" size={26} />
                </button>
              </div>
            </div>

            {/* 2. 바디 — PC: PvE 3열(덱·장비·타임라인) / PvP 2열+영웅목록 · 결투장·공성·강림 본문 통스크롤 */}
            <div
              ref={deckEditScrollKind ? deckEditScrollBodyRef : null}
              {...deckEditScrollBodyWrapperProps(deckEditScrollKind)}
            >
            <div
              className={`editing-build-grid editing-build-modal-body ${(CONTENT_META[editingCategory] || CONTENT_META.siege).mode === 'pvp' ? 'is-pvp' : 'is-pve'}`}
              style={deckEditScrollGridBodyStyle(deckEditScrollKind)}
            >
              <div className="editing-build-left-stack">
              <div className="editing-build-deck-slot" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <InGameDeckCard
                      teamName={
                        editingCategory === 'expedition' ? `${editingExpeditionRound}라운드`
                        : ''
                      }
                      overviewTitle={buildTitle || ''}
                      formationId={editingBuild.formationId || 'protect'}
                      onFormationChange={(fid) => setEditingBuild(prev => prev ? { ...prev, formationId: fid } : prev)}
                      petObj={resolvePetById(editingPetId)}
                      onPetChange={p => setEditingPetId(p.id)}
                      heroList={editingHeroNames.map((name, idx) => {
                        const baseHero = resolveHeroByName(name);
                        return baseHero ? { hero: baseHero, gearConfig: heroGearConfigs[idx] } : name;
                      })}
                      onSlotClick={(slotIdx) => {
                        selectSlot(slotIdx);
                        editView.openSlot(slotIdx);
                      }}
                      selectedSlotIdx={targetSlotIdx}
                      isSelected={true}
                      isEditMode={true}
                      contentMode={(CONTENT_META[editingCategory] || CONTENT_META.siege).mode}
                      reservedSkills={editingSkillTimeline.filter(Boolean)}
                      onReservationChange={(CONTENT_META[editingCategory] || CONTENT_META.siege).mode === 'pvp' ? setEditingSkillTimeline : undefined}
                      onHeroDrop={handleHeroDrop}
                      onHeroRemove={handleHeroRemove}
                      speedOrderNames={editingSpeedOrder}
                      speedIgnoredNames={editingSpeedIgnored}
                      onSpeedConfigChange={({ orderNames, ignoredNames }) => {
                        setEditingSpeedOrder(orderNames);
                        setEditingSpeedIgnored(ignoredNames);
                      }}
                      accentColor={editingCategory === 'expedition' ? roundText : null}
                    />
              </div>

              <div className="glass-inset editing-build-detail-panel" style={{ padding: '8px 12px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                  세팅 디테일{editingHeroNames[selectedHeroGearIdx] ? ` · ${heroLabel(editingHeroNames[selectedHeroGearIdx])}` : ''}
                </div>
                <textarea
                  className="editing-build-detail-textarea"
                  rows={3}
                  value={heroGearConfigs[selectedHeroGearIdx]?.detailNote || ''}
                  onChange={e => handleUpdateSelectedHeroGear('detailNote', e.target.value)}
                  placeholder={(CONTENT_META[editingCategory] || CONTENT_META.siege).mode === 'pvp' ? '예: 속공1순위, 효적50이상, 효저100최대한' : '예: 치확 67% · 약공 46%에 가깝게'}
                  style={{
                    width: '100%', padding: '8px 12px', background: '#07090e', border: '1px solid var(--border-gold)',
                    color: '#e2e8f0', borderRadius: '7px', fontSize: '14px', fontWeight: 700, lineHeight: 1.5,
                    boxSizing: 'border-box', resize: 'none', fontFamily: 'inherit'
                  }}
                />
              </div>
              </div>

              <DeckEditPanel
                heroNames={editingHeroNames}
                slot={targetSlotIdx}
                onSlotChange={selectSlot}
                onPick={handleSelectHeroFromBottom}
                gear={heroGearConfigs}
                onGearChange={setHeroGearConfigs}
                view={editView.view}
                onViewChange={editView.setView}
              />

              {/* ─── PvE 우측: 스킬 시전 순서 (PvP는 덱 카드 위 스킬 예약) ─── */}
              {(CONTENT_META[editingCategory] || CONTENT_META.siege).mode !== 'pvp' && (
                <div className="editing-build-timeline-col" style={{ display: 'flex', flexDirection: 'column', gap: '12px', minHeight: 0 }}>
                  {/* 등록 목록 — 제목을 같은 줄에 넣어 세로 공간 절약 */}
                  <div className="glass-inset editing-build-timeline-list" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                    <div className="editing-build-timeline-list-head" style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                      marginBottom: '4px', flexShrink: 0, flexWrap: 'wrap'
                    }}>
                      <div style={{
                        fontSize: '13px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px',
                        color: editingCategory === 'expedition' ? roundText : '#fff', minWidth: 0
                      }}>
                        <Icon name="clock" size={13} color={editingCategory === 'expedition' ? roundText : undefined} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {editingCategory === 'expedition' ? `${editingExpeditionRound}라운드 스킬 시전 순서` : '스킬 시전 순서'}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                        {editingSkillTimeline.length}개
                      </div>
                    </div>

                    <div className="skill-timeline-scroller" ref={skillTimelineScrollerRef}>
                      {editingSkillTimeline.length === 0 && (
                        <div style={{ fontSize: '11px', color: '#fff', fontWeight: 700, textAlign: 'center', padding: '16px 0' }}>아직 등록된 스킬 순서가 없습니다. 아래에서 추가해 주세요.</div>
                      )}

                      {editingSkillTimeline.map((step, idx) => (
                        <div key={idx} style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          background: 'rgba(255,255,255,0.03)', padding: '6px 10px', borderRadius: 8, flexShrink: 0
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
                            <RoundMark round={step.round} />
                            <strong style={{ color: '#fff', display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{heroLabel(step.heroName)}</span>
                              <SkillDirBadge dir={step.dir} />
                            </strong>
                            {step.text && <span style={{ color: '#fff', fontSize: '11px', fontWeight: 700 }}>- {step.text}</span>}
                          </div>
                          <button onClick={() => handleRemoveSkillStep(idx)}
                            className="skill-step-remove" aria-label="이 단계 빼기"><Icon name="close" size={12} /></button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <SkillStepAdder
                    heroNames={editingHeroNames}
                    resolveHeroByName={resolveHeroByName}
                    turn={turnNumberInput}
                    onTurnChange={setTurnNumberInput}
                    lockedBefore={lastReservedRound}
                    fine={fineTurnPick}
                    onToggleFine={toggleFineTurnPick}
                    hero={skillStepHero}
                    onHeroChange={setNewSkillHero}
                    memo={newSkillText}
                    onMemoChange={setNewSkillText}
                    onAdd={handleAddSkillStep}
                  />
                </div>
              )}

            </div>
            </div>

            {/* 3. 하단 푸터 저장 버튼 */}
            <div style={{ padding: '12px 24px', borderTop: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
              <button onClick={handleSaveEditedBuild} className="btn-ops" style={{ width: '100%', padding: '11px', justifyContent: 'center', borderRadius: '12px', fontSize: '14px' }}>
                <Icon name="save" size={15} /> 공략 저장
              </button>
            </div>

          </div>
        </ModalScrim>
      )}

      {assignModalBoss && (
        <ExpeditionAssignModal
          bossId={assignModalBoss}
          bossLabel={EXPEDITION_BOSS_THEMES[assignModalBoss]?.label || ''}
          accentColor={EXPEDITION_BOSS_THEMES[assignModalBoss]?.text || '#fff'}
          members={activeLounge?.members || []}
          assigned={expeditionAssignments[assignModalBoss] || []}
          allAssignments={expeditionAssignments}
          canEdit={canEditBuilds}
          onSave={(list) => {
            setExpeditionAssignments(prev => ({ ...prev, [assignModalBoss]: list }));
            setAssignModalBoss(null);
          }}
          onClose={() => setAssignModalBoss(null)}
        />
      )}

      {profileUid && (
        <PublicProfileModal uid={profileUid} onClose={() => setProfileUid(null)} />
      )}

      {expeditionDragGhost && createPortal(
        <div
          className="gw-counter-prio-ghost"
          style={{
            width: expeditionDragGhost.w,
            minHeight: expeditionDragGhost.h,
            transform: `translate3d(${expeditionDragGhost.x}px, ${expeditionDragGhost.y}px, 0)`,
          }}
          aria-hidden="true"
        >
          <span className="gw-defense-drag-grip" style={{ width: 12, height: 14, color: 'rgba(125,211,252,0.9)' }} />
          <span className="gw-counter-prio-ghost-title">{expeditionDragGhost.title}</span>
        </div>,
        document.body,
      )}

    </div>
  );
}

function ExpeditionAssignModal({ bossId, bossLabel, accentColor, members, assigned, allAssignments, canEdit, onSave, onClose }) {
  const [selected, setSelected] = useState(() => assigned.map(a => a.uid));

  const otherAssigned = useMemo(() => {
    const set = new Set();
    for (const [boss, list] of Object.entries(allAssignments)) {
      if (boss === bossId) continue;
      for (const m of list) set.add(m.uid);
    }
    return set;
  }, [allAssignments, bossId]);

  const toggle = (uid) => {
    if (!canEdit) return;
    setSelected(prev => {
      if (prev.includes(uid)) return prev.filter(id => id !== uid);
      if (prev.length >= 10) return prev;
      return [...prev, uid];
    });
  };

  const handleSave = () => {
    const list = selected.map(uid => {
      const m = members.find(mm => mm.id === uid);
      return { uid, nickname: m?.nickname || uid };
    });
    onSave(list);
  };

  const sorted = [...members].sort((a, b) => {
    const roleOrder = { master: 0, admin: 1, member: 2 };
    return (roleOrder[a.role] ?? 3) - (roleOrder[b.role] ?? 3);
  });

  return (
    <ModalScrim ownBack style={{ padding: '16px' }} {...backdropDismissProps(onClose)}>
      <div className="glass-modal" onClick={e => e.stopPropagation()} style={{
        width: 'min(480px, 96vw)', maxHeight: '85vh', overflowY: 'auto',
        padding: '22px', borderRadius: '24px',
        display: 'flex', flexDirection: 'column', gap: '14px',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
            <span style={{ color: accentColor }}>파괴의 그림자 · {bossLabel}</span> 길드원 배치
          </h3>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>
            <Icon name="closeBtn" size={18} />
          </button>
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'center' }}>
          {selected.length}/10명 선택됨
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '50vh', overflowY: 'auto' }}>
          {sorted.map(m => {
            const isSelected = selected.includes(m.id);
            const isOther = otherAssigned.has(m.id);
            return (
              <button key={m.id} type="button"
                onClick={() => toggle(m.id)}
                disabled={!canEdit}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
                  borderRadius: 12, cursor: canEdit ? 'pointer' : 'default',
                  background: isSelected ? `rgba(255,255,255,0.12)` : 'rgba(255,255,255,0.03)',
                  border: isSelected ? `1.5px solid ${accentColor}` : '1px solid rgba(255,255,255,0.10)',
                  color: '#fff', fontSize: 13, fontWeight: 700, textAlign: 'left',
                }}>
                <span style={{
                  width: 20, height: 20, borderRadius: 6, flexShrink: 0,
                  border: isSelected ? `2px solid ${accentColor}` : '2px solid rgba(255,255,255,0.2)',
                  background: isSelected ? accentColor : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {isSelected && <Icon name="check" size={12} color="#000" />}
                </span>
                <span style={{ flex: 1 }}>{m.nickname}</span>
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                  background: m.role === 'master' ? 'var(--gold-primary)' : m.role === 'admin' ? 'rgba(56,189,248,0.2)' : 'rgba(255,255,255,0.06)',
                  color: m.role === 'master' ? '#000' : m.role === 'admin' ? '#7dd3fc' : 'var(--text-muted)',
                }}>{m.role === 'master' ? '마스터' : m.role === 'admin' ? '관리자' : '길드원'}</span>
                {isOther && (
                  <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>다른 보스 배치됨</span>
                )}
              </button>
            );
          })}
        </div>

        {canEdit && (
          <button type="button" className="btn-ops" onClick={handleSave}
            style={{ width: '100%', padding: '12px 0', fontSize: 14, fontWeight: 700, justifyContent: 'center' }}>
            배치 저장
          </button>
        )}
      </div>
    </ModalScrim>
  );
}
