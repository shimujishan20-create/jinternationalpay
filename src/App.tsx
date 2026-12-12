import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Globe,
  Headphones,
  Home,
  RefreshCw,
  ShoppingBag,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ActionModals, type ActiveSheet } from './components/ActionModals';
import { AdminAccessGate } from './components/AdminAccessGate';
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
import { getT } from './i18n';
import { ApiError } from './services/apiClient';
import {
  addPaymentMethod,
  adminAdjustUserBalance,
  adminChangeVaultCredentials,
  adminDeleteNotification,
  adminDeletePackage,
  adminDeleteReward,
  adminGrantAccess,
  adminLoginVault,
  adminLogoutVault,
  adminResolveReview,
  adminRevokeAccess,
  adminSavePackage,
  adminSaveReward,
  adminSeedDefaultPackages,
  adminSendNotification,
  adminSetUserStatus,
  adminSetupVault,
  adminVerifyUserEmail,
  cancelPendingDeposit,
  cancelPendingWithdraw,
  cancelUnpaidBuyOrder,
  claimDailyCheckIn,
  claimReward,
  confirmPasswordReset,
  createDepositRequest,
  createWithdrawRequest,
  fetchAdminAuthStatus,
  fetchAdminBootstrap,
  fetchCurrentUser,
  fetchPublicConfig,
  fetchUserBootstrap,
  loginWithEmail,
  logoutUser,
  openUsdtBuyOrder,
  registerWithEmail,
  removePaymentMethod,
  requestPasswordReset,
  resendVerificationCode,
  savePlatformConfig,
  sendSupportMessage,
  setDefaultPaymentMethod,
  submitBuyOrderProof,
  updateUserPreferences,
  verifyEmailWithCode,
} from './services/walletService';
import {
  DEFAULT_PLATFORM_CONFIG,
  formatUsd,
  getTodayIsoDate,
  type AdminMemberRecord,
  type AdminVaultRecord,
  type AppNotification,
  type AuthScreenMode,
  type AuthUser,
  type BuyNetwork,
  type Language,
  type MainTab,
  type PaymentMethod,
  type PendingReview,
  type PlatformConfig,
  type PlatformPackage,
  type PlatformReward,
  type RewardClaimSummary,
  type SupportMessage,
  type TeamMember,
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

function isAdminPathNow(): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  return (
    cleanPath === '/admin' ||
    window.location.hash.toLowerCase() === '#admin' ||
    new URLSearchParams(window.location.search).get('panel') === 'admin'
  );
}

