/** 공성전 요일별 보스 — 허브 공성전 탭 (그림은 /images/boss-art/siege-<id>.webp) */
export const SIEGE_DAYS = [
  { id: 'mon', day: '월', boss: '루디', type: '마법', color: '#7db4ff' },
  { id: 'tue', day: '화', boss: '아일린', type: '마법', color: '#7db4ff' },
  { id: 'wed', day: '수', boss: '레이첼', type: '마법', color: '#7db4ff' },
  { id: 'thu', day: '목', boss: '델론즈', type: '물리', color: '#ff8f8f' },
  { id: 'fri', day: '금', boss: '제이브', type: '물리', color: '#ff8f8f' },
  { id: 'sat', day: '토', boss: '스파이크', type: '물리', color: '#ff8f8f' },
  { id: 'sun', day: '일', boss: '크리스', type: '단일', color: '#c3a6ff' },
];

/** 지금 열려 있는 공성전. 오전 9시(한국 시간)에 다음 요일로 넘어감 — 그 시각이 UTC 자정이라 UTC 요일이 곧 공성 요일 */
export const todaySiegeDay = (nowMs = Date.now()) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(nowMs).getUTCDay()];
