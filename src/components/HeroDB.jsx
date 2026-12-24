import { useState, useEffect } from 'react';
import { heroes, HERO_FACTION_ORDER, sortHeroesForList } from '../data/heroes';
import Icon from './icons/Icon';
import SafeImg from './icons/SafeImg';
import HeroPortraitCard from './HeroPortraitCard';
import SkillRichText, { SkillUpgradeBlocks } from './SkillRichText';
import HeroEffectSummary from './HeroEffectSummary';
import { heroLabel } from '../lib/heroName';
import heroArtIds from '../data/heroArt.json';

/** 원화가 있는 영웅 (scripts/make-hero-art.py) */
const HERO_ART = new Set(heroArtIds);

const ROLE_ICON = {
  offensive: '/images/common/공격형 아이콘.png',
  defensive: '/images/common/방어형 아이콘.png',
  magic:     '/images/common/마법형 아이콘.png',
  support:   '/images/common/지원형 아이콘.png',
  universal: '/images/common/만능형 아이콘.png',
  chaos:     '/images/common/혼돈형 아이콘.png',
};

const isBaseSkill = (s) => s?.type === 'basic_attack' || s?.direction === 'upper' || s?.direction === 'down';

/**
 * 스킬 칸 배치 — 원래 스킬은 윗줄, 변신 · 분신 · 자세 전환 스킬은 바로 앞 원래 스킬 아래 칸, 각성기는 마지막 칸(패시브) 아래.
 * 전환 스킬이 없는 영웅의 각성기 위치는 CSS(모바일 = 맨 아래 넓은 줄)가 정함.
 * 전환 스킬 = 방향(upper/down) 데이터가 있는 영웅에서, 원래 스킬 바로 뒤에 오는 방향 없는 active (델론즈 · 오공 · 쥬피).
 */
function layoutSkills(skills) {
  const hasDirection = skills.some((s) => s.direction === 'upper');
  let cols = 0;
  let variants = false;
  const cells = skills.map((skill, idx) => {
    if (skill.type === 'awaken_skill') return { skill, idx, row: 2, awaken: true };
    if (hasDirection && skill.type === 'active' && !skill.direction && isBaseSkill(skills[idx - 1])) {
      variants = true;
      return { skill, idx, col: cols, row: 2, variantOf: idx - 1 };
    }
    cols += 1;
    return { skill, idx, col: cols, row: 1 };
  });
  for (const c of cells) if (c.awaken) c.col = Math.max(cols, 1);
  return { cells, cols: Math.max(cols, 1), variants };
}

