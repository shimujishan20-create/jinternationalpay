import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  createEntityId,
  getTodayIsoDate,
  maskEmail,
  roundMoney,
  VALIDATION_LIMITS,
  type AccountStatus,
  type BuyNetwork,
  type Language,
  type NotificationKind,
  type PaymentMethod,
  type PaymentProvider,
  type PendingReview,
  type PlatformConfig,
  type PlatformPackage,
  type UsdtOffer,
  type UsdtOrder,
  type UserProfile,
  type WalletTransaction,
} from '../types';

function deriveShortCode(uid: string): string {
  const cleaned = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const tail = cleaned.slice(-6).padStart(6, '8');
  return `IE${tail}`;
}

function sanitizeCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, VALIDATION_LIMITS.referralCodeMax);
}

export async function ensureUserProfile(
  authUser: User,
  preferredLang: Language,
  optionalReferralInput: string,
  optionalDisplayName: string
): Promise<void> {
  const userRef = doc(db, 'users', authUser.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${authUser.uid}`);
  }

  const today = getTodayIsoDate();

  if (snap.exists()) {
    const existing = snap.data() as Partial<UserProfile>;
    if (existing.todayDate !== today) {
      try {
        await updateDoc(userRef, {
          todayDate: today,
          todayDeposit: 0,
          todayDepositCount: 0,
          todayWithdraw: 0,
          todayWithdrawCount: 0,
          todayIncome: 0,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${authUser.uid}`);
      }
    }
    return;
  }

  const shortCode = deriveShortCode(authUser.uid);
  const referralCode = shortCode;
  const candidateRef = sanitizeCode(optionalReferralInput);
  let validReferredBy = '';
  let referrerCurrentCount = 0;

  if (
    candidateRef.length >= VALIDATION_LIMITS.referralCodeMin &&
    candidateRef !== referralCode &&
    VALIDATION_LIMITS.codePattern.test(candidateRef)
  ) {
    try {
      const refDoc = await getDoc(doc(db, 'referralDirectory', candidateRef));
      if (refDoc.exists()) {
        const refData = refDoc.data();
        if (refData.ownerUid !== authUser.uid && typeof refData.memberCount === 'number') {
          validReferredBy = candidateRef;
          referrerCurrentCount = refData.memberCount;
        }
      }
    } catch {
      validReferredBy = '';
    }
  }

  const rawName = (
    optionalDisplayName.trim() ||
    authUser.displayName ||
    authUser.email?.split('@')[0] ||
    'Member'
  ).slice(0, VALIDATION_LIMITS.displayNameMax);

  const welcomeTxId = createEntityId('tx_welcome');
  const batch = writeBatch(db);

  batch.set(userRef, {
    uid: authUser.uid,
    shortCode,
    email: (authUser.email ?? '').slice(0, 160),
    displayName: rawName,
    accountStatus: 'active',
    balance: 5.5,
    totalDeposit: 0,
    totalWithdraw: 0,
    totalIncome: 0,
    todayDate: today,
    todayDeposit: 0,
    todayDepositCount: 0,
    todayWithdraw: 0,
    todayWithdrawCount: 0,
    todayIncome: 0,
    usdtRate: 0,
    usdtBonusRate: 0,
    referralCode,
    referredBy: validReferredBy,
    language: preferredLang,
    welcomeBonusClaimed: true,
    dailyCheckInDate: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', authUser.uid, 'transactions', welcomeTxId), {
    id: welcomeTxId,
    userId: authUser.uid,
    type: 'bonus',
    title: preferredLang === 'bn' ? 'বোনাস' : 'Welcome Bonus',
    amount: 5.5,
    bonusAmount: 0,
    status: 'completed',
    method: 'System',
    senderAccount: '',
    reference: 'WELCOME-BONUS',
    orderId: '',
    rewardRate: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'referralDirectory', referralCode), {
    code: referralCode,
    ownerUid: authUser.uid,
    memberCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (validReferredBy) {
    batch.update(doc(db, 'referralDirectory', validReferredBy), {
      memberCount: referrerCurrentCount + 1,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${authUser.uid}`);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { language?: Language; displayName?: string }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.language === 'bn' || updates.language === 'en') {
    payload.language = updates.language;
  }
  if (typeof updates.displayName === 'string' && updates.displayName.trim().length > 0) {
    payload.displayName = updates.displayName.trim().slice(0, VALIDATION_LIMITS.displayNameMax);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// Step 1 of Buy Flow: Create an unpaid order with a live expiry countdown (NO direct balance charge or credit!)
export async function openUsdtBuyOrder(
  profile: UserProfile,
  offer: UsdtOffer,
  network: BuyNetwork,
  receiverAddress: string,
  expiryMinutes: number,
  lang: Language
): Promise<UsdtOrder> {
  const orderId = createEntityId('ord');
  const txId = createEntityId('tx_buy');
  const expiresAt = Timestamp.fromMillis(Date.now() + expiryMinutes * 60 * 1000);
  const cleanAddr = receiverAddress.trim().slice(0, 140);

  const batch = writeBatch(db);

  batch.set(doc(db, 'users', profile.uid, 'transactions', txId), {
    id: txId,
    userId: profile.uid,
    type: 'buy_usd',
    title: lang === 'bn' ? 'USD কেনা' : 'Buy USD',
    amount: offer.amount,
    bonusAmount: offer.profit,
    status: 'awaiting_payment',
    method: network,
    senderAccount: '',
    reference: '',
    orderId,
    rewardRate: offer.rewardRate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', profile.uid, 'orders', orderId), {
    id: orderId,
    userId: profile.uid,
    category: offer.category,
    rangeKey: offer.rangeKey,
    provider: offer.provider,
    network,
    receiverAddress: cleanAddr,
    amount: offer.amount,
    profit: offer.profit,
    rewardRate: offer.rewardRate,
    status: 'awaiting_payment',
    txId,
    txHash: '',
    senderAccount: '',
    expiresAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}/orders/${orderId}`);
  }

  return {
    id: orderId,
    userId: profile.uid,
    category: offer.category,
    rangeKey: offer.rangeKey,
    provider: offer.provider,
    network,
    receiverAddress: cleanAddr,
    amount: offer.amount,
    profit: offer.profit,
    rewardRate: offer.rewardRate,
    status: 'awaiting_payment',
    txId,
    txHash: '',
    senderAccount: '',
    expiresAt,
    createdAt: null,
    updatedAt: null,
  };
}

// Step 2 of Buy Flow: Submit sender UID/wallet & TxID proof for admin verification
export async function submitBuyOrderProof(
  profile: UserProfile,
  order: UsdtOrder,
  network: BuyNetwork,
  receiverAddress: string,
  senderAccount: string,
  txHash: string
): Promise<void> {
  const cleanSender = senderAccount.trim().slice(0, VALIDATION_LIMITS.senderAccountMax);
  const cleanHash = txHash.trim().slice(0, VALIDATION_LIMITS.referenceMax);
  const cleanAddr = receiverAddress.trim().slice(0, 140);
  const reviewId = order.txId;

  const batch = writeBatch(db);

  batch.update(doc(db, 'users', profile.uid, 'orders', order.id), {
    status: 'submitted',
    network,
    receiverAddress: cleanAddr,
    senderAccount: cleanSender,
    txHash: cleanHash,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid, 'transactions', order.txId), {
    status: 'pending',
    method: network,
    senderAccount: cleanSender,
    reference: cleanHash,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'pendingReviews', reviewId), {
    id: reviewId,
    userId: profile.uid,
    userShortCode: profile.shortCode,
    userEmailMasked: maskEmail(profile.email),
    kind: 'buy_usd',
    txId: order.txId,
    orderId: order.id,
    amount: order.amount,
    bonusAmount: order.profit,
    rewardRate: order.rewardRate,
    method: network,
    senderAccount: cleanSender,
    reference: cleanHash,
    status: 'pending',
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}/orders/${order.id}`);
  }
}

// Cancel an unpaid buy order before proof submission
export async function cancelUnpaidBuyOrder(uid: string, order: UsdtOrder): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid, 'orders', order.id), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'transactions', order.txId), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/orders/${order.id}`);
  }
}

// Create a pending deposit proof queued for admin verification
export async function createDepositRequest(
  profile: UserProfile,
  amount: number,
  method: PaymentProvider,
  senderAccount: string,
  reference: string,
  lang: Language
): Promise<void> {
  const cleanAmount = roundMoney(amount);
  const txId = createEntityId('tx_dep');
  const cleanSender = senderAccount.trim().slice(0, VALIDATION_LIMITS.senderAccountMax);
  const cleanRef = reference.trim().slice(0, VALIDATION_LIMITS.referenceMax);
  const today = getTodayIsoDate();
  const baseCount = profile.todayDate === today ? profile.todayDepositCount : 0;

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', profile.uid, 'transactions', txId), {
    id: txId,
    userId: profile.uid,
    type: 'deposit',
    title: lang === 'bn' ? 'জমা' : 'Deposit',
    amount: cleanAmount,
    bonusAmount: 0,
    status: 'pending',
    method,
    senderAccount: cleanSender,
    reference: cleanRef,
    orderId: '',
    rewardRate: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'pendingReviews', txId), {
    id: txId,
    userId: profile.uid,
    userShortCode: profile.shortCode,
    userEmailMasked: maskEmail(profile.email),
    kind: 'deposit',
    txId,
    orderId: '',
    amount: cleanAmount,
    bonusAmount: 0,
    rewardRate: 0,
    method,
    senderAccount: cleanSender,
    reference: cleanRef,
    status: 'pending',
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    todayDate: today,
    todayDepositCount: baseCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}/transactions/${txId}`);
  }
}

export async function cancelPendingDeposit(profile: UserProfile, tx: WalletTransaction): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', profile.uid, 'transactions', tx.id), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'pendingReviews', tx.id), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}/transactions/${tx.id}`);
  }
}

