/* 화면 잘림 검사 (개발용 · 배포본에 안 들어감) — 미리보기 허브 탭의 콘솔에서:
   const { open, audit } = await import('/dev/clip-audit.js'); const f = await open('/dex', 1440, 900); audit(f)
   글씨 · 버튼 · 입력칸 · 그림이 잘려 있는데 어떤 스크롤로도 닿을 수 없으면 목록에 나온다. */
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open(path, w, h, ms = 2500, slot = '') {
  document.querySelector(`#clip-frame${slot}`)?.remove();
  const f = document.createElement('iframe');
  f.id = `clip-frame${slot}`; // slot을 다르게 주면 여러 화면을 동시에 검사
  f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;border:0;z-index:99999;background:#000`;
  f.src = path;
  document.body.appendChild(f);
  await new Promise((r) => { f.onload = r; });
  await wait(ms);
  return f;
}

const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ').slice(0, 2).join('.')}`;

export function audit(f) {
  const win = f.contentWindow; const doc = f.contentDocument; const root = doc.documentElement;
  const out = new Map();
  const add = (k, e) => { if (!out.has(k)) out.set(k, []); if (out.get(k).length < 3) out.get(k).push((e.innerText || e.alt || e.placeholder || name(e)).trim().slice(0, 24)); };
  if (root.scrollWidth > win.innerWidth + 1) out.set(`페이지 가로 넘침 ${root.scrollWidth}>${win.innerWidth}`, []);
  doc.body.querySelectorAll('*').forEach((e) => {
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!text && !e.matches('button,input,textarea,select,img')) return;
    if (e.closest('[aria-hidden="true"],[aria-hidden=""],.sr-only,.boss-stage-art') || e.matches('.dex-hero-art')) return;
    const cs = win.getComputedStyle(e);
    if (cs.visibility === 'hidden' || !e.checkVisibility?.({ checkOpacity: true })) return;
    let r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return;
    let box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    let pos = cs.position;
    if (e.scrollWidth > e.clientWidth + 3 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && text) add(`글씨 옆 잘림 ${name(e)}`, e);
    for (let a = e.parentElement; a && a !== doc.body && a !== root; a = a.parentElement) {
      const s = win.getComputedStyle(a);
      if (pos === 'fixed') break;
      if (pos === 'absolute' && s.position === 'static' && s.transform === 'none') continue;
      pos = s.position;
      const q = a.getBoundingClientRect();
      const sy = /auto|scroll/.test(s.overflowY); const sx = /auto|scroll/.test(s.overflowX);
      const cy = /hidden|clip/.test(s.overflowY); const cx = /hidden|clip/.test(s.overflowX);
      const cutY = Math.max(box.b - q.bottom, q.top - box.t); const cutX = Math.max(box.r - q.right, q.left - box.l);
      const h = box.b - box.t; const w = box.r - box.l;
      if (cy && cutY > Math.max(4, h * 0.3)) { add(`세로 잘림 ${name(a)} ⊃ ${name(e)}`, e); return; }
      if (cx && cutX > Math.max(4, w * 0.3)) { add(`가로 잘림 ${name(a)} ⊃ ${name(e)}`, e); return; }
      if (sy && a.clientHeight < 40 && a.scrollHeight > a.clientHeight + 8) { add(`스크롤 칸이 너무 낮음(${a.clientHeight}px) ${name(a)}`, e); return; }
      box = { l: sx || cx ? Math.max(box.l, q.left) : box.l, r: sx || cx ? Math.min(box.r, q.right) : box.r, t: sy || cy ? Math.max(box.t, q.top) : box.t, b: sy || cy ? Math.min(box.b, q.bottom) : box.b };
      if ((sy || cy) && box.b < box.t) { box.t = q.top; box.b = q.top + 1; }
      if ((sx || cx) && box.r < box.l) { box.l = q.left; box.r = q.left + 1; }
    }
    if (pos === 'fixed' && (box.b > win.innerHeight + 4 || box.t < -4 || box.r > win.innerWidth + 4 || box.l < -4)) add(`고정 창 밖 ${name(e)}`, e);
  });
  return [...out].map(([k, v]) => (v.length ? `${k} : ${v.join(' | ')}` : k));
}

/** 저장 · 삭제처럼 데이터를 바꾸는 버튼은 누르지 않는다 */
const DANGER = /삭제|저장|로그아웃|탈퇴|해체|강퇴|초기화|등록|받기|복사|지우|비우|적용|사용|뽑|위임|재발급|올리기|사진|나가기|나누기|허브$|구글|과금|테마|유리|다크|승인|거절|추천|드롭|✕|×/;
const label = (b) => (b.innerText || b.getAttribute('aria-label') || b.title || '').trim().replace(/\s+/g, ' ').slice(0, 30);

/** 화면의 버튼을 하나씩 눌러 뜨는 창까지 검사. tab = [탭 버튼 선택자, 번호] */
export async function crawl(path, tab, w, h, slot, found, opened) {
  let f; let doc;
  const boot = async () => {
    f = await open(path, w, h, 1500, slot);
    Object.assign(f.contentWindow, { open: () => null, confirm: () => false, alert: () => {} });
    doc = f.contentDocument;
    if (tab) { doc.querySelectorAll(tab[0])[tab[1]]?.click(); await wait(600); }
  };
  const MODAL = '.glass-modal,.exgear-modal,[role="dialog"]';
  const shown = () => [...doc.querySelectorAll(MODAL)].filter((e) => e.checkVisibility()).length;
  const buttons = (within = '') => [...doc.querySelectorAll(within ? within.split(',').map((s) => `${s} button`).join(',') : 'button,[role="button"]')]
    .filter((b) => b.checkVisibility() && !b.disabled && label(b) && !b.closest('nav,.hub-tab-bar,.dex-hub-tabs,.community-hero-gates,.site-footer') && !DANGER.test(label(b)));
  const tag = `${w} ${path}${tab ? `#${tab[1]}` : ''}`;
  await boot();
  const seen = new Set();
  for (const key of buttons().map(label)) {
    if (seen.has(key) || seen.size >= 16) continue;
    seen.add(key);
    const b = buttons().find((x) => label(x) === key);
    if (!b) continue;
    b.click(); await wait(400);
    const a = audit(f); if (a.length) found[`${tag} [${key}]`] = a;
    if (!shown()) continue;
    opened.push(`${tag} [${key}]`);
    const inner = [...new Set(buttons(MODAL).map(label))].filter((k) => !/닫기|취소/.test(k)).slice(0, 8);
    for (const k of inner) {
      const x = buttons(MODAL).find((y) => label(y) === k);
      if (!x) continue;
      x.click(); await wait(300);
      const z = audit(f); if (z.length) found[`${tag} [${key} > ${k}]`] = z;
    }
    await boot();
  }
}
