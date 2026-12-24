import scrapedHeroes from './scraped_heroes.json';

// heroes.js - 새 스키마 기준
// scraped_heroes.json이 어셋 폴더에서 재생성된 112명 기준 단일 소스
// 필드: id, name, title, group, category, role, attackType, rarity, isAwakened, baseStats, portraitUrl, skills
//
// 목록 표시 공통 순서:
// 각성 → 스페셜(소속·진영별) → 준 스페셜(아스가르드·아이샤) → 일반 → 기타
// 스페셜 소속 첫 줄은 항상 (구)세븐나이츠

export const HERO_FACTION_ORDER = {
  special: [
    '(구)세븐나이츠',
    '세븐나이츠',
    '다크나이츠',
    '사황',
    '(구)사황',
    '나이트크로우',
    '루미너스 혁명단',
    '천상의 수호자',
    '심연의 사도',
    '어긋난 시간선',
    '펜타곤',
    '숨은강자들',
    '경계의 수호자',
    '????',
  ],
  asgard: [
    '신비의 숲',
    '침묵의 광산',
    '화염의 사막',
    '암흑의 무덤',
    '용의 유적지',
    '복주자의 지옥',
  ],
  aisha: ['달빛의 섬', '천자의 땅', '어둠의 안식처', '신지', '삼국호걸'],
  normal: ['에반 원정대', '그림자단', '모험가', '성십자단', '테라영지'],
  other: ['나혼자만 레벨업', '귀멸의 칼날'],
};

/** special → 준스페셜(asgard/aisha) → normal → other */
const CATEGORY_ORDER = ['special', 'asgard', 'aisha', 'normal', 'other'];

const GROUP_ORDER = CATEGORY_ORDER.flatMap((cat) => HERO_FACTION_ORDER[cat] || []);

function groupRank(group) {
  const i = GROUP_ORDER.indexOf(group);
  return i === -1 ? 9999 : i;
}

function categoryRank(category) {
  const i = CATEGORY_ORDER.indexOf(category);
  return i === -1 ? 9999 : i;
}

/**
 * 영웅 목록 UI 공통 정렬
 * 1) 각성 영웅
 * 2) 스페셜 — HERO_FACTION_ORDER.special 소속 순 ((구)세븐나이츠 우선)
 * 3) 준 스페셜 — 아스가르드 → 아이샤 소속 순
 * 4) 일반 → 기타
 */
export function compareHeroesForList(a, b) {
  const aw = Number(!!b?.isAwakened) - Number(!!a?.isAwakened);
  if (aw) return aw;

  const ga = groupRank(a?.group);
  const gb = groupRank(b?.group);
  if (ga !== gb) return ga - gb;

  const ca = categoryRank(a?.category);
  const cb = categoryRank(b?.category);
  if (ca !== cb) return ca - cb;

  return String(a?.name || '').localeCompare(String(b?.name || ''), 'ko');
}

/** 필터 후에도 목록 순서를 보장할 때 사용 */
export function sortHeroesForList(list) {
  return [...(list || [])].sort(compareHeroesForList);
}

/** 툴팁은 영웅 단위 `tooltips`에 한 번만 저장 — 스킬에 따로 있는 것(녹스 등)만 스킬 값을 씀 */
const withSkillTooltips = (h) => (h.tooltips
  ? { ...h, skills: h.skills.map((s) => (s.tooltips ? s : { ...s, tooltips: h.tooltips })) }
  : h);

export const heroes = sortHeroesForList(scrapedHeroes.map(withSkillTooltips));
