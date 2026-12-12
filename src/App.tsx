import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, doc, getDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  Globe,
  Headphones,
  Home,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ActionModals, type ActiveSheet } from './components/ActionModals';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AmbientBackdrop2D } from './components/AmbientBackdrop2D';
import { BuyView } from './components/BuyView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { MuktaEmblem } from './components/Illustrations';
import { OnboardingAuth } from './components/OnboardingAuth';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ProfileView } from './components/ProfileView';
import { WalletView } from './components/WalletView';
import { USDT_OFFERS } from './data/catalog';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { getT } from './i18n';
import {
  addPaymentMethod,
  adminAdjustUserBalance,
  adminDeleteNotification,
  adminDeletePackage,
  adminResolveReview,
  adminSavePackage,
  adminSeedDefaultPackages,
  adminSendNotification,
  adminSetUserStatus,
  cancelPendingDeposit,
  cancelPendingWithdraw,
  cancelUnpaidBuyOrder,
  claimDailyCheckIn,
  createDepositRequest,
  createWithdrawRequest,
  ensureUserProfile,
  openUsdtBuyOrder,
  removePaymentMethod,
  savePlatformConfig,
  sendSupportMessage,
  setDefaultPaymentMethod,
  submitBuyOrderProof,
  updateUserPreferences,
} from './services/walletService';
import {
  ADMIN_EMAIL,
  DEFAULT_PLATFORM_CONFIG,
  formatUsd,
  normalizePlatformConfig,
  type AppNotification,
  type AuthScreenMode,
  type BuyNetwork,
  type Language,
  type MainTab,
  type PaymentMethod,
  type PendingReview,
  type PlatformConfig,
  type PlatformPackage,
  type SupportMessage,
  type UsdtOffer,
  type UsdtOrder,
  type UserProfile,
  type WalletTransaction,
} from './types';

function readInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem('iep_lang');
    if (saved === 'en' || saved === 'bn') return saved;
  } catch {
    // ignore
  }
  return 'bn';
}

function readUrlReferralCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('ref') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
  } catch {
    return '';
  }
}

function readSavedReferralCode(): string {
  const fromUrl = readUrlReferralCode();
  if (fromUrl) return fromUrl;
  try {
    return (window.sessionStorage.getItem('iep_pending_ref') ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 20);
  } catch {
    return '';
  }
}

function savePendingReferralCode(code: string): void {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
  try {
    if (clean) {
      window.sessionStorage.setItem('iep_pending_ref', clean);
    } else {
      window.sessionStorage.removeItem('iep_pending_ref');
    }
  } catch {
    // ignore
  }
}

