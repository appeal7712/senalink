import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { COL } from '../config/firestorePaths';
import { onConfirmedDoc } from '../lib/confirmedDoc';

const UserProfileContext = createContext(null);

export function useUserProfile() {
  const ctx = useContext(UserProfileContext);
  if (!ctx) throw new Error('useUserProfile must be used within UserProfileProvider');
  return ctx;
}

const EMPTY_PROFILE = {
  nickname: '',
  photoURL: null,
  totalwarTier: 'normal',
  arenaTier: 'bronze',
  destructionScore: 0,
  /** 게임 계정 「전투력」총합 — 본인 입력, 공개 프로필 표시 */
  combatPower: 0,
  hubId: null,
};

export function UserProfileProvider({ children }) {
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [profileReady, setProfileReady] = useState(false);
  /** 프로필을 실제로 읽은 계정. 못 읽은 채로 닉네임 창·마이페이지가 열리면 빈 값으로 덮어쓰게 되므로 이게 맞을 때만 엶 */
  const [confirmedUid, setConfirmedUid] = useState(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setAuthUser(user || null);
      setAuthReady(true);
      if (!user) {
        setConfirmedUid(null);
        setProfile(EMPTY_PROFILE);
        setProfileReady(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!authUser?.uid) return;
    setProfileReady(false);
    const unsub = onConfirmedDoc(
      doc(db, COL.USERS, authUser.uid),
      (snap) => {
        setConfirmedUid(authUser.uid);
        if (snap.exists()) {
          setProfile({ ...EMPTY_PROFILE, ...snap.data() });
        } else {
          setProfile(EMPTY_PROFILE);
        }
        setProfileReady(true);
      },
      () => setProfileReady(true),
    );
    return unsub;
  }, [authUser?.uid]);

  const saveProfile = useCallback(async (fields) => {
    if (!authUser?.uid) throw new Error('로그인이 필요합니다.');
    const data = { ...fields, updatedAt: new Date().toISOString() };
    await setDoc(doc(db, COL.USERS, authUser.uid), data, { merge: true });
  }, [authUser?.uid]);

  const value = useMemo(() => ({
    authUser,
    authReady,
    profile,
    profileReady,
    profileConfirmed: Boolean(authUser?.uid) && confirmedUid === authUser.uid,
    saveProfile,
  }), [authUser, authReady, profile, profileReady, confirmedUid, saveProfile]);

  return (
    <UserProfileContext.Provider value={value}>
      {children}
    </UserProfileContext.Provider>
  );
}
