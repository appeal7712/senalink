import { useEffect, useRef } from 'react';

/** 모달·오버레이 열릴 때 history 한 칸 쌓아서, 뒤로가기가 "이전 페이지"가 아니라 "방금 닫은 화면"으로 동작하게 한다. */

const stack = [];
let ignoreNextPop = false;

export function pushOverlay(onClose) {
  if (typeof window === 'undefined') return;
  stack.push(onClose);
  window.history.pushState({ __appOverlay: stack.length }, '', window.location.href);
}

export function closeOverlayFromUI(onClose) {
  if (typeof window === 'undefined') {
    onClose?.();
    return;
  }
  if (stack.length > 0) stack.pop();
  // 실제로 한 칸 되돌릴 때만 무시 표시 — 안 그러면 다음 번 진짜 뒤로 가기가 먹히지 않음
  if (window.history.state?.__appOverlay) {
    ignoreNextPop = true;
    window.history.back();
  }
  onClose?.();
}

let releasing = 0;

/** 창이 화면에서 사라질 때(X · 바깥 누름 · 저장) 쌓아 둔 한 칸을 치움. 여러 창이 같이 닫히면 한 번에 되돌림 */
function releaseOverlay(onClose) {
  const at = stack.lastIndexOf(onClose);
  if (at < 0) return;
  stack.splice(at, 1);
  releasing += 1;
  if (releasing > 1) return;
  window.setTimeout(() => {
    const n = releasing;
    releasing = 0;
    // 창에서 다른 페이지로 이동한 경우엔 이미 새 기록 위라 건드리지 않음
    const depth = window.history.state?.__appOverlay || 0;
    if (!depth) return;
    ignoreNextPop = true;
    window.history.go(-Math.min(n, depth));
  }, 0);
}

/**
 * 창이 떠 있는 동안 뒤로 가기 = 그 창 닫기. onDismiss 가 없으면 아무것도 안 함.
 * 「저장 안 했는데 닫을까요?」에서 취소하면 창이 남으므로 한 칸을 다시 쌓음.
 */
export function useOverlayBack(onDismiss) {
  const latest = useRef(onDismiss);
  const entry = useRef(null);
  const timer = useRef(0);
  const active = Boolean(onDismiss);
  useEffect(() => { latest.current = onDismiss; });
  useEffect(() => {
    if (!active) return undefined;
    const push = () => {
      const close = () => {
        entry.current = null;
        latest.current?.();
        timer.current = window.setTimeout(push, 120);
      };
      entry.current = close;
      pushOverlay(close);
    };
    // 개발 모드(StrictMode)는 붙였다 떼었다 다시 붙이므로, 떼기는 한 박자 늦게
    window.clearTimeout(timer.current);
    if (!entry.current) push();
    return () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        if (entry.current) releaseOverlay(entry.current);
        entry.current = null;
      }, 0);
    };
  }, [active]);
}

export function handleOverlayPopState() {
  if (typeof window === 'undefined') return false;
  if (ignoreNextPop) {
    ignoreNextPop = false;
    return true;
  }
  if (stack.length === 0) return false;
  const onClose = stack.pop();
  onClose?.();
  return true;
}

export function hasOpenOverlay() {
  return stack.length > 0;
}

export function pushHubTab(tabId) {
  if (typeof window === 'undefined') return;
  window.history.pushState({ __hubTab: tabId }, '', window.location.pathname);
}

export function readHubTabFromState(state) {
  const tab = state?.__hubTab;
  return typeof tab === 'string' ? tab : null;
}

export function collapseOverlayHistory() {
  stack.length = 0;
  ignoreNextPop = false;
  if (typeof window === 'undefined') return;
  const keep = { ...(window.history.state || {}) };
  delete keep.__appOverlay;
  window.history.replaceState(keep, '', window.location.href);
}