export async function createWithdrawRequest(
  profile: UserProfile,
  amount: number,
  method: PaymentProvider,
  destination: string,
  lang: Language
): Promise<void> {
  const cleanAmount = roundMoney(amount);
  if (cleanAmount > profile.balance) {
    throw new Error('INSUFFICIENT_BALANCE');
  }
  const txId = createEntityId('tx_wd');
  const cleanDest = destination.trim().slice(0, VALIDATION_LIMITS.referenceMax);
  const today = getTodayIsoDate();
  const baseWd = profile.todayDate === today ? profile.todayWithdraw : 0;
  const baseCount = profile.todayDate === today ? profile.todayWithdrawCount : 0;

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', profile.uid, 'transactions', txId), {
    id: txId,
    userId: profile.uid,
    type: 'withdraw',
    title: lang === 'bn' ? 'উত্তোলন' : 'Withdraw',
    amount: cleanAmount,
    bonusAmount: 0,
    status: 'pending',
    method,
    senderAccount: cleanDest,
    reference: cleanDest,
    orderId: '',
    rewardRate: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'pendingReviews', txId), {
    id: txId,
    userId: profile.uid,
    userShortCode: profile.shortCode,
    userEmailMasked: maskEmail(profile.email),
    kind: 'withdraw',
    txId,
    orderId: '',
    amount: cleanAmount,
    bonusAmount: 0,
    rewardRate: 0,
    method,
    senderAccount: cleanDest,
    reference: cleanDest,
    status: 'pending',
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    balance: roundMoney(profile.balance - cleanAmount),
    totalWithdraw: roundMoney(profile.totalWithdraw + cleanAmount),
    todayDate: today,
    todayWithdraw: roundMoney(baseWd + cleanAmount),
    todayWithdrawCount: baseCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}/transactions/${txId}`);
  }
}

export async function cancelPendingWithdraw(profile: UserProfile, tx: WalletTransaction): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', profile.uid, 'transactions', tx.id), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'pendingReviews', tx.id), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', profile.uid), {
    balance: roundMoney(profile.balance + tx.amount),
    totalWithdraw: Math.max(0, roundMoney(profile.totalWithdraw - tx.amount)),
    todayWithdraw: Math.max(0, roundMoney(profile.todayWithdraw - tx.amount)),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}/transactions/${tx.id}`);
  }
}

