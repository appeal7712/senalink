import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { lockBodyScroll, unlockBodyScroll } from '../lib/bodyScrollLock';
import { dismissOf } from '../utils/backdropDismiss';
import { useOverlayBack } from '../utils/overlayHistory';

/**
 * 모든 모달을 body에 올려, 뒤 페이지 블러가 같은 방식으로 걸리게 한다.
 * 바깥을 눌러 닫는 창(`backdropDismissProps`)은 뒤로 가기로도 닫힘. 여는 쪽에서 직접 `pushOverlay`를 부르는 창만 `ownBack`.
 */
export default function ModalScrim({ className = '', style, children, ownBack = false, ...rest }) {
  useOverlayBack(ownBack ? undefined : dismissOf(rest));
  useEffect(() => {
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, []);

  return createPortal(
    <div className={['modal-scrim', className].filter(Boolean).join(' ')} style={style} {...rest}>
      {children}
    </div>,
    document.body,
  );
}