export default function HeroDB() {
  const [activeTab, setActiveTab]         = useState('special');
  const [activeFaction, setActiveFaction] = useState(HERO_FACTION_ORDER.special[0]);
  const [activeRoleFilter, setActiveRoleFilter] = useState('all');
  const [selectedHero, setSelectedHero]   = useState(null);
  const [searchTerm, setSearchTerm]       = useState('');
  const [activeSkillIdx, setActiveSkillIdx] = useState(0);
  const [detailView, setDetailView]       = useState('skills');

  const tabFactions = HERO_FACTION_ORDER;

  useEffect(() => {
    const list = tabFactions[activeTab] || [];
    if (list.length > 0) setActiveFaction(list[0]);
  }, [activeTab]);

  const filteredHeroes = sortHeroesForList(heroes.filter(h => {
    const q = searchTerm.toLowerCase().trim();
    if (q) return h.name.toLowerCase().includes(q) || (h.title || '').toLowerCase().includes(q);
    const matchesCategory = h.category === activeTab;
    // 소속을 다시 눌러 풀면(null) 대분류 안 전체
    const matchesFaction  = !activeFaction || h.group === activeFaction;
    const role            = h.role || h.type || 'offensive';
    const matchesRole     = activeRoleFilter === 'all' ? true : role === activeRoleFilter;
    return matchesCategory && matchesFaction && matchesRole;
  }));

  useEffect(() => {
    const first = filteredHeroes[0] || null;
    setSelectedHero(first);
    setActiveSkillIdx(0);
  }, [activeTab, activeFaction, activeRoleFilter, searchTerm]);

  const handleSelectHero = (h) => {
    setSelectedHero(h);
    setActiveSkillIdx(0);
  };

  const getSkillCategoryName = (skill, idx) => {
    if (skill.type === 'basic_attack') return '기본 공격';
    if (skill.type === 'passive')      return '패시브';
    if (skill.type === 'awaken_skill') return '각성';
    if (skill.direction === 'upper')   return '스킬1';
    if (skill.direction === 'down')    return '스킬2';
    return `스킬${idx + 1}`;
  };

  const selectedSkill = selectedHero?.skills?.[activeSkillIdx] || selectedHero?.skills?.[0] || null;
  const skillGrid = layoutSkills(selectedHero?.skills || []);

  /** 역할군 필터 — PC는 도감 칸 위(top), 한 줄로 쌓이는 화면(≤980)은 소속(카테고리) 아래(stack) */
  const renderRoleFilter = (placement) => (
    <div
      className={`luxury-panel dex-hero-roles dex-hero-roles--${placement}`}
    >
      <span>역할군</span>
      {[
        { id: 'all',       label: '전체' },
        { id: 'offensive', label: '공격형' },
        { id: 'magic',     label: '마법형' },
        { id: 'defensive', label: '방어형' },
        { id: 'support',   label: '지원형' },
        { id: 'universal', label: '만능형' },
        { id: 'chaos',     label: '혼돈형' },
      ].map(role => {
        const isActive = activeRoleFilter === role.id;
        return (
          <button key={role.id} onClick={() => setActiveRoleFilter(isActive ? 'all' : role.id)}
            className={`nav-tab-btn${isActive ? ' active' : ''}`}>
            {role.id !== 'all' && <img src={ROLE_ICON[role.id]} alt="" />}
            {role.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="container fade-in dex-hero-page" style={{ padding: '16px 28px 60px' }}>
      
      {/* 1. 대분류 탭 & 검색바 */}
      <div className="luxury-panel dex-hero-toolbar">
        <div className="dex-hero-tabs">
          {[
            { id: 'special', label: '스페셜 영웅' },
            { id: 'normal',  label: '일반 영웅' },
            { id: 'asgard',  label: '아스드 대륙' },
            { id: 'aisha',   label: '아이사 대륙' },
            { id: 'other',   label: '기타 (콜라보)' },
          ].map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button key={tab.id} className={`nav-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => { setActiveTab(tab.id); setSearchTerm(''); }}>
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="dex-hero-toolbar-search" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="text"
            className="form-input dex-hero-search"
            placeholder="영웅 이름 검색..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* 2. 역할군 공용 아이콘 필터 */}
      {renderRoleFilter('top')}

      {/* 3. 파노라마 3열 도감 뷰포트 (영웅 수량 뱃지 100% 삭제!) */}
      <div className="hero-db-grid">
        
        {/* Col 1: 수직 세력 사이드바 */}
        <div className="luxury-panel hero-db-factions" style={{ padding: '16px 12px', gap: '6px' }}>
          <div className="hero-db-factions-label" style={{ fontSize: '11px', color: 'var(--gold-primary)', fontWeight: 700, paddingLeft: '8px', marginBottom: '8px' }}>
            소속
          </div>
          {tabFactions[activeTab]?.map(faction => {
            const isActive = activeFaction === faction;
            return (
              <button key={faction} className="hero-db-faction-btn" onClick={() => { setActiveFaction(isActive ? null : faction); setSearchTerm(''); }}
                style={{
                  textAlign: 'left', padding: '12px 14px', fontSize: '14px', fontWeight: 700,
                  borderRadius: '8px', cursor: 'pointer', transition: 'all 0.18s ease',
                  background: isActive ? 'rgba(255,255,255,0.86)' : 'transparent',
                  color: isActive ? '#161616' : 'rgba(255,255,255,0.88)',
                  border: isActive ? '1px solid transparent' : '1px solid transparent',
                  flexShrink: 0,
                }}>
                {faction}
              </button>
            );
          })}
        </div>

        {renderRoleFilter('stack')}

        {/* Col 2: 영웅 목록 — 카드 비율 유지, 칸이 모자라면 내부 스크롤 */}
        <div className="luxury-panel hero-db-list" style={{ padding: '18px 16px' }}>
          <div className="hero-db-hero-grid">
            {filteredHeroes.map(h => {
              const isSelected = selectedHero?.id === h.id;

              return (
                <button
                  key={h.id}
                  type="button"
                  className={`hero-db-pick${isSelected ? ' is-on' : ''}`}
                  onClick={() => handleSelectHero(h)}
                >
                  <HeroPortraitCard
                    hero={h}
                    showStars={false}
                    showRole
                    showName
                    cropNameBar={false}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Col 3: 영웅 상세 & 스킬/효과 사전 뷰포트 */}
        <div className="luxury-panel hero-db-detail" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {selectedHero ? (
            <div className="fade-in" key={selectedHero.id}>
              
              <header className="dex-hero-head has-art">
                <img
                  className={`dex-hero-art${HERO_ART.has(selectedHero.id) ? '' : ' is-portrait'}`}
                  src={HERO_ART.has(selectedHero.id) ? `/images/hero-art/${encodeURIComponent(selectedHero.id)}.webp` : selectedHero.portraitUrl}
                  alt=""
                  draggable={false}
                />
                <div className="dex-hero-card">
                  <HeroPortraitCard hero={selectedHero} showStars={false} showRole showName cropNameBar={false} />
                </div>
                <div className="dex-hero-name">
                  <span>{selectedHero.group}</span>
                  <h3>{heroLabel(selectedHero.name)}</h3>
                </div>
              </header>

              <div className="hero-db-view-switch" role="tablist" aria-label="상세 보기">
                <button type="button" role="tab" aria-selected={detailView === 'skills'} className={detailView === 'skills' ? 'is-on' : ''} onClick={() => setDetailView('skills')}>
                  <Icon name="dexSkill" size={13} /> 스킬
                </button>
                <button type="button" role="tab" aria-selected={detailView === 'effects'} className={detailView === 'effects' ? 'is-on' : ''} onClick={() => setDetailView('effects')}>
                  <Icon name="dexEffectSummary" size={13} /> 효과 요약
                </button>
              </div>

              {detailView === 'effects' ? <HeroEffectSummary hero={selectedHero} /> : (
              <>
              {/* 스킬 탭 */}
              <div style={{ marginBottom: '16px', width: '100%' }}>
                <div style={{ fontSize: '13px', color: 'var(--gold-primary)', fontWeight: 700, marginBottom: '10px' }}>스킬</div>
                <div
                  className={`hero-db-skills${skillGrid.variants ? ' has-variants' : ''}`}
                  style={{ '--sk-cols': skillGrid.cols }}
                >
                  {skillGrid.cells.map(({ skill, idx, col, row, awaken, variantOf }) => {
                    const isActive = activeSkillIdx === idx;
                    const typeLabel = variantOf != null
                      ? `${getSkillCategoryName(selectedHero.skills[variantOf], variantOf)} 전환`
                      : getSkillCategoryName(skill, idx);
                    return (
                      <div
                        key={idx}
                        onClick={() => setActiveSkillIdx(idx)}
                        className={`hero-db-skill${isActive ? ' is-on' : ''}${awaken ? ' is-awaken' : ''}${variantOf != null ? ' is-variant' : ''}`}
                        style={skillGrid.variants ? { '--c': col, '--r': row } : undefined}
                      >
                        <div className="hero-db-skill-face">
                          <SafeImg src={skill.iconUrl} alt={skill.name} fallbackIcon="swords" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                        <span className="hero-db-skill-name">{skill.name}</span>
                        <span className="hero-db-skill-type">{typeLabel}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 스킬 본문 — 인라인 툴팁 + 강화/초월 */}
              {selectedSkill && (
                <div className="hero-db-skill-inline">
                  <div className="hero-db-skill-inline-head">
                    <Icon name="dexSkill" size={13} /> 스킬 설명
                    <span className="hero-db-skill-inline-hint">효과 글자에 올려보거나 탭하세요</span>
                  </div>
                  <div className="hero-db-skill-inline-card">
                    <div className="hero-db-skill-inline-title">{selectedSkill.name}</div>
                    {selectedSkill.cooldown > 0 ? (
                      <div className="hero-db-skill-inline-cd">쿨타임 {selectedSkill.cooldown}</div>
                    ) : null}
                    {selectedSkill.awakenGauge > 0 ? (
                      <div className="hero-db-skill-inline-cd">
                        각성 게이지 {selectedSkill.awakenGauge}
                        {selectedSkill.awakenGaugeDecrease > 0
                          ? ` · 각성 후 자기 턴마다 ${selectedSkill.awakenGaugeDecrease} 감소 (${Math.ceil(selectedSkill.awakenGauge / selectedSkill.awakenGaugeDecrease)}턴 유지)`
                          : ''}
                      </div>
                    ) : null}
                    <SkillRichText
                      text={selectedSkill.description}
                      skillTooltips={selectedSkill.tooltips || {}}
                    />
                    <SkillUpgradeBlocks skill={selectedSkill} />
                  </div>
                </div>
              )}
              </>
              )}

            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '120px 0', color: '#94a3b8' }}>영웅을 선택하세요.</div>
          )}
        </div>

      </div>

    </div>
  );
}