function EarningPayApp() {
  const [lang, setLang] = useState<Language>(readInitialLanguage);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminPathNow());

  // User auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authMode, setAuthMode] = useState<AuthScreenMode>(() =>
    readUrlReferralCode() ? 'register' : 'onboarding'
  );
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [previewOtpCode, setPreviewOtpCode] = useState<string | null>(null);
  const [showVerifySuccess, setShowVerifySuccess] = useState(false);
  const pendingVerifiedUserRef = useRef<AuthUser | null>(null);

  // User workspace data
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [packages, setPackages] = useState<PlatformPackage[]>([]);
  const [userNotifications, setUserNotifications] = useState<AppNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [orders, setOrders] = useState<UsdtOrder[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [rewards, setRewards] = useState<PlatformReward[]>([]);
  const [rewardClaims, setRewardClaims] = useState<Record<string, RewardClaimSummary>>({});
  const [completedOrderCount, setCompletedOrderCount] = useState(0);
  const [teamCount, setTeamCount] = useState(0);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  // Standalone /admin state
  const [adminStatusLoaded, setAdminStatusLoaded] = useState(false);
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [adminCurrentUid, setAdminCurrentUid] = useState('vault_owner');
  const [adminActorLabel, setAdminActorLabel] = useState('');
  const [adminVault, setAdminVault] = useState<AdminVaultRecord | null>(null);
  const [adminMembers, setAdminMembers] = useState<AdminMemberRecord[]>([]);
  const [adminReviews, setAdminReviews] = useState<PendingReview[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminPackages, setAdminPackages] = useState<PlatformPackage[]>([]);
  const [adminRewards, setAdminRewards] = useState<PlatformReward[]>([]);
  const [adminAllNotifs, setAdminAllNotifs] = useState<AppNotification[]>([]);
  const [adminConfig, setAdminConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const initialReferralRef = useRef<string>(readUrlReferralCode());
  const toastTimerRef = useRef<number | null>(null);
  const adminBusyCountRef = useRef(0);

  const t = getT(lang);

  const runAdminMutation = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    adminBusyCountRef.current += 1;
    try {
      return await fn();
    } finally {
      adminBusyCountRef.current = Math.max(0, adminBusyCountRef.current - 1);
    }
  }, []);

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

  // Listen to browser navigation for /admin
  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(isAdminPathNow());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  // Load public branding info on mount (works on both / and /admin)
  useEffect(() => {
    void fetchPublicConfig()
      .then((pub) => {
        setPlatformConfig((prev) => ({
          ...prev,
          siteName: pub.siteName || prev.siteName,
          logoText: pub.logoText || prev.logoText,
          logoUrl: pub.logoUrl ?? prev.logoUrl,
          maintenanceMode: pub.maintenanceMode,
          maintenanceMessage: pub.maintenanceMessage,
          supportUrl: pub.supportUrl,
          welcomeBonus: pub.welcomeBonus,
          dailyCheckInBonus: pub.dailyCheckInBonus,
        }));
      })
      .catch(() => {});
  }, []);

  // Load current user session
  const loadUserBootstrap = useCallback(async () => {
    const data = await fetchUserBootstrap();
    setProfile(data.profile);
    setPlatformConfig(data.platformConfig);
    setPackages(data.packages);
    setTransactions(data.transactions);
    setOrders(data.orders);
    setPaymentMethods(data.paymentMethods);
    setSupportMessages(data.supportMessages);
    setUserNotifications(data.notifications);
    setRewards(data.rewards);
    setRewardClaims(data.rewardClaims);
    setCompletedOrderCount(data.completedOrderCount);
    setTeamCount(data.teamCount);
    setTeamMembers(data.teamMembers);
    if (data.profile.language === 'bn' || data.profile.language === 'en') {
      setLang(data.profile.language);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchCurrentUser()
      .then(async (current) => {
        if (!active) return;
        setUser(current);
        if (current && !current.emailVerified) {
          setAuthMode('verify_email');
          if (!isAdminPathNow()) {
            try {
              const resend = await resendVerificationCode();
              if (active && resend.previewCode) {
                setPreviewOtpCode(resend.previewCode);
              }
            } catch {
              // Ignore rate-limit or transient errors on reload
            }
          }
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load & gently poll user wallet data when verified on user panel
  useEffect(() => {
    if (!authReady || !user?.emailVerified || isAdminRoute) {
      if (!user?.emailVerified) {
        setProfile(null);
        setTransactions([]);
        setOrders([]);
        setPaymentMethods([]);
        setSupportMessages([]);
        setUserNotifications([]);
        setRewards([]);
        setRewardClaims({});
        setCompletedOrderCount(0);
        setTeamCount(0);
      }
      return;
    }
    let cancelled = false;
    const sync = () => {
      void loadUserBootstrap().catch(async (err) => {
        if (!cancelled && err instanceof ApiError && err.status === 401) {
          const verifiedUser = await fetchCurrentUser().catch(() => null);
          if (!cancelled && !verifiedUser) {
            setUser(null);
            setProfile(null);
          }
        }
      });
    };
    sync();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') sync();
    }, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [authReady, user?.uid, user?.emailVerified, isAdminRoute, loadUserBootstrap]);

  // Standalone /admin auth status & bootstrap loader
  const loadAdminBootstrap = useCallback(async () => {
    const data = await fetchAdminBootstrap();
    setAdminCurrentUid(data.currentUid);
    setAdminActorLabel(data.adminEmail);
    setAdminVault(data.adminVault);
    setAdminMembers(data.adminMembers);
    setAdminReviews(data.reviews);
    setAdminUsers(data.users);
    setAdminPackages(data.packages);
    setAdminRewards(data.rewards);
    setAdminAllNotifs(data.notifications);
    setAdminConfig(data.config);
    setPlatformConfig(data.config);
    setAdminNeedsSetup(false);
    setAdminAuthenticated(true);
  }, []);

  useEffect(() => {
    if (!isAdminRoute) return;
    let cancelled = false;
    setAdminStatusLoaded(false);
    void fetchAdminAuthStatus()
      .then(async (status) => {
        if (cancelled) return;
        setAdminNeedsSetup(status.needsSetup);
        setAdminAuthenticated(status.authenticated);
        setAdminActorLabel(status.actorLabel);
        setAdminVault(
          status.needsSetup
            ? null
            : status.vault ?? {
                username: '',
                updatedBy: '',
                updatedAt: null,
                envManaged: status.envManaged,
              }
        );
        if (status.authenticated) {
          await loadAdminBootstrap();
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAdminStatusLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdminRoute, loadAdminBootstrap]);

  // Gentle auto-refresh for admin panel when idle & open
  useEffect(() => {
    if (!isAdminRoute || !adminAuthenticated) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || adminBusyCountRef.current > 0) {
        return;
      }
      void loadAdminBootstrap().catch(async (err) => {
        if (err instanceof ApiError && err.status === 401) {
          const status = await fetchAdminAuthStatus().catch(() => null);
          if (status && !status.authenticated) {
            setAdminAuthenticated(false);
          }
        }
      });
    }, 8000);
    return () => window.clearInterval(id);
  }, [isAdminRoute, adminAuthenticated, loadAdminBootstrap]);

  const handleExitAdminRoute = () => {
    setIsAdminRoute(false);
    if (typeof window !== 'undefined' && isAdminPathNow()) {
      window.history.pushState({}, document.title, '/');
    }
  };

  const unpaidOrder = useMemo(
    () => orders.find((o) => o.status === 'awaiting_payment') ?? null,
    [orders]
  );

  useEffect(() => {
    if (!unpaidOrder) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [unpaidOrder]);

  const openOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'awaiting_payment' || o.status === 'submitted').length,
    [orders]
  );

  const pendingReviewCount = useMemo(
    () => transactions.filter((tx) => tx.status === 'pending').length,
    [transactions]
  );

  useEffect(() => {
    if (platformConfig.siteName) {
      document.title = platformConfig.siteName;
    }
  }, [platformConfig.siteName]);

  const uid = user?.uid;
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

  const unreadNotifCount = useMemo(
    () => userNotifications.filter((n) => !readNotifIds.includes(n.id)).length,
    [userNotifications, readNotifIds]
  );

  const openNotifications = () => {
    setSheet({ type: 'notifications' });
    if (uid && userNotifications.length > 0) {
      const allIds = Array.from(
        new Set([...readNotifIds, ...userNotifications.map((n) => n.id)])
      ).slice(-100);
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

  const availableRewardCount = useMemo(() => {
    if (!profile) return 0;
    const today = getTodayIsoDate();
    let count = profile.dailyCheckInDate !== today && platformConfig.dailyCheckInBonus > 0 ? 1 : 0;
    for (const r of rewards) {
      if (!r.enabled) continue;
      const claim = rewardClaims[r.id];
      const alreadyClaimed =
        (r.frequency === 'once' && (claim?.claimCount ?? 0) > 0) ||
        (r.frequency === 'daily' && claim?.lastClaimedDate === today);
      if (alreadyClaimed) continue;
      if (
        (r.minDepositRequired <= 0 || profile.totalDeposit >= r.minDepositRequired) &&
        (r.minOrdersRequired <= 0 || completedOrderCount >= r.minOrdersRequired) &&
        (!r.minReferralsRequired || teamCount >= r.minReferralsRequired)
      ) {
        count += 1;
      }
    }
    return count;
  }, [profile, platformConfig.dailyCheckInBonus, rewards, rewardClaims, completedOrderCount, teamCount]);

  const isSuspended = profile?.accountStatus === 'suspended';
  const effectiveRate = platformConfig.usdtRate > 0 ? platformConfig.usdtRate : profile?.usdtRate ?? 0;
  const displayBrand = platformConfig.siteName || t.brand;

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

  const mapApiError = (error: unknown): string => {
    const code = error instanceof ApiError ? error.code : '';
    switch (code) {
      case 'EMAIL_IN_USE':
        return t.authErrorEmailInUse;
      case 'INVALID_EMAIL':
        return t.invalidEmailError;
      case 'WEAK_PASSWORD':
        return t.weakPasswordError;
      case 'INVALID_CREDENTIALS':
        return t.authErrorInvalidCredential;
      case 'INVALID_OTP':
      case 'OTP_EXPIRED':
        return t.invalidVerifyCodeError;
      case 'TOO_MANY_REQUESTS':
        return t.authErrorTooManyRequests;
      case 'EMAIL_SERVICE_UNAVAILABLE':
        return t.authErrorEmailDisabled;
      case 'INSUFFICIENT_BALANCE':
        return t.insufficientBalance;
      case 'OPEN_ORDER_EXISTS':
        return t.openOrderExistsToast;
      default:
        return t.authErrorGeneric;
    }
  };

  const handleToggleLang = async () => {
    const next: Language = lang === 'bn' ? 'en' : 'bn';
    setLang(next);
    if (profile) {
      await updateUserPreferences({ language: next }).catch(() => {});
    }
  };

  const handleEmailRegister = async (email: string, password: string, refInput: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      const res = await registerWithEmail(email, password, refInput, lang);
      setUser(res.user);
      setPreviewOtpCode(res.previewCode ?? null);
      setAuthMode('verify_email');
    } catch (error) {
      setAuthError(mapApiError(error));
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      const res = await loginWithEmail(email, password);
      setUser(res.user);
      if (res.user.emailVerified) {
        setPreviewOtpCode(null);
        setActiveTab('home');
      } else {
        setPreviewOtpCode(res.previewCode ?? null);
        setAuthMode('verify_email');
      }
    } catch (error) {
      setAuthError(mapApiError(error));
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleVerifyEmailCode = async (code: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      const res = await verifyEmailWithCode(code);
      if (res.verified) {
        pendingVerifiedUserRef.current = res.user;
        setPreviewOtpCode(null);
        setShowVerifySuccess(true);
      }
    } catch (error) {
      setAuthError(mapApiError(error));
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleConfirmVerifySuccess = () => {
    setShowVerifySuccess(false);
    if (pendingVerifiedUserRef.current) {
      setUser(pendingVerifiedUserRef.current);
      pendingVerifiedUserRef.current = null;
      setActiveTab('home');
    } else {
      setAuthMode('login');
    }
  };

  const handleResendVerification = async (): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      const res = await resendVerificationCode();
      setPreviewOtpCode(res.previewCode ?? null);
      setAuthNotice(t.verificationResent);
      return true;
    } catch (error) {
      setAuthError(mapApiError(error));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleCancelVerification = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setPreviewOtpCode(null);
    setShowVerifySuccess(false);
    pendingVerifiedUserRef.current = null;
    await logoutUser().catch(() => {});
    setUser(null);
    setAuthMode('register');
  };

  const handleRequestPasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; previewCode?: string }> => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      return { ok: res.ok, previewCode: res.previewCode };
    } catch (error) {
      setAuthError(mapApiError(error));
      return { ok: false };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleConfirmPasswordReset = async (
    email: string,
    code: string,
    newPassword: string
  ): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthSubmitting(true);
    try {
      await confirmPasswordReset(email, code, newPassword);
      setAuthNotice(
        lang === 'bn'
          ? 'পাসওয়ার্ড পরিবর্তন সফল হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Password updated successfully. Please log in with your new password.'
      );
      return true;
    } catch (error) {
      setAuthError(mapApiError(error));
      return false;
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
      await loadUserBootstrap();
      showToast(t.refreshed);
    } finally {
      window.setTimeout(() => setIsRefreshing(false), 300);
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
    const created = await openUsdtBuyOrder(offer, network, lang);
    await loadUserBootstrap();
    showToast(t.orderOpenedToast);
    setSheet({ type: 'order_payment', order: created });
  };

  const handleSubmitOrderProof = async (
    order: UsdtOrder,
    network: BuyNetwork,
    senderAccount: string,
    txHash: string
  ) => {
    await submitBuyOrderProof(order.id, network, senderAccount, txHash);
    await loadUserBootstrap();
    showToast(t.proofSubmittedToast);
  };

  const handleCancelUnpaidOrder = async (order: UsdtOrder) => {
    await cancelUnpaidBuyOrder(order.id);
    await loadUserBootstrap();
    showToast(t.orderCancelledToast);
  };

  const handleCancelPendingTx = async (tx: WalletTransaction) => {
    if (tx.type === 'deposit') {
      await cancelPendingDeposit(tx.id);
      await loadUserBootstrap();
      showToast(t.depositCancelledToast);
    } else if (tx.type === 'withdraw') {
      await cancelPendingWithdraw(tx.id);
      await loadUserBootstrap();
      showToast(t.withdrawCancelledToast);
    }
  };

  const handleLogout = async () => {
    setSheet(null);
    await logoutUser().catch(() => {});
    setUser(null);
    setProfile(null);
    setAuthMode('login');
  };

  // ---- Dedicated Standalone /admin Route (completely separate from user panel) ----
  if (isAdminRoute) {
    return (
      <div className="relative min-h-dvh overflow-hidden">
        <AmbientBackdrop2D />
        {!adminAuthenticated ? (
          <AdminAccessGate
            open
            onClose={handleExitAdminRoute}
            lang={lang}
            brandName={displayBrand}
            logoText={platformConfig.logoText}
            logoUrl={platformConfig.logoUrl}
            adminEmail={
              lang === 'bn'
                ? 'সুরক্ষিত অ্যাডমিন পোর্টাল (/admin)'
                : 'Protected Admin Portal (/admin)'
            }
            vault={adminNeedsSetup ? null : adminVault}
            vaultLoaded={adminStatusLoaded}
            onSetupVault={async (username, password) => {
              await adminSetupVault(username, password);
              await loadAdminBootstrap();
              showToast(
                lang === 'bn'
                  ? 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সংরক্ষিত হয়েছে।'
                  : 'Admin credentials saved.'
              );
            }}
            onVerifyVault={async (username, password) => {
              const ok = await adminLoginVault(username, password);
              if (ok) {
                await loadAdminBootstrap();
              }
              return ok;
            }}
            onUnlocked={() => setAdminAuthenticated(true)}
          />
        ) : (
          <AdminPanelModal
            open
            onClose={handleExitAdminRoute}
            onLockPanel={async () => {
              try {
                await adminLogoutVault();
              } catch {
                // Ensure UI locks even if network request fails
              } finally {
                setAdminAuthenticated(false);
                setAdminActorLabel('');
                showToast(
                  lang === 'bn' ? 'অ্যাডমিন প্যানেল লক করা হয়েছে।' : 'Admin panel locked.'
                );
              }
            }}
            onSessionExpired={() => {
              setAdminAuthenticated(false);
              setAdminActorLabel('');
              showToast(
                lang === 'bn'
                  ? 'অ্যাডমিন সেশন শেষ হয়ে গেছে। আবার আনলক করুন।'
                  : 'Admin session expired. Please sign in again.'
              );
            }}
            lang={lang}
            currentUid={adminCurrentUid}
            adminEmail={adminActorLabel || 'admin'}
            adminVault={adminVault}
            adminMembers={adminMembers}
            reviews={adminReviews}
            users={adminUsers}
            packages={adminPackages}
            rewards={adminRewards}
            notifications={adminAllNotifs}
            config={adminConfig}
            onCopyText={handleCopyText}
            onResolveReview={async (review, decision, adminNote) => {
              await runAdminMutation(async () => {
                await adminResolveReview(review.id, decision, adminNote);
                await loadAdminBootstrap();
              });
              showToast(decision === 'approved' ? t.approvedToast : t.rejectedToast);
            }}
            onAdjustUserBalance={async (target, direction, amount, reason) => {
              await runAdminMutation(async () => {
                await adminAdjustUserBalance(target.uid, direction, amount, reason);
                await loadAdminBootstrap();
              });
              showToast(
                lang === 'bn' ? 'ইউজারের ব্যালেন্স আপডেট হয়েছে।' : 'User balance updated.'
              );
            }}
            onSetUserStatus={async (targetUid, status) => {
              await runAdminMutation(async () => {
                await adminSetUserStatus(targetUid, status);
                await loadAdminBootstrap();
              });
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
            onVerifyUserEmail={async (targetUid) => {
              await runAdminMutation(async () => {
                await adminVerifyUserEmail(targetUid);
                await loadAdminBootstrap();
              });
              showToast(
                lang === 'bn'
                  ? 'ইউজারের ইমেইল ভেরিফাই সম্পন্ন হয়েছে।'
                  : 'User email verified successfully.'
              );
            }}
            onSavePackage={async (pkg) => {
              await runAdminMutation(async () => {
                await adminSavePackage(pkg);
                await loadAdminBootstrap();
              });
              showToast(lang === 'bn' ? 'প্যাকেজ সংরক্ষিত হয়েছে।' : 'Package saved.');
            }}
            onDeletePackage={async (pkgId) => {
              await runAdminMutation(async () => {
                await adminDeletePackage(pkgId);
                await loadAdminBootstrap();
              });
              showToast(lang === 'bn' ? 'প্যাকেজ মুছে ফেলা হয়েছে।' : 'Package deleted.');
            }}
            onSeedDefaultPackages={async () => {
              await runAdminMutation(async () => {
                await adminSeedDefaultPackages();
                await loadAdminBootstrap();
              });
              showToast(lang === 'bn' ? 'ডিফল্ট প্যাকেজ লোড হয়েছে।' : 'Default packages loaded.');
            }}
            onSaveReward={async (reward) => {
              await runAdminMutation(async () => {
                await adminSaveReward(reward);
                await loadAdminBootstrap();
              });
              showToast(lang === 'bn' ? 'পুরস্কার সংরক্ষিত হয়েছে।' : 'Reward saved.');
            }}
            onDeleteReward={async (rewardId) => {
              await runAdminMutation(async () => {
                await adminDeleteReward(rewardId);
                await loadAdminBootstrap();
              });
              showToast(lang === 'bn' ? 'পুরস্কার মুছে ফেলা হয়েছে।' : 'Reward deleted.');
            }}
            onSaveConfig={async (next) => {
              await runAdminMutation(async () => {
                await savePlatformConfig(next);
                await loadAdminBootstrap();
              });
              showToast(t.configSavedToast);
            }}
            onSendNotification={async (input) => {
              await runAdminMutation(async () => {
                await adminSendNotification(input);
                await loadAdminBootstrap();
              });
              showToast(lang === 'bn' ? 'নোটিফিকেশন পাঠানো হয়েছে।' : 'Notification sent.');
            }}
            onDeleteNotification={async (notifId) => {
              await runAdminMutation(async () => {
                await adminDeleteNotification(notifId);
                await loadAdminBootstrap();
              });
              showToast(lang === 'bn' ? 'নোটিফিকেশন মুছে ফেলা হয়েছে।' : 'Notification deleted.');
            }}
            onUpdateVaultCredentials={async (currentPassword, newUsername, newPassword) => {
              return runAdminMutation(async () => {
                const ok = await adminChangeVaultCredentials(
                  currentPassword,
                  newUsername,
                  newPassword
                );
                if (ok) {
                  await loadAdminBootstrap();
                  showToast(
                    lang === 'bn'
                      ? 'অ্যাডমিন পাসওয়ার্ড আপডেট হয়েছে।'
                      : 'Admin credentials updated.'
                  );
                }
                return ok;
              });
            }}
            onGrantAdminAccess={async (target) => {
              await runAdminMutation(async () => {
                await adminGrantAccess(target.uid);
                await loadAdminBootstrap();
              });
              showToast(
                lang === 'bn'
                  ? `${target.email}-কে অ্যাডমিন অ্যাক্সেস দেওয়া হয়েছে।`
                  : `Admin access granted to ${target.email}.`
              );
            }}
            onRevokeAdminAccess={async (targetUid) => {
              await runAdminMutation(async () => {
                await adminRevokeAccess(targetUid);
                await loadAdminBootstrap();
              });
              showToast(
                lang === 'bn' ? 'অ্যাডমিন অ্যাক্সেস সরিয়ে নেওয়া হয়েছে।' : 'Admin access removed.'
              );
            }}
          />
        )}

        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.18 }}
              role="status"
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] rounded-xl bg-[#10231D] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg text-center"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ---- Loading Splash ----
  if (!authReady || (user?.emailVerified && !showVerifySuccess && !profile)) {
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

  // ---- Guest / Unverified Onboarding & Auth Screens ----
  if (!user || !user.emailVerified || showVerifySuccess || !profile) {
    return (
      <>
        <OnboardingAuth
          mode={showVerifySuccess || (user && !user.emailVerified) ? 'verify_email' : authMode}
          onModeChange={(next) => {
            setAuthError(null);
            setAuthNotice(null);
            setAuthMode(next);
          }}
          lang={lang}
          onToggleLang={() => void handleToggleLang()}
          onEmailRegister={handleEmailRegister}
          onEmailLogin={handleEmailLogin}
          onRequestPasswordReset={handleRequestPasswordReset}
          onConfirmPasswordReset={handleConfirmPasswordReset}
          pendingEmail={user?.email ?? pendingVerifiedUserRef.current?.email ?? ''}
          previewOtpCode={previewOtpCode}
          onVerifyEmailCode={handleVerifyEmailCode}
          onResendVerification={handleResendVerification}
          onCancelVerification={handleCancelVerification}
          showVerifySuccess={showVerifySuccess}
          onConfirmVerifySuccess={handleConfirmVerifySuccess}
          isSubmitting={isAuthSubmitting}
          authError={authError}
          authNotice={authNotice}
          onClearMessages={() => {
            setAuthError(null);
            setAuthNotice(null);
          }}
          onOpenGuestHelp={() => setSheet({ type: 'guest_help' })}
          onShowToast={showToast}
          initialReferralCode={initialReferralRef.current}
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
          rewards={[]}
          rewardClaims={{}}
          completedOrderCount={0}
          teamCount={0}
          teamMembers={[]}
          nowMs={nowMs}
          onCopyText={handleCopyText}
          onShowToast={showToast}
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
          onClaimReward={async () => {}}
          onSaveDisplayName={async () => {}}
          onOpenSheet={setSheet}
          onGoBuy={() => {}}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  // ---- Maintenance Gate ----
  if (platformConfig.maintenanceMode && !user.isAdmin) {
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

  // ---- Main User Wallet Shell (zero Admin Panel buttons) ----
  return (
    <div className="relative min-h-dvh text-[#0B221D] flex overflow-x-clip">
      <AmbientBackdrop2D />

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

      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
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

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-24 lg:py-7">
          {platformConfig.maintenanceMode && user.isAdmin && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-xs font-bold text-[#991B1B]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'মেইনটেন্যান্স মোড চালু আছে (সাধারণ ইউজারদের জন্য বন্ধ)'
                  : 'Maintenance mode is ON (hidden from regular users)'}
              </span>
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
                  profile={profile}
                  platformConfig={platformConfig}
                  offers={activeOffers}
                  unpaidOrder={unpaidOrder}
                  openOrderCount={openOrderCount}
                  nowMs={nowMs}
                  onSelectOffer={(offer) => guardActiveAccount(() => handleSelectOffer(offer))}
                  onResumeUnpaidOrder={(order) => setSheet({ type: 'order_payment', order })}
                  onOpenAllOrders={() => setSheet({ type: 'orders' })}
                  onCopyText={handleCopyText}
                  onSubmitDeposit={async (amount, method, senderAccount, reference) => {
                    await createDepositRequest(amount, method, senderAccount, reference, lang);
                    await loadUserBootstrap();
                    showToast(t.depositCreatedToast);
                  }}
                  onShowToast={showToast}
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
                  openOrderCount={openOrderCount}
                  savedMethodCount={paymentMethods.length}
                  teamCount={teamCount}
                  availableRewardCount={availableRewardCount}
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
                  onShowToast={showToast}
                  onLogout={() => void handleLogout()}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Navigation Bar */}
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

            <div className="relative flex flex-col items-center justify-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => guardActiveAccount(() => setSheet({ type: 'team' }))}
                aria-label={t.referEarn}
                className="-mt-7 flex flex-col items-center rounded-full p-1 bg-white shadow-[0_10px_24px_rgba(6,76,63,0.35)] ring-2 ring-[#F4C553]/50 cursor-pointer"
              >
                <MuktaEmblem
                  size={46}
                  shape="circle"
                  logoText={platformConfig.logoText}
                  logoUrl={platformConfig.logoUrl}
                  animated
                />
              </motion.button>
              <span className="absolute -bottom-3.5 text-[10px] font-extrabold text-[#064C3F] whitespace-nowrap bg-white/95 px-1.5 py-0.5 rounded-full shadow-xs border border-[#DCEEE6]">
                {t.referEarn}
              </span>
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
        rewards={rewards}
        rewardClaims={rewardClaims}
        completedOrderCount={completedOrderCount}
        teamCount={teamCount}
        teamMembers={teamMembers}
        nowMs={nowMs}
        onCopyText={handleCopyText}
        onShowToast={showToast}
        onSubmitDeposit={async (amount, method, senderAccount, reference) => {
          await createDepositRequest(amount, method, senderAccount, reference, lang);
          await loadUserBootstrap();
          showToast(t.depositCreatedToast);
        }}
        onCancelPendingTx={handleCancelPendingTx}
        onSubmitWithdraw={async (amount, method, destination) => {
          await createWithdrawRequest(amount, method, destination, lang);
          await loadUserBootstrap();
          showToast(t.withdrawCreatedToast);
        }}
        onCreateBuyOrder={handleCreateBuyOrder}
        onSubmitOrderProof={handleSubmitOrderProof}
        onCancelUnpaidOrder={handleCancelUnpaidOrder}
        onAddPaymentMethod={async (input) => {
          await addPaymentMethod(input);
          await loadUserBootstrap();
          showToast(t.methodSavedToast);
        }}
        onSetDefaultMethod={async (id) => {
          await setDefaultPaymentMethod(id);
          await loadUserBootstrap();
        }}
        onDeleteMethod={async (id) => {
          await removePaymentMethod(id);
          await loadUserBootstrap();
          showToast(t.methodDeletedToast);
        }}
        onSendSupport={async (text) => {
          await sendSupportMessage(text, t.supportAutoReply);
          await loadUserBootstrap();
        }}
        onClaimDaily={async () => {
          await claimDailyCheckIn(lang);
          await loadUserBootstrap();
          showToast(t.dailyClaimedToast);
        }}
        onClaimReward={async (reward) => {
          const res = await claimReward(reward.id, lang);
          await loadUserBootstrap();
          showToast(
            lang === 'bn'
              ? `${reward.title} (+$${formatUsd(res.amount)}) সফলভাবে ক্লেইম হয়েছে!`
              : `${reward.title} (+$${formatUsd(res.amount)}) claimed!`
          );
        }}
        onSaveDisplayName={async (displayName) => {
          await updateUserPreferences({ displayName });
          await loadUserBootstrap();
          showToast(t.settingsSavedToast);
        }}
        onOpenSheet={setSheet}
        onGoBuy={() => setActiveTab('buy')}
        offers={activeOffers}
        unpaidOrder={unpaidOrder}
        onSelectOffer={(offer) => guardActiveAccount(() => handleSelectOffer(offer))}
      />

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