// Admin-only review resolution (approving credits principal/profit or marks payout paid; rejecting refunds withdrawals)
export async function adminResolveReview(
  review: PendingReview,
  decision: 'approved' | 'rejected',
  adminNote = '',
  config?: PlatformConfig
): Promise<void> {
  const userRef = doc(db, 'users', review.userId);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${review.userId}`);
  }
  if (!userSnap.exists()) return;
  const target = userSnap.data() as UserProfile;
  const today = getTodayIsoDate();
  const txStatus = decision === 'approved' ? 'completed' : 'cancelled';
  const cleanNote = adminNote.trim().slice(0, VALIDATION_LIMITS.adminNoteMax);

  const batch = writeBatch(db);
  batch.update(doc(db, 'pendingReviews', review.id), {
    status: decision,
    adminNote: cleanNote,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', review.userId, 'transactions', review.txId), {
    status: txStatus,
    updatedAt: serverTimestamp(),
  });
  if (review.kind === 'buy_usd' && review.orderId) {
    batch.update(doc(db, 'users', review.userId, 'orders', review.orderId), {
      status: txStatus,
      updatedAt: serverTimestamp(),
    });
  }

  const baseTodayDep = target.todayDate === today ? target.todayDeposit : 0;
  const baseTodayDepCount = target.todayDate === today ? target.todayDepositCount : 0;
  const baseTodayIncome = target.todayDate === today ? target.todayIncome : 0;
  const baseTodayWd = target.todayDate === today ? target.todayWithdraw : 0;

  if (decision === 'approved') {
    if (review.kind === 'deposit') {
      batch.update(userRef, {
        balance: roundMoney(target.balance + review.amount),
        totalDeposit: roundMoney(target.totalDeposit + review.amount),
        todayDate: today,
        todayDeposit: roundMoney(baseTodayDep + review.amount),
        updatedAt: serverTimestamp(),
      });
    } else if (review.kind === 'buy_usd') {
      batch.update(userRef, {
        balance: roundMoney(target.balance + review.amount + review.bonusAmount),
        totalDeposit: roundMoney(target.totalDeposit + review.amount),
        totalIncome: roundMoney(target.totalIncome + review.bonusAmount),
        todayDate: today,
        todayDeposit: roundMoney(baseTodayDep + review.amount),
        todayDepositCount: baseTodayDepCount + 1,
        todayIncome: roundMoney(baseTodayIncome + review.bonusAmount),
        usdtBonusRate: review.rewardRate,
        updatedAt: serverTimestamp(),
      });
    }
  } else if (decision === 'rejected' && review.kind === 'withdraw') {
    batch.update(userRef, {
      balance: roundMoney(target.balance + review.amount),
      totalWithdraw: Math.max(0, roundMoney(target.totalWithdraw - review.amount)),
      todayDate: today,
      todayWithdraw: Math.max(0, roundMoney(baseTodayWd - review.amount)),
      updatedAt: serverTimestamp(),
    });
  }

  // Send targeted status notification to the user
  const userNotifId = createEntityId('ntf');
  const kindLabel =
    review.kind === 'buy_usd' ? 'USD Order' : review.kind === 'deposit' ? 'Deposit' : 'Withdrawal';
  const notifTitle =
    decision === 'approved' ? `${kindLabel} অনুমোদিত হয়েছে` : `${kindLabel} বাতিল করা হয়েছে`;
  const noteSuffix = cleanNote ? ` — ${cleanNote}` : '';
  const notifBody =
    decision === 'approved'
      ? `${review.method} · ${review.amount.toFixed(2)} USD${review.bonusAmount > 0 ? ` (+${review.bonusAmount.toFixed(2)} বোনাস)` : ''} অনুমোদন ও ওয়ালেটে আপডেট হয়েছে।${noteSuffix}`
      : `${review.method} · ${review.amount.toFixed(2)} USD অনুরোধটি বাতিল করা হয়েছে।${review.kind === 'withdraw' ? ' ব্যালেন্স ফেরত দেওয়া হয়েছে।' : ''}${noteSuffix}`;

  batch.set(doc(db, 'notifications', userNotifId), {
    id: userNotifId,
    targetUserId: review.userId,
    title: notifTitle.slice(0, 100),
    body: notifBody.slice(0, 500),
    kind: decision === 'approved' ? 'order' : 'warning',
    createdAt: serverTimestamp(),
  });

  // Distribute multi-level referral commissions on approved deposit / buy_usd
  if (
    decision === 'approved' &&
    (review.kind === 'deposit' || review.kind === 'buy_usd') &&
    config?.referralEnabled &&
    config.referralLevels.length > 0 &&
    target.referredBy
  ) {
    const visited = new Set<string>([target.uid]);
    let nextCode = target.referredBy;
    for (const lvl of config.referralLevels.slice(0, 10)) {
      if (!nextCode || lvl.percent <= 0) break;
      try {
        const dirSnap = await getDoc(doc(db, 'referralDirectory', nextCode));
        if (!dirSnap.exists()) break;
        const ownerUid = dirSnap.data().ownerUid as string | undefined;
        if (!ownerUid || visited.has(ownerUid)) break;
        visited.add(ownerUid);

        const uplineRef = doc(db, 'users', ownerUid);
        const uplineSnap = await getDoc(uplineRef);
        if (!uplineSnap.exists()) break;
        const upline = uplineSnap.data() as UserProfile;
        const comm = roundMoney((review.amount * lvl.percent) / 100);
        if (comm >= 0.01) {
          const upTodayIncome = upline.todayDate === today ? upline.todayIncome : 0;
          const commTxId = createEntityId('tx_ref');
          const commNotifId = createEntityId('ntf_ref');

          batch.update(uplineRef, {
            balance: roundMoney(upline.balance + comm),
            totalIncome: roundMoney(upline.totalIncome + comm),
            todayDate: today,
            todayIncome: roundMoney(upTodayIncome + comm),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', ownerUid, 'transactions', commTxId), {
            id: commTxId,
            userId: ownerUid,
            type: 'bonus',
            title: `L${lvl.level} রেফার কমিশন (${lvl.percent}%)`.slice(0, 80),
            amount: comm,
            bonusAmount: 0,
            status: 'completed',
            method: `Referral L${lvl.level}`,
            senderAccount: target.shortCode,
            reference: review.txId.slice(0, 120),
            orderId: review.orderId || '',
            rewardRate: lvl.percent,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'notifications', commNotifId), {
            id: commNotifId,
            targetUserId: ownerUid,
            title: `রেফার কমিশন +${comm.toFixed(2)} USD`,
            body: `${lvl.label} (${lvl.percent}%) বোনাস যুক্ত হয়েছে (${target.shortCode}-এর ${review.amount.toFixed(2)} USD অর্ডার থেকে)।`.slice(
              0,
              500
            ),
            kind: 'bonus',
            createdAt: serverTimestamp(),
          });
        }
        nextCode = upline.referredBy || '';
      } catch {
        break;
      }
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pendingReviews/${review.id}`);
  }
}

