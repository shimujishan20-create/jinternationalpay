import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { motion } from 'motion/react';
import { getT } from '../i18n';
import {
  formatTimestamp,
  formatUsd,
  type Language,
  type TransactionType,
  type UsdtOrder,
  type UserProfile,
  type WalletTransaction,
} from '../types';
import { HeroPattern2D } from './AmbientBackdrop2D';

type WalletFilter = 'all' | TransactionType;

interface WalletViewProps {
  profile: UserProfile;
  usdtRate: number;
  lang: Language;
  transactions: WalletTransaction[];
  orders: UsdtOrder[];
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onInspectTx: (tx: WalletTransaction) => void;
  onResumeOrder: (order: UsdtOrder) => void;
}

export function WalletView({
  profile,
  usdtRate,
  lang,
  transactions,
  orders,
  onOpenDeposit,
  onOpenWithdraw,
  onInspectTx,
  onResumeOrder,
}: WalletViewProps) {
  const t = getT(lang);
  const [filter, setFilter] = useState<WalletFilter>('all');

  const filterTabs: { key: WalletFilter; label: string }[] = [
    { key: 'all', label: t.filterAll },
    { key: 'deposit', label: t.filterDeposit },
    { key: 'withdraw', label: t.filterWithdraw },
    { key: 'bonus', label: t.filterBonus },
    { key: 'buy_usd', label: t.filterBuyUsd },
  ];

  const filtered = useMemo(() => {
    if (filter === 'all') return transactions;
    return transactions.filter((tx) => tx.type === filter);
  }, [transactions, filter]);

  const pendingTotal = useMemo(
    () =>
      transactions
        .filter((tx) => tx.status === 'pending')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [transactions]
  );

  const getStatusLabel = (tx: WalletTransaction) => {
    if (tx.status === 'awaiting_payment') return t.statusAwaiting;
    if (tx.status === 'pending') return tx.type === 'buy_usd' ? t.statusSubmitted : t.statusPending;
    if (tx.status === 'cancelled') return t.statusCancelled;
    return t.statusCompleted;
  };

  const getStatusClass = (status: WalletTransaction['status']) => {
    if (status === 'completed') return 'text-[#065F4D]';
    if (status === 'cancelled') return 'text-[#B42318]';
    return 'text-[#A66304]';
  };

  const handleRowClick = (tx: WalletTransaction) => {
    if (tx.type === 'buy_usd' && tx.status === 'awaiting_payment' && tx.orderId) {
      const linked = orders.find((o) => o.id === tx.orderId);
      if (linked) {
        onResumeOrder(linked);
        return;
      }
    }
    onInspectTx(tx);
  };

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-12 lg:gap-6 lg:space-y-0">
      {/* Balance + Quick Actions */}
      <div className="space-y-3.5 lg:col-span-5">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="mukta-wallet-gradient relative overflow-hidden rounded-[26px] p-6 text-white shadow-[0_20px_44px_-22px_rgba(5,53,44,0.72)] border border-white/15"
        >
          <HeroPattern2D dense />
          <div className="relative z-10">
            <p className="text-xs sm:text-sm font-medium text-emerald-100/90">
              {t.availableBalance}
            </p>
            <p className="mt-2 font-display text-4xl font-extrabold tracking-tight tabular-nums">
              {formatUsd(profile.balance)}{' '}
              <span className="text-base font-semibold text-emerald-100">USD</span>
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-emerald-100/85 tabular-nums">
              {usdtRate > 0 && <span>≈ {formatUsd(profile.balance * usdtRate)} BDT</span>}
              {pendingTotal > 0 && (
                <span>
                  {t.pendingAmountLabel}: {formatUsd(pendingTotal)} USD
                </span>
              )}
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4 text-xs">
              <div>
                <p className="text-emerald-100/75">{t.totalDepositLabel}</p>
                <p className="mt-0.5 font-display font-bold tabular-nums">
                  {formatUsd(profile.totalDeposit)}
                </p>
              </div>
              <div>
                <p className="text-emerald-100/75">{t.totalWithdrawLabel}</p>
                <p className="mt-0.5 font-display font-bold tabular-nums">
                  {formatUsd(profile.totalWithdraw)}
                </p>
              </div>
              <div>
                <p className="text-emerald-100/75">{t.totalIncomeLabel}</p>
                <p className="mt-0.5 font-display font-bold tabular-nums text-[#FDE08D]">
                  {formatUsd(profile.totalIncome)}
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Deposit / Withdraw dual buttons */}
        <div className="grid grid-cols-2 gap-3">
          <motion.button
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onOpenDeposit}
            className="iep-glass-card flex min-h-[62px] items-center justify-center gap-3 rounded-2xl hover:bg-white px-4 py-3 text-base font-bold text-[#0B221D] transition-colors cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#12A37D] to-[#065E48] text-white shrink-0 shadow-xs">
              <ArrowDown className="h-4 w-4 stroke-[2.5]" />
            </span>
            <span className="whitespace-nowrap">{t.deposit}</span>
          </motion.button>

          <motion.button
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onOpenWithdraw}
            className="iep-glass-card flex min-h-[62px] items-center justify-center gap-3 rounded-2xl hover:bg-white px-4 py-3 text-base font-bold text-[#0B221D] transition-colors cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#F4BE46] to-[#D4830E] text-white shrink-0 shadow-xs">
              <ArrowUp className="h-4 w-4 stroke-[2.5]" />
            </span>
            <span className="whitespace-nowrap">{t.withdraw}</span>
          </motion.button>
        </div>
      </div>

      {/* History List — ইতিহাস */}
      <section className="lg:col-span-7">
        <h3 className="text-[17px] font-extrabold text-[#0B221D] mb-3 px-0.5">{t.history}</h3>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2" role="tablist">
          {filterTabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.key)}
                className={`relative min-h-[38px] shrink-0 rounded-xl px-3.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-white' : 'bg-white/80 text-[#456058] hover:bg-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="walletFilterTab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#064C3F] shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="iep-glass-card mt-2 rounded-[24px] divide-y divide-[#E4EFEA] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-[#546E66]">
              {t.noTransactions}
            </div>
          ) : (
            filtered.map((tx, idx) => {
              const isDebit = tx.type === 'withdraw';
              return (
                <motion.button
                  key={tx.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(idx * 0.025, 0.16) }}
                  type="button"
                  onClick={() => handleRowClick(tx)}
                  className="w-full px-4 py-3.5 sm:px-5 text-left hover:bg-white/95 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                          isDebit
                            ? 'bg-[#FEF2D6] text-[#BF7408]'
                            : 'bg-[#E2F4EC] text-[#0B775E]'
                        }`}
                      >
                        {isDebit ? (
                          <ArrowUp className="h-4 w-4 stroke-[2.4]" />
                        ) : (
                          <ArrowDown className="h-4 w-4 stroke-[2.4]" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0B221D] truncate">{tx.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#5B756D] tabular-nums truncate">
                          {formatTimestamp(tx.createdAt, lang)} · {tx.method}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-display text-sm sm:text-base font-extrabold tabular-nums ${
                          isDebit ? 'text-[#B26A06]' : 'text-[#0B775E]'
                        }`}
                      >
                        {isDebit ? '-' : '+'}
                        {formatUsd(tx.amount)}
                      </p>
                      <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px] font-semibold">
                        {tx.bonusAmount > 0 && (
                          <>
                            <span className="text-[#0B775E] tabular-nums">
                              +{formatUsd(tx.bonusAmount)} {t.bonusWord}
                            </span>
                            <span className="text-[#C5D8D0]" aria-hidden="true">·</span>
                          </>
                        )}
                        <span className={getStatusClass(tx.status)}>
                          {getStatusLabel(tx)}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