function EarningPayApp() {
  const [lang, setLang] = useState<Language>(readInitialLanguage);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [authMode, setAuthMode] = useState<AuthScreenMode>(() =>
    readUrlReferralCode() ? 'register' : 'onboarding'
  );
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [packages, setPackages] = useState<PlatformPackage[]>([]);
  const [broadcastNotifs, setBroadcastNotifs] = useState<AppNotification[]>([]);
  const [personalNotifs, setPersonalNotifs] = useState<AppNotification[]>([]);
  const [adminAllNotifs, setAdminAllNotifs] = useState<AppNotification[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [orders, setOrders] = useState<UsdtOrder[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [adminReviews, setAdminReviews] = useState<PendingReview[]>([]);
  const [teamCount, setTeamCount] = useState(0);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const pendingReferralRef = useRef<string>(readSavedReferralCode());
  const toastTimerRef = useRef<number | null>(null);

  const t = getT(lang);
  const isAdmin = Boolean(isEmailVerified && user?.email === ADMIN_EMAIL);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem('iep_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      const verified = Boolean(firebaseUser?.emailVerified);
      setIsEmailVerified(verified);
      setAuthReady(true);
      if (firebaseUser && !verified) {
        setAuthMode('verify_email');
      }
      if (!firebaseUser || !verified) {
        setProfile(null);
        setTransactions([]);
        setOrders([]);
        setPaymentMethods([]);
        setSupportMessages([]);
        setAdminReviews([]);
        setTeamCount(0);
      }
    });
    return unsubscribe;
  }, []);

  // Scoped Firestore listeners (strictly gated on verified email to match Firestore security rules)
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid || !user || !isEmailVerified) return;
    let cancelled = false;
    const unsubs: (() => void)[] = [];

    const bootstrap = async () => {
      try {
        await ensureUserProfile(user, lang, pendingReferralRef.current, '');
        pendingReferralRef.current = '';
        savePendingReferralCode('');
      } catch (err) {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
        return;
      }

      if (cancelled) return;

      unsubs.push(
        onSnapshot(
          doc(db, 'platformConfig', 'main'),
          (snap) => {
            if (snap.exists()) {
              setPlatformConfig(normalizePlatformConfig(snap.data() as Partial<PlatformConfig>));
            }
          },
          () => {
            // Keep default config cleanly if doc doesn't exist yet
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'packages'), limit(100)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as PlatformPackage)
              .sort((a, b) => a.sortOrder - b.sortOrder || a.amount - b.amount);
            setPackages(rows);
          },
          () => {
            // Fallback to built-in catalog
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), where('targetUserId', '==', 'ALL'), limit(25)),
          (snap) => setBroadcastNotifs(snap.docs.map((d) => d.data() as AppNotification)),
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), where('targetUserId', '==', uid), limit(25)),
          (snap) => setPersonalNotifs(snap.docs.map((d) => d.data() as AppNotification)),
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'users', uid),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as UserProfile;
              setProfile(data);
              if (data.language === 'bn' || data.language === 'en') {
                setLang(data.language);
              }
            }
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.GET, `users/${uid}`);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          }
        )
      );

      const txPath = `users/${uid}/transactions`;
      unsubs.push(
        onSnapshot(
          query(collection(db, txPath), where('userId', '==', uid), limit(50)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as WalletTransaction)
              .sort(
                (a, b) =>
                  (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now())
              );
            setTransactions(rows);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, txPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          }
        )
      );

      const ordersPath = `users/${uid}/orders`;
      unsubs.push(
        onSnapshot(
          query(collection(db, ordersPath), where('userId', '==', uid), limit(50)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as UsdtOrder)
              .sort(
                (a, b) =>
                  (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now())
              );
            setOrders(rows);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, ordersPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          }
        )
      );

      const pmPath = `users/${uid}/paymentMethods`;
      unsubs.push(
        onSnapshot(
          query(collection(db, pmPath), where('userId', '==', uid), limit(25)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as PaymentMethod)
              .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
            setPaymentMethods(rows);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, pmPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          }
        )
      );

      const supportPath = `users/${uid}/supportMessages`;
      unsubs.push(
        onSnapshot(
          query(collection(db, supportPath), where('userId', '==', uid), limit(60)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as SupportMessage)
              .sort(
                (a, b) =>
                  (a.createdAt?.toMillis() ?? Date.now()) - (b.createdAt?.toMillis() ?? Date.now())
              );
            setSupportMessages(rows);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, supportPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          }
        )
      );

      if (user.emailVerified && user.email === ADMIN_EMAIL) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'pendingReviews'), limit(80)),
            (snap) => {
              const rows = snap.docs
                .map((d) => d.data() as PendingReview)
                .sort(
                  (a, b) =>
                    (b.createdAt?.toMillis() ?? Date.now()) -
                    (a.createdAt?.toMillis() ?? Date.now())
                );
              setAdminReviews(rows);
            },
            (error) => {
              try {
                handleFirestoreError(error, OperationType.LIST, 'pendingReviews');
              } catch (wrapped) {
                setFatalError(wrapped as Error);
              }
            }
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'users'), limit(100)),
            (snap) => {
              const rows = snap.docs
                .map((d) => d.data() as UserProfile)
                .sort(
                  (a, b) =>
                    (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)
                );
              setAdminUsers(rows);
            },
            () => {}
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'notifications'), limit(60)),
            (snap) => {
              const rows = snap.docs
                .map((d) => d.data() as AppNotification)
                .sort(
                  (a, b) =>
                    (b.createdAt?.toMillis() ?? Date.now()) -
                    (a.createdAt?.toMillis() ?? Date.now())
                );
              setAdminAllNotifs(rows);
            },
            () => {}
          )
        );
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
      for (const unsub of unsubs) unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid, isEmailVerified]);

  // Referral team count lookup
  const referralCode = profile?.referralCode;
  useEffect(() => {
    if (!referralCode || !uid) return;
    let active = true;
    void getDoc(doc(db, 'referralDirectory', referralCode))
      .then((snap) => {
        if (active && snap.exists()) {
          const count = snap.data().memberCount;
          if (typeof count === 'number') setTeamCount(count);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, [referralCode, uid, sheet]);

  const unpaidOrder = useMemo(
    () => orders.find((o) => o.status === 'awaiting_payment') ?? null,
    [orders]
  );

  // Tick countdown clock ONLY when an unpaid order exists (no wasted background renders)
  useEffect(() => {
    if (!unpaidOrder) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [unpaidOrder]);

  if (fatalError) {
    throw fatalError;
  }

  const openOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'awaiting_payment' || o.status === 'submitted').length,
    [orders]
  );

  const pendingReviewCount = useMemo(
    () => transactions.filter((tx) => tx.status === 'pending').length,
    [transactions]
  );

  // Sync browser document title with live site name
  useEffect(() => {
    if (platformConfig.siteName) {
      document.title = platformConfig.siteName;
    }
  }, [platformConfig.siteName]);

  // Load read notification IDs from localStorage per user
  useEffect(() => {
    if (!uid) {
      setReadNotifIds([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`iep_read_ntf_${uid}`);
      setReadNotifIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setReadNotifIds([]);
    }
  }, [uid]);

  const userNotifications = useMemo(() => {
    const map = new Map<string, AppNotification>();
    for (const n of [...broadcastNotifs, ...personalNotifs]) {
      map.set(n.id, n);
    }
    return Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now())
    );
  }, [broadcastNotifs, personalNotifs]);

  const unreadNotifCount = useMemo(
    () => userNotifications.filter((n) => !readNotifIds.includes(n.id)).length,
    [userNotifications, readNotifIds]
  );

  const openNotifications = () => {
    setSheet({ type: 'notifications' });
    if (uid && userNotifications.length > 0) {
      const allIds = Array.from(new Set([...readNotifIds, ...userNotifications.map((n) => n.id)])).slice(-100);
      setReadNotifIds(allIds);
      try {
        window.localStorage.setItem(`iep_read_ntf_${uid}`, JSON.stringify(allIds));
      } catch {
        // ignore
      }
    }
  };

  const activeOffers = useMemo(
    () => (packages.length > 0 ? packages.filter((p) => p.enabled) : USDT_OFFERS),
    [packages]
  );

  const isSuspended = profile?.accountStatus === 'suspended';

  const guardActiveAccount = (action: () => void) => {
    if (isSuspended) {
      showToast(
        lang === 'bn'
          ? 'আপনার একাউন্ট বর্তমানে স্থগিত আছে। সাপোর্টে যোগাযোগ করুন।'
          : 'Your account is currently suspended. Please contact support.'
      );
      return;
    }
    action();
  };

  const adminPendingCount = useMemo(
    () => adminReviews.filter((r) => r.status === 'pending').length,
    [adminReviews]
  );

  const effectiveRate = platformConfig.usdtRate > 0 ? platformConfig.usdtRate : profile?.usdtRate ?? 0;
  const displayBrand = platformConfig.siteName || t.brand;

  const handleToggleLang = async () => {
    const next: Language = lang === 'bn' ? 'en' : 'bn';
    setLang(next);
    if (profile) {
      await updateUserPreferences(profile.uid, { language: next });
    }
  };

  const mapAuthError = (error: unknown): string => {
    const code = (error as { code?: string })?.code ?? '';
    switch (code) {
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return t.authErrorPopupClosed;
      case 'auth/email-already-in-use':
        return t.authErrorEmailInUse;
      case 'auth/invalid-email':
        return t.invalidEmailError;
      case 'auth/weak-password':
        return t.weakPasswordError;
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
        return t.authErrorInvalidCredential;
      case 'auth/user-not-found':
        return t.authErrorUserNotFound;
      case 'auth/too-many-requests':
        return t.authErrorTooManyRequests;
      case 'auth/operation-not-allowed':
        return t.authErrorEmailDisabled;
      default:
        return t.authErrorGeneric;
    }
  };

  const handleEmailRegister = async (email: string, password: string, refInput: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    const cleanRef = refInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    pendingReferralRef.current = cleanRef;
    savePendingReferralCode(cleanRef);
    try {
      auth.languageCode = lang;
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(cred.user);
      setIsEmailVerified(cred.user.emailVerified);
      setAuthMode('verify_email');
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (cred.user.emailVerified) {
        setIsEmailVerified(true);
        setActiveTab('home');
      } else {
        setIsEmailVerified(false);
        setAuthMode('verify_email');
      }
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleForgotPassword = async (email: string): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      auth.languageCode = lang;
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(t.resetEmailSent);
      return true;
    } catch (error) {
      setAuthError(mapAuthError(error));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    const current = auth.currentUser;
    if (!current) {
      setAuthMode('login');
      return;
    }
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      await current.reload();
      await current.getIdToken(true);
      if (current.emailVerified) {
        setUser(current);
        setIsEmailVerified(true);
        setActiveTab('home');
      } else {
        setAuthError(t.verificationNotYet);
      }
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleResendVerification = async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      auth.languageCode = lang;
      await sendEmailVerification(current);
      setAuthNotice(t.verificationResent);
      return true;
    } catch (error) {
      setAuthError(mapAuthError(error));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleCancelVerification = async () => {
    setAuthError(null);
    setAuthNotice(null);
    await signOut(auth);
    setIsEmailVerified(false);
    setAuthMode('register');
  };

  const handleGoogleAuth = async (refInput: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    const cleanRef = refInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    pendingReferralRef.current = cleanRef;
    savePendingReferralCode(cleanRef);
    try {
      await signInWithPopup(auth, googleProvider);
      setActiveTab('home');
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleCopyText = (value: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).then(() => showToast(t.copied));
    } else {
      showToast(t.copied);
    }
  };

  const handleRefresh = async () => {
    if (!profile || isRefreshing) return;
    setIsRefreshing(true);
    try {
      const snap = await getDoc(doc(db, 'users', profile.uid));
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      }
      showToast(t.refreshed);
    } finally {
      window.setTimeout(() => setIsRefreshing(false), 350);
    }
  };

  const handleSelectOffer = (offer: UsdtOffer) => {
    if (unpaidOrder) {
      showToast(t.openOrderExistsToast);
      setSheet({ type: 'order_payment', order: unpaidOrder });
      return;
    }
    setSheet({ type: 'confirm_order', offer });
  };

  const handleCreateBuyOrder = async (offer: UsdtOffer, network: BuyNetwork) => {
    if (!profile) return;
    const receiverAddress = platformConfig.channels[network];
    const created = await openUsdtBuyOrder(
      profile,
      offer,
      network,
      receiverAddress,
      platformConfig.orderExpiryMinutes,
      lang
    );
    showToast(t.orderOpenedToast);
    setSheet({ type: 'order_payment', order: created });
  };

  const handleSubmitOrderProof = async (
    order: UsdtOrder,
    network: BuyNetwork,
    senderAccount: string,
    txHash: string
  ) => {
    if (!profile) return;
    const receiverAddress = platformConfig.channels[network];
    await submitBuyOrderProof(profile, order, network, receiverAddress, senderAccount, txHash);
    showToast(t.proofSubmittedToast);
  };

  const handleCancelUnpaidOrder = async (order: UsdtOrder) => {
    if (!profile) return;
    await cancelUnpaidBuyOrder(profile.uid, order);
    showToast(t.orderCancelledToast);
  };

  const handleCancelPendingTx = async (tx: WalletTransaction) => {
    if (!profile) return;
    if (tx.type === 'deposit') {
      await cancelPendingDeposit(profile, tx);
      showToast(t.depositCancelledToast);
    } else if (tx.type === 'withdraw') {
      await cancelPendingWithdraw(profile, tx);
      showToast(t.withdrawCancelledToast);
    }
  };

  const handleLogout = async () => {
    setSheet(null);
    setIsAdminOpen(false);
    await signOut(auth);
    setAuthMode('login');
  };

  if (!authReady || (user && isEmailVerified && !profile)) {
    return (
      <div className="relative min-h-dvh flex flex-col items-center justify-center gap-4 p-6 overflow-hidden">
        <AmbientBackdrop2D />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <MuktaEmblem size={72} shape="rounded" animated className="iep-soft-bob shadow-xl" />
          <p className="text-sm font-bold text-[#3D5950]">{t.loadingText}</p>
        </div>
      </div>
    );
  }

  if (!user || !isEmailVerified || !profile) {
    return (
      <>
        <OnboardingAuth
          mode={user && !isEmailVerified ? 'verify_email' : authMode}
          onModeChange={(next) => {
            setAuthError(null);
            setAuthNotice(null);
            setAuthMode(next);
          }}
          lang={lang}
          onToggleLang={() => void handleToggleLang()}
          onEmailRegister={handleEmailRegister}
          onEmailLogin={handleEmailLogin}
          onForgotPassword={handleForgotPassword}
          onGoogleAuth={handleGoogleAuth}
          pendingEmail={user?.email ?? ''}
          onCheckEmailVerified={handleCheckEmailVerified}
          onResendVerification={handleResendVerification}
          onCancelVerification={handleCancelVerification}
          isSubmitting={isAuthSubmitting}
          authError={authError}
          authNotice={authNotice}
          onClearMessages={() => {
            setAuthError(null);
            setAuthNotice(null);
          }}
          onOpenGuestHelp={() => setSheet({ type: 'guest_help' })}
          onShowToast={showToast}
          initialReferralCode={pendingReferralRef.current}
        />
        <ActionModals
          sheet={sheet}
          onClose={() => setSheet(null)}
          lang={lang}
          profile={null}
          platformConfig={platformConfig}
          notifications={[]}
          orders={[]}
          paymentMethods={[]}
          supportMessages={[]}
          teamCount={0}
          nowMs={nowMs}
          onCopyText={handleCopyText}
          onSubmitDeposit={async () => {}}
          onCancelPendingTx={async () => {}}
          onSubmitWithdraw={async () => {}}
          onCreateBuyOrder={async () => {}}
          onSubmitOrderProof={async () => {}}
          onCancelUnpaidOrder={async () => {}}
          onAddPaymentMethod={async () => {}}
          onSetDefaultMethod={async () => {}}
          onDeleteMethod={async () => {}}
          onSendSupport={async () => {}}
          onClaimDaily={async () => {}}
          onSaveDisplayName={async () => {}}
          onOpenSheet={setSheet}
          onGoBuy={() => {}}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (platformConfig.maintenanceMode && !isAdmin) {
    return (
      <div className="relative min-h-dvh flex flex-col items-center justify-center p-6 text-center overflow-hidden">
        <AmbientBackdrop2D />
        <div className="relative z-10 iep-glass-card rounded-3xl p-8 max-w-sm w-full flex flex-col items-center">
          <MuktaEmblem
            size={70}
            shape="rounded"
            logoText={platformConfig.logoText}
            logoUrl={platformConfig.logoUrl}
            animated
          />
          <h1 className="mt-5 text-xl font-extrabold text-[#0B221D]">{displayBrand}</h1>
          <p className="mt-2 text-sm text-[#4B645C] leading-relaxed">
            {platformConfig.maintenanceMessage ||
              (lang === 'bn'
                ? 'সার্ভার আপডেট ও রক্ষণাবেক্ষণ চলছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
                : 'System maintenance is currently in progress. Please check back shortly.')}
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mt-6 min-h-[44px] rounded-xl bg-[#064C3F] px-5 text-xs font-bold text-white cursor-pointer"
          >
            {t.logout}
          </button>
        </div>
      </div>
    );
  }

  const pageTitleMap: Record<MainTab, string> = {
    home: t.navHome,
    buy: t.navBuy,
    wallet: t.navWallet,
    me: t.navMe,
  };

  const desktopNavItems: { key: MainTab; label: string; icon: typeof Home }[] = [
    { key: 'home', label: t.navHome, icon: Home },
    { key: 'buy', label: t.navBuy, icon: ShoppingBag },
    { key: 'wallet', label: t.navWallet, icon: Wallet },
    { key: 'me', label: t.navMe, icon: UserIcon },
  ];

  return (
    <div className="relative min-h-dvh text-[#0B221D] flex overflow-x-clip">
      <AmbientBackdrop2D />

      {/* Desktop Left Sidebar */}
      <aside className="relative z-20 hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh bg-white/82 backdrop-blur-xl border-r border-white/85 shadow-[8px_0_32px_-24px_rgba(4,46,38,0.25)] p-5 justify-between">
        <div>
          <div className="flex items-center gap-3 px-1 pb-5 border-b border-[#DCECE6]">
            <MuktaEmblem
              size={42}
              shape="rounded"
              logoText={platformConfig.logoText}
              logoUrl={platformConfig.logoUrl}
              animated
              className="shrink-0 shadow-xs"
            />
            <span className="font-display text-sm font-extrabold tracking-tight text-[#064C3F] leading-tight">
              {displayBrand}
            </span>
          </div>

          <nav className="mt-5 space-y-1.5" aria-label="Main navigation">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`relative w-full flex items-center gap-3 rounded-xl px-3.5 min-h-[46px] text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-[#365048] hover:bg-[#E4F2EC]/80 hover:text-[#0B221D]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopNavActive"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#053E34] to-[#0E7E66] shadow-[0_8px_18px_-10px_rgba(5,62,52,0.7)]"
                    />
                  )}
                  <Icon className="relative z-10 h-5 w-5 shrink-0" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <motion.button
            whileHover={{ y: -1.5 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => setSheet({ type: 'quick_hub' })}
            className="mt-5 w-full flex items-center gap-3 rounded-2xl bg-[#E3F2EC]/85 hover:bg-[#D6EBE3] border border-white p-3 text-left transition-colors cursor-pointer"
          >
            <MuktaEmblem
              size={36}
              shape="circle"
              logoText={platformConfig.logoText}
              logoUrl={platformConfig.logoUrl}
              className="shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0B221D] truncate">{t.quickHubTitle}</p>
              <p className="text-[11px] font-extrabold text-[#064C3F] tabular-nums">
                {formatUsd(profile.balance)} USD
              </p>
            </div>
          </motion.button>

          <PWAInstallButton
            lang={lang}
            variant="sidebar_card"
            brandName={displayBrand}
            logoText={platformConfig.logoText}
            logoUrl={platformConfig.logoUrl}
            onInstalledToast={showToast}
          />

          {isAdmin && (
            <motion.button
              whileHover={{ y: -1.5 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => setIsAdminOpen(true)}
              className="mt-2.5 w-full flex items-center justify-between rounded-xl bg-[#04241E] hover:bg-[#083B31] text-white px-3.5 min-h-[44px] text-xs font-bold transition-colors cursor-pointer shadow-sm"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#FDE08D]" />
                <span>{t.adminPanel}</span>
              </span>
              {adminPendingCount > 0 && (
                <span className="font-display text-[#FDE08D] tabular-nums">
                  {adminPendingCount}
                </span>
              )}
            </motion.button>
          )}
        </div>

        <div className="space-y-2 border-t border-[#EEF4F1] pt-4">
          <button
            type="button"
            onClick={() => void handleToggleLang()}
            className="w-full flex items-center justify-between rounded-xl px-3.5 min-h-[42px] text-xs font-bold text-[#415750] hover:bg-[#F3F8F6] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#0B6B53]" />
              <span>{t.language}</span>
            </span>
            <span className="text-[#0B6B53]">{t.langName}</span>
          </button>
          <button
            type="button"
            onClick={() => setSheet({ type: 'support' })}
            className="w-full flex items-center gap-2 rounded-xl px-3.5 min-h-[42px] text-xs font-bold text-[#415750] hover:bg-[#F3F8F6] transition-colors cursor-pointer"
          >
            <Headphones className="h-4 w-4 text-[#0B6B53]" />
            <span>{t.liveSupport}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Compact Sticky Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-[#E4F1EC]/76 backdrop-blur-xl border-b border-white/70">
          <div className="h-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
            <h1 className="text-xl font-extrabold text-[#0B221D] tracking-tight whitespace-nowrap truncate">
              {pageTitleMap[activeTab]}
            </h1>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="lg:hidden">
                <PWAInstallButton
                  lang={lang}
                  variant="header_icon"
                  brandName={displayBrand}
                  logoText={platformConfig.logoText}
                  logoUrl={platformConfig.logoUrl}
                  onInstalledToast={showToast}
                />
              </div>

              <div className="inline-flex min-h-[38px] items-center rounded-xl bg-white/90 border border-white shadow-[0_2px_8px_-4px_rgba(4,46,38,0.18)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleCopyText(profile.shortCode)}
                  className="px-2.5 h-[38px] text-xs font-bold text-[#143029] hover:bg-[#E4F2EC] tabular-nums whitespace-nowrap cursor-pointer"
                  title={t.copyCode}
                >
                  ...{profile.shortCode.slice(-3)}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  aria-label={t.refreshed}
                  className="px-2 h-[38px] text-[#064C3F] hover:bg-[#E4F2EC] cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <button
                type="button"
                onClick={openNotifications}
                aria-label={lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
                className="relative flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-white/90 border border-white text-[#0B221D] shadow-[0_2px_8px_-4px_rgba(4,46,38,0.18)] hover:bg-white transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#D92D20]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSheet({ type: 'support' })}
                aria-label={t.liveSupport}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-white/90 border border-white text-[#0B221D] shadow-[0_2px_8px_-4px_rgba(4,46,38,0.18)] hover:bg-white transition-colors cursor-pointer"
              >
                <Headphones className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Page Body */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-24 lg:py-7">
          {platformConfig.maintenanceMode && isAdmin && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-xs font-bold text-[#991B1B]">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'মেইনটেন্যান্স মোড চালু আছে (শুধু আপনি দেখতে পাচ্ছেন)'
                    : 'Maintenance mode is ON (visible only to admin)'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setIsAdminOpen(true)}
                className="underline whitespace-nowrap cursor-pointer"
              >
                {t.adminPanel}
              </button>
            </div>
          )}

          {isSuspended && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs font-bold text-[#991B1B]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'আপনার একাউন্ট সাময়িকভাবে স্থগিত করা হয়েছে। সহায়তার জন্য লাইভ সাপোর্টে যোগাযোগ করুন।'
                  : 'Your account is temporarily suspended. Please contact live support.'}
              </span>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.19, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'home' && (
                <HomeView
                  profile={profile}
                  platformConfig={platformConfig}
                  lang={lang}
                  unpaidOrder={unpaidOrder}
                  pendingReviewCount={pendingReviewCount}
                  nowMs={nowMs}
                  onGoBuy={() => setActiveTab('buy')}
                  onResumeUnpaidOrder={(order) => setSheet({ type: 'order_payment', order })}
                  onOpenRewards={() => setSheet({ type: 'rewards' })}
                  onOpenTeam={() => setSheet({ type: 'team' })}
                  onOpenWallet={() => setActiveTab('wallet')}
                  onOpenGuide={(topic) => setSheet({ type: 'guide', topic })}
                  onOpenDeposit={() => guardActiveAccount(() => setSheet({ type: 'deposit' }))}
                  onOpenWithdraw={() => guardActiveAccount(() => setSheet({ type: 'withdraw' }))}
                />
              )}

              {activeTab === 'buy' && (
                <BuyView
                  lang={lang}
                  usdtRate={effectiveRate}
                  offers={activeOffers}
                  unpaidOrder={unpaidOrder}
                  openOrderCount={openOrderCount}
                  nowMs={nowMs}
                  onSelectOffer={(offer) => guardActiveAccount(() => handleSelectOffer(offer))}
                  onResumeUnpaidOrder={(order) => setSheet({ type: 'order_payment', order })}
                  onOpenAllOrders={() => setSheet({ type: 'orders' })}
                />
              )}

              {activeTab === 'wallet' && (
                <WalletView
                  profile={profile}
                  usdtRate={effectiveRate}
                  lang={lang}
                  transactions={transactions}
                  orders={orders}
                  onOpenDeposit={() => guardActiveAccount(() => setSheet({ type: 'deposit' }))}
                  onOpenWithdraw={() => guardActiveAccount(() => setSheet({ type: 'withdraw' }))}
                  onInspectTx={(tx) => setSheet({ type: 'tx_detail', tx })}
                  onResumeOrder={(order) => setSheet({ type: 'order_payment', order })}
                />
              )}

              {activeTab === 'me' && (
                <ProfileView
                  profile={profile}
                  lang={lang}
                  brandName={displayBrand}
                  logoText={platformConfig.logoText}
                  logoUrl={platformConfig.logoUrl}
                  isAdmin={isAdmin}
                  adminPendingCount={adminPendingCount}
                  openOrderCount={openOrderCount}
                  savedMethodCount={paymentMethods.length}
                  teamCount={teamCount}
                  onToggleLang={() => void handleToggleLang()}
                  onOpenDeposit={() => guardActiveAccount(() => setSheet({ type: 'deposit' }))}
                  onOpenWithdraw={() => guardActiveAccount(() => setSheet({ type: 'withdraw' }))}
                  onOpenOrders={() => setSheet({ type: 'orders' })}
                  onOpenPaymentMethods={() => setSheet({ type: 'payment_methods' })}
                  onOpenSupport={() => setSheet({ type: 'support' })}
                  onOpenFaq={() => setSheet({ type: 'faq' })}
                  onOpenRewards={() => setSheet({ type: 'rewards' })}
                  onOpenTeam={() => setSheet({ type: 'team' })}
                  onOpenSettings={() => setSheet({ type: 'settings' })}
                  onOpenAdmin={() => setIsAdminOpen(true)}
                  onShowToast={showToast}
                  onLogout={() => void handleLogout()}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Fixed Bottom Navigation Bar with sliding indicator & animated center emblem */}
        <nav
          aria-label="Bottom navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/88 backdrop-blur-xl border-t border-white/95 shadow-[0_-8px_28px_-18px_rgba(4,46,38,0.28)] pb-safe"
        >
          <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
            {(
              [
                { key: 'home', label: t.navHome, icon: Home },
                { key: 'buy', label: t.navBuy, icon: ShoppingBag },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`relative flex flex-col items-center justify-center min-h-[48px] h-full gap-0.5 transition-colors cursor-pointer ${
                    active ? 'text-[#064C3F]' : 'text-[#5E7870]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobileNavIndicator"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute top-0 h-[3px] w-9 rounded-b-full bg-[#064C3F]"
                    />
                  )}
                  <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.9]'}`} />
                  <span className="text-[11px] font-bold leading-none mt-0.5 whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}

            <div className="flex items-center justify-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => setSheet({ type: 'quick_hub' })}
                aria-label={t.quickHubTitle}
                className="-mt-6 rounded-full p-1 bg-white shadow-[0_10px_24px_rgba(6,76,63,0.3)] ring-2 ring-[#F4C553]/40 cursor-pointer"
              >
                <MuktaEmblem
                  size={48}
                  shape="circle"
                  logoText={platformConfig.logoText}
                  logoUrl={platformConfig.logoUrl}
                  animated
                />
              </motion.button>
            </div>

            {(
              [
                { key: 'wallet', label: t.navWallet, icon: Wallet },
                { key: 'me', label: t.navMe, icon: UserIcon },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`relative flex flex-col items-center justify-center min-h-[48px] h-full gap-0.5 transition-colors cursor-pointer ${
                    active ? 'text-[#064C3F]' : 'text-[#5E7870]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobileNavIndicator"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute top-0 h-[3px] w-9 rounded-b-full bg-[#064C3F]"
                    />
                  )}
                  <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.9]'}`} />
                  <span className="text-[11px] font-bold leading-none mt-0.5 whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Interactive Sheets */}
      <ActionModals
        sheet={sheet}
        onClose={() => setSheet(null)}
        lang={lang}
        profile={profile}
        platformConfig={platformConfig}
        notifications={userNotifications}
        orders={orders}
        paymentMethods={paymentMethods}
        supportMessages={supportMessages}
        teamCount={teamCount}
        nowMs={nowMs}
        onCopyText={handleCopyText}
        onSubmitDeposit={async (amount, method, senderAccount, reference) => {
          await createDepositRequest(profile, amount, method, senderAccount, reference, lang);
          showToast(t.depositCreatedToast);
        }}
        onCancelPendingTx={handleCancelPendingTx}
        onSubmitWithdraw={async (amount, method, destination) => {
          await createWithdrawRequest(profile, amount, method, destination, lang);
          showToast(t.withdrawCreatedToast);
        }}
        onCreateBuyOrder={handleCreateBuyOrder}
        onSubmitOrderProof={handleSubmitOrderProof}
        onCancelUnpaidOrder={handleCancelUnpaidOrder}
        onAddPaymentMethod={async (input) => {
          await addPaymentMethod(profile.uid, input, paymentMethods);
          showToast(t.methodSavedToast);
        }}
        onSetDefaultMethod={async (id) => {
          await setDefaultPaymentMethod(profile.uid, id, paymentMethods);
        }}
        onDeleteMethod={async (id) => {
          await removePaymentMethod(profile.uid, id);
          showToast(t.methodDeletedToast);
        }}
        onSendSupport={async (text) => {
          await sendSupportMessage(profile.uid, text, t.supportAutoReply);
        }}
        onClaimDaily={async () => {
          await claimDailyCheckIn(profile, lang);
          showToast(t.dailyClaimedToast);
        }}
        onSaveDisplayName={async (displayName) => {
          await updateUserPreferences(profile.uid, { displayName });
          showToast(t.settingsSavedToast);
        }}
        onOpenSheet={setSheet}
        onGoBuy={() => setActiveTab('buy')}
      />

      {/* Full-Screen Admin Control Studio (strictly admin-only) */}
      {isAdmin && (
        <AdminPanelModal
          open={isAdminOpen}
          onClose={() => setIsAdminOpen(false)}
          lang={lang}
          adminEmail={user.email ?? ADMIN_EMAIL}
          reviews={adminReviews}
          users={adminUsers}
          packages={packages}
          notifications={adminAllNotifs}
          config={platformConfig}
          onCopyText={handleCopyText}
          onResolveReview={async (review, decision, adminNote) => {
            await adminResolveReview(review, decision, adminNote, platformConfig);
            showToast(decision === 'approved' ? t.approvedToast : t.rejectedToast);
          }}
          onAdjustUserBalance={async (target, direction, amount, reason) => {
            await adminAdjustUserBalance(target, direction, amount, reason);
            showToast(lang === 'bn' ? 'ইউজারের ব্যালেন্স আপডেট হয়েছে।' : 'User balance updated.');
          }}
          onSetUserStatus={async (targetUid, status) => {
            await adminSetUserStatus(targetUid, status);
            showToast(
              status === 'suspended'
                ? lang === 'bn'
                  ? 'ইউজার সাসপেন্ড করা হয়েছে।'
                  : 'User suspended.'
                : lang === 'bn'
                ? 'ইউজার পুনরায় সক্রিয় করা হয়েছে।'
                : 'User activated.'
            );
          }}
          onSavePackage={async (pkg) => {
            await adminSavePackage(pkg);
            showToast(lang === 'bn' ? 'প্যাকেজ সংরক্ষিত হয়েছে।' : 'Package saved.');
          }}
          onDeletePackage={async (pkgId) => {
            await adminDeletePackage(pkgId);
            showToast(lang === 'bn' ? 'প্যাকেজ মুছে ফেলা হয়েছে।' : 'Package deleted.');
          }}
          onSeedDefaultPackages={async () => {
            await adminSeedDefaultPackages(USDT_OFFERS);
            showToast(lang === 'bn' ? 'ডিফল্ট প্যাকেজ লোড হয়েছে।' : 'Default packages loaded.');
          }}
          onSaveConfig={async (next) => {
            await savePlatformConfig(next);
            showToast(t.configSavedToast);
          }}
          onSendNotification={async (input) => {
            await adminSendNotification(input);
            showToast(lang === 'bn' ? 'নোটিফিকেশন পাঠানো হয়েছে।' : 'Notification sent.');
          }}
          onDeleteNotification={async (notifId) => {
            await adminDeleteNotification(notifId);
            showToast(lang === 'bn' ? 'নোটিফিকেশন মুছে ফেলা হয়েছে।' : 'Notification deleted.');
          }}
        />
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] rounded-xl bg-[#10231D] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg text-center"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
      <OfflineIndicator lang={lang} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary lang={readInitialLanguage()}>
      <EarningPayApp />
    </ErrorBoundary>
  );
}
