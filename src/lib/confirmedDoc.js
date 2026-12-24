import { onSnapshot } from 'firebase/firestore';

/**
 * 문서 구독. 「문서 없음」은 서버가 직접 답했을 때만 알림.
 * 연결이 느리거나 끊기면 Firestore가 아직 못 읽은 문서도 캐시 기준 「없음」으로 먼저 알려 주는데,
 * 그걸 믿으면 있는 공략·허브·프로필을 빈 값으로 보고 덮어쓰게 됨. 있는 문서는 지금까지와 똑같이 바로 옴.
 */
export function onConfirmedDoc(ref, onNext, onError) {
  let waiting = null;
  const stopWaiting = () => {
    waiting?.();
    waiting = null;
  };
  const stop = onSnapshot(ref, (snap) => {
    if (snap.exists() || !snap.metadata.fromCache) {
      stopWaiting();
      onNext(snap);
      return;
    }
    if (waiting) return;
    // 서버도 「없음」이면 내용이 그대로라 위 구독은 다시 안 울림 → 확인될 때까지만 따로 들음
    waiting = onSnapshot(ref, { includeMetadataChanges: true }, (s) => {
      if (s.exists() || s.metadata.fromCache) return;
      window.setTimeout(stopWaiting, 0);
      onNext(s);
    }, () => {});
  }, (err) => {
    stopWaiting();
    onError?.(err);
  });
  return () => {
    stop();
    stopWaiting();
  };
}