export async function savePlatformConfig(
  next: Omit<PlatformConfig, 'updatedAt'>
): Promise<void> {
  const cleanMethods = next.paymentMethodsConfig
    .slice(0, 30)
    .map((m) => ({
      id: m.id || createEntityId('ch'),
      name: m.name.trim().slice(0, 60),
      accountAddress: m.accountAddress.trim().slice(0, 140),
      instruction: m.instruction.trim().slice(0, 240),
      allowDeposit: Boolean(m.allowDeposit),
      allowWithdraw: Boolean(m.allowWithdraw),
      allowBuy: Boolean(m.allowBuy),
      minAmount: Math.max(0.5, Math.min(100000, roundMoney(Number(m.minAmount) || 1))),
      feePercent: Math.max(0, Math.min(50, roundMoney(Number(m.feePercent) || 0))),
      enabled: Boolean(m.enabled),
    }))
    .filter((m) => m.name.length >= 1);

  const syncedChannels: Record<string, string> = {};
  for (const m of cleanMethods) {
    syncedChannels[m.name] = m.accountAddress;
  }

  const cleanLevels = next.referralLevels.slice(0, 10).map((lvl, idx) => ({
    level: idx + 1,
    label: (lvl.label.trim() || `Level ${idx + 1}`).slice(0, 40),
    percent: Math.max(0, Math.min(50, roundMoney(Number(lvl.percent) || 0))),
  }));

  const cleanSlides = next.heroSlides
    .slice(0, 8)
    .map((s) => ({
      id: s.id || createEntityId('slide'),
      headline: s.headline.trim().slice(0, 80),
      sub: s.sub.trim().slice(0, 200),
      cta: s.cta.trim().slice(0, 40),
      action: s.action,
      imageUrl: s.imageUrl.trim().slice(0, 500),
    }))
    .filter((s) => s.headline.length > 0);

  try {
    await setDoc(doc(db, 'platformConfig', 'main'), {
      siteName: (next.siteName.trim() || 'International Earning Pay').slice(0, 80),
      logoText: (next.logoText.trim() || 'IEP').slice(0, 4).toUpperCase(),
      logoUrl: next.logoUrl.trim().slice(0, 500),
      announcementEnabled: Boolean(next.announcementEnabled),
      announcementText: next.announcementText.trim().slice(0, 300),
      maintenanceMode: Boolean(next.maintenanceMode),
      maintenanceMessage: next.maintenanceMessage.trim().slice(0, 300),
      supportUrl: next.supportUrl.trim().slice(0, 500),
      usdtRate: Math.max(0, Math.min(10000, roundMoney(next.usdtRate))),
      defaultBonusRate: Math.max(0, Math.min(100, roundMoney(next.defaultBonusRate))),
      minDeposit: Math.max(1, Math.min(10000, roundMoney(next.minDeposit))),
      minWithdraw: Math.max(1, Math.min(10000, roundMoney(next.minWithdraw))),
      orderExpiryMinutes: Math.max(5, Math.min(120, Math.round(next.orderExpiryMinutes))),
      welcomeBonus: Math.max(0, Math.min(1000, roundMoney(next.welcomeBonus))),
      dailyCheckInBonus: Math.max(0, Math.min(100, roundMoney(next.dailyCheckInBonus))),
      referralEnabled: Boolean(next.referralEnabled),
      referralLevels: cleanLevels,
      heroSlides: cleanSlides,
      paymentMethodsConfig: cleanMethods,
      channels: syncedChannels,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformConfig/main');
  }
}

export async function adminAdjustUserBalance(
  target: UserProfile,
  direction: 'credit' | 'debit',
  rawAmount: number,
  reason: string
): Promise<void> {
  const amount = roundMoney(Math.max(0, Math.min(100000, rawAmount)));
  if (amount <= 0) return;

  const userRef = doc(db, 'users', target.uid);
  const nextBalance =
    direction === 'credit'
      ? roundMoney(target.balance + amount)
      : Math.max(0, roundMoney(target.balance - amount));
  const actualDelta = roundMoney(Math.abs(nextBalance - target.balance));
  if (actualDelta <= 0) return;

  const today = getTodayIsoDate();
  const baseTodayIncome = target.todayDate === today ? target.todayIncome : 0;
  const cleanReason = reason.trim().slice(0, 80);
  const txId = createEntityId('tx_adm');
  const notifId = createEntityId('ntf_adm');

  const batch = writeBatch(db);
  batch.update(userRef, {
    balance: nextBalance,
    ...(direction === 'credit'
      ? {
          totalIncome: roundMoney(target.totalIncome + actualDelta),
          todayDate: today,
          todayIncome: roundMoney(baseTodayIncome + actualDelta),
        }
      : {}),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', target.uid, 'transactions', txId), {
    id: txId,
    userId: target.uid,
    type: direction === 'credit' ? 'bonus' : 'withdraw',
    title: cleanReason || (direction === 'credit' ? 'অ্যাডমিন বোনাস / ক্রেডিট' : 'অ্যাডমিন কর্তন'),
    amount: actualDelta,
    bonusAmount: 0,
    status: 'completed',
    method: 'Admin',
    senderAccount: '',
    reference: txId,
    orderId: '',
    rewardRate: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    targetUserId: target.uid,
    title:
      direction === 'credit'
        ? `ব্যালেন্স যোগ +${actualDelta.toFixed(2)} USD`
        : `ব্যালেন্স সমন্বয় -${actualDelta.toFixed(2)} USD`,
    body: cleanReason
      ? `${cleanReason} (নতুন ব্যালেন্স: ${nextBalance.toFixed(2)} USD)`
      : `অ্যাডমিন আপনার ওয়ালেট ব্যালেন্স আপডেট করেছেন (নতুন ব্যালেন্স: ${nextBalance.toFixed(2)} USD)।`,
    kind: direction === 'credit' ? 'bonus' : 'warning',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function adminSetUserStatus(uid: string, status: AccountStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      accountStatus: status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminSavePackage(pkg: Omit<PlatformPackage, 'updatedAt'>): Promise<void> {
  const cleanId = pkg.id && VALIDATION_LIMITS.idPattern.test(pkg.id) ? pkg.id : createEntityId('pkg');
  try {
    await setDoc(doc(db, 'packages', cleanId), {
      id: cleanId,
      category: pkg.category,
      rangeKey: pkg.rangeKey,
      provider: pkg.provider,
      amount: Math.max(0.01, Math.min(100000, roundMoney(pkg.amount))),
      profit: Math.max(0, Math.min(50000, roundMoney(pkg.profit))),
      rewardRate: Math.max(0, Math.min(200, roundMoney(pkg.rewardRate))),
      settlementMins: Math.max(1, Math.min(1440, Math.round(pkg.settlementMins))),
      verifiedMerchant: (pkg.verifiedMerchant.trim() || pkg.provider).slice(0, 60),
      enabled: Boolean(pkg.enabled),
      sortOrder: Math.max(0, Math.min(10000, Math.round(pkg.sortOrder))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `packages/${cleanId}`);
  }
}

export async function adminDeletePackage(pkgId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'packages', pkgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `packages/${pkgId}`);
  }
}

export async function adminSeedDefaultPackages(defaults: UsdtOffer[]): Promise<void> {
  const batch = writeBatch(db);
  defaults.forEach((offer, idx) => {
    const id = offer.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    batch.set(doc(db, 'packages', id), {
      id,
      category: offer.category,
      rangeKey: offer.rangeKey,
      provider: offer.provider,
      amount: offer.amount,
      profit: offer.profit,
      rewardRate: offer.rewardRate,
      settlementMins: offer.settlementMins,
      verifiedMerchant: offer.verifiedMerchant,
      enabled: true,
      sortOrder: idx + 1,
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'packages');
  }
}

export async function adminSendNotification(input: {
  targetUserId: string;
  title: string;
  body: string;
  kind: NotificationKind;
}): Promise<void> {
  const id = createEntityId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      targetUserId: input.targetUserId.trim() || 'ALL',
      title: input.title.trim().slice(0, 100),
      body: input.body.trim().slice(0, 500),
      kind: input.kind,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function adminDeleteNotification(notifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notifId}`);
  }
}

export async function claimDailyCheckIn(profile: UserProfile, lang: Language): Promise<void> {
  const today = getTodayIsoDate();
  if (profile.dailyCheckInDate === today) return;
  const reward = 0.25;
  const txId = createEntityId('tx_daily');
  const baseTodayIncome = profile.todayDate === today ? profile.todayIncome : 0;

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', profile.uid, 'transactions', txId), {
    id: txId,
    userId: profile.uid,
    type: 'bonus',
    title: lang === 'bn' ? 'বোনাস' : 'Daily Bonus',
    amount: reward,
    bonusAmount: 0,
    status: 'completed',
    method: 'Check-In',
    senderAccount: '',
    reference: `DAILY-${today}`,
    orderId: '',
    rewardRate: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    balance: roundMoney(profile.balance + reward),
    totalIncome: roundMoney(profile.totalIncome + reward),
    todayDate: today,
    todayIncome: roundMoney(baseTodayIncome + reward),
    dailyCheckInDate: today,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}/transactions/${txId}`);
  }
}

export async function addPaymentMethod(
  uid: string,
  input: {
    provider: PaymentProvider;
    label: string;
    accountNumber: string;
    accountHolder: string;
    isDefault: boolean;
  },
  existingMethods: PaymentMethod[]
): Promise<void> {
  const methodId = createEntityId('pm');
  const shouldBeDefault = input.isDefault || existingMethods.length === 0;
  const batch = writeBatch(db);

  if (shouldBeDefault) {
    for (const m of existingMethods) {
      if (m.isDefault) {
        batch.update(doc(db, 'users', uid, 'paymentMethods', m.id), {
          isDefault: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  batch.set(doc(db, 'users', uid, 'paymentMethods', methodId), {
    id: methodId,
    userId: uid,
    provider: input.provider,
    label: input.label.trim().slice(0, VALIDATION_LIMITS.labelMax),
    accountNumber: input.accountNumber.trim().slice(0, VALIDATION_LIMITS.accountNumberMax),
    accountHolder: input.accountHolder.trim().slice(0, VALIDATION_LIMITS.accountHolderMax),
    isDefault: shouldBeDefault,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/paymentMethods/${methodId}`);
  }
}

export async function setDefaultPaymentMethod(
  uid: string,
  targetId: string,
  existingMethods: PaymentMethod[]
): Promise<void> {
  const batch = writeBatch(db);
  for (const m of existingMethods) {
    const nextDefault = m.id === targetId;
    if (m.isDefault !== nextDefault) {
      batch.update(doc(db, 'users', uid, 'paymentMethods', m.id), {
        isDefault: nextDefault,
        updatedAt: serverTimestamp(),
      });
    }
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/paymentMethods/${targetId}`);
  }
}

export async function removePaymentMethod(uid: string, methodId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'paymentMethods', methodId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/paymentMethods/${methodId}`);
  }
}

export async function sendSupportMessage(
  uid: string,
  text: string,
  autoReplyText: string
): Promise<void> {
  const cleanText = text.trim().slice(0, VALIDATION_LIMITS.supportTextMax);
  if (!cleanText) return;
  const userMsgId = createEntityId('msg_u');

  try {
    await setDoc(doc(db, 'users', uid, 'supportMessages', userMsgId), {
      id: userMsgId,
      userId: uid,
      sender: 'user',
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/supportMessages/${userMsgId}`);
  }

  const replyId = createEntityId('msg_s');
  window.setTimeout(() => {
    void setDoc(doc(db, 'users', uid, 'supportMessages', replyId), {
      id: replyId,
      userId: uid,
      sender: 'support',
      text: autoReplyText.slice(0, VALIDATION_LIMITS.supportTextMax),
      createdAt: serverTimestamp(),
    }).catch(() => {
      // ignore if user signed out
    });
  }, 550);
}
