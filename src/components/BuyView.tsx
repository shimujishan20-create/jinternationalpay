import { useMemo, useState } from 'react';
import { ClipboardList, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { ORDER_RANGES, USDT_OFFERS } from '../data/catalog';
import { getT } from '../i18n';
import {
  formatCountdown,
  formatUsd,
  type Language,
  type OrderCategory,
  type OrderRangeKey,
  type UsdtOffer,
  type UsdtOrder,
} from '../types';
import { ExchangeBadge } from './Illustrations';

interface BuyViewProps {
  lang: Language;
  usdtRate: number;
  offers: UsdtOffer[];
  unpaidOrder: UsdtOrder | null;
  openOrderCount: number;
  nowMs: number;
  onSelectOffer: (offer: UsdtOffer) => void;
  onResumeUnpaidOrder: (order: UsdtOrder) => void;
  onOpenAllOrders: () => void;
}

export function BuyView({
  lang,
  usdtRate,
  offers,
  unpaidOrder,
  openOrderCount,
  nowMs,
  onSelectOffer,
  onResumeUnpaidOrder,
  onOpenAllOrders,
}: BuyViewProps) {
  const t = getT(lang);
  const [category, setCategory] = useState<OrderCategory>('usdt_task');
  const [rangeKey, setRangeKey] = useState<OrderRangeKey>('1-9');

  const sourceOffers = offers.length > 0 ? offers : USDT_OFFERS;
  const filteredOffers = useMemo(
    () => sourceOffers.filter((o) => o.category === category && o.rangeKey === rangeKey),
    [sourceOffers, category, rangeKey]
  );

  const remainingMs = unpaidOrder?.expiresAt ? unpaidOrder.expiresAt.toMillis() - nowMs : 0;

  return (
    <div className="space-y-4">
      {/* Top Frosted Emerald Panel */}
      <section className="iep-mint-tray rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] sm:text-xl font-extrabold text-[#0B221D]">
              {t.buyHeaderTitle}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-[#4B645C]">{t.buyHeaderSub}</p>
          </div>

          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onOpenAllOrders}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/95 px-3.5 py-2 text-xs font-bold text-[#0B221D] hover:bg-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardList className="h-4 w-4 text-[#064C3F]" />
            <span>
              {t.allOrders}
              {openOrderCount > 0 ? ` (${openOrderCount})` : ''}
            </span>
          </motion.button>
        </div>

        {/* 2-tab animated sliding switcher: USDT Task | USDT */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white/90 p-1.5 shadow-inner">
          {(
            [
              { key: 'usdt_task', label: t.tabUsdtTask },
              { key: 'usdt', label: t.tabUsdt },
            ] as const
          ).map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategory(item.key)}
                className={`relative min-h-[44px] rounded-xl text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-white' : 'text-[#233E36] hover:text-[#064C3F]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="buyCategoryPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#064C3F] to-[#0E836A] shadow-sm"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Unpaid Order Resume Strip */}
      {unpaidOrder && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FFF6DF]/95 border border-[#F0D38A] px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock className="h-4 w-4 shrink-0 text-[#A36204]" />
            <p className="text-xs sm:text-sm font-bold text-[#523302] truncate tabular-nums">
              {formatUsd(unpaidOrder.amount)} USDT · {t.timeRemaining} {formatCountdown(remainingMs)}
            </p>
          </div>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => onResumeUnpaidOrder(unpaidOrder)}
            className="min-h-[36px] rounded-xl bg-[#064C3F] px-3.5 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.resumePayment}
          </motion.button>
        </div>
      )}

      {/* Scrollable Range Filter Controls with sliding highlight */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5" role="tablist">
        {ORDER_RANGES.map((range) => {
          const active = range.key === rangeKey;
          return (
            <button
              key={range.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRangeKey(range.key)}
              className={`relative min-h-[40px] shrink-0 rounded-xl px-4 text-xs sm:text-sm font-bold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'text-white' : 'bg-white/80 text-[#365048] hover:bg-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="buyRangeTab"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-[#064C3F] shadow-xs"
                />
              )}
              <span className="relative z-10">{range.label}</span>
            </button>
          );
        })}
      </div>

      {/* Offer Cards Grid */}
      {filteredOffers.length === 0 ? (
        <div className="iep-glass-card rounded-[24px] p-10 text-center text-sm text-[#4B645C]">
          {lang === 'bn'
            ? 'এই রেঞ্জে বর্তমানে কোনো সক্রিয় প্যাকেজ নেই।'
            : 'No active packages in this range right now.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredOffers.map((offer, idx) => (
            <motion.article
              key={`${category}-${rangeKey}-${offer.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.2), ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -3 }}
              className="iep-glass-card rounded-[22px] p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow hover:shadow-[0_16px_34px_-18px_rgba(4,46,38,0.34)]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ExchangeBadge provider={offer.provider} />
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-extrabold text-[#0B221D] tabular-nums">
                      {formatUsd(offer.amount)} USDT
                    </h3>
                    <p className="text-xs text-[#546E66] truncate">{offer.verifiedMerchant}</p>
                  </div>
                </div>
                <span className="text-xs font-medium text-[#4B645C] tabular-nums whitespace-nowrap shrink-0">
                  {usdtRate > 0
                    ? `≈ ${Math.round(offer.amount * usdtRate)} BDT`
                    : `${offer.settlementMins} ${t.minutes}`}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[#E4EFEA] pt-3.5">
                <div className="flex items-center gap-5 sm:gap-7">
                  <div>
                    <p className="font-display text-sm sm:text-base font-extrabold text-[#0C7C64] tabular-nums">
                      +{formatUsd(offer.profit)} USDT
                    </p>
                    <p className="text-[11px] text-[#546E66] mt-0.5">{t.profitLabel}</p>
                  </div>

                  <div>
                    <p className="font-display text-sm sm:text-base font-extrabold text-[#0B221D] tabular-nums">
                      {formatUsd(offer.rewardRate)}%
                    </p>
                    <p className="text-[11px] text-[#546E66] mt-0.5">{t.rewardRateLabel}</p>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => onSelectOffer(offer)}
                  className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#064C3F] to-[#0D7D65] hover:from-[#043B31] hover:to-[#0A6A55] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-[0_8px_18px_-10px_rgba(6,76,63,0.65)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.takeBuyOrder}
                </motion.button>
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </div>
  );
}
