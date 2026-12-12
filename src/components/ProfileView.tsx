import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Globe,
  Headphones,
  HelpCircle,
  LogOut,
  Shield,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { getT } from '../i18n';
import { formatUsd, maskEmail, type Language, type UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  profile: UserProfile;
  lang: Language;
  brandName: string;
  logoText: string;
  logoUrl: string;
  isAdmin: boolean;
  adminPendingCount: number;
  openOrderCount: number;
  savedMethodCount: number;
  teamCount: number;
  onToggleLang: () => void;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onOpenOrders: () => void;
  onOpenPaymentMethods: () => void;
  onOpenSupport: () => void;
  onOpenFaq: () => void;
  onOpenRewards: () => void;
  onOpenTeam: () => void;
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  onShowToast: (msg: string) => void;
  onLogout: () => void;
}

export function ProfileView({
  profile,
  lang,
  brandName,
  logoText,
  logoUrl,
  isAdmin,
  adminPendingCount,
  openOrderCount,
  savedMethodCount,
  teamCount,
  onToggleLang,
  onOpenDeposit,
  onOpenWithdraw,
  onOpenOrders,
  onOpenPaymentMethods,
  onOpenSupport,
  onOpenFaq,
  onOpenRewards,
  onOpenTeam,
  onOpenSettings,
  onOpenAdmin,
  onShowToast,
  onLogout,
}: ProfileViewProps) {
  const t = getT(lang);
  const [revealEmail, setRevealEmail] = useState(false);

  const primaryRows = [
    {
      key: 'orders',
      icon: ClipboardList,
      label: t.orderHistory,
      meta: openOrderCount > 0 ? `${openOrderCount}` : undefined,
      onClick: onOpenOrders,
    },
    {
      key: 'methods',
      icon: CreditCard,
      label: t.addPaymentMethod,
      meta: savedMethodCount > 0 ? `${savedMethodCount}` : undefined,
      onClick: onOpenPaymentMethods,
    },
    {
      key: 'support',
      icon: Headphones,
      label: t.liveSupport,
      onClick: onOpenSupport,
    },
  ];

  const secondaryRows = [
    {
      key: 'faq',
      icon: HelpCircle,
      label: t.faq,
      onClick: onOpenFaq,
    },
    {
      key: 'rewards',
      icon: Award,
      label: t.newRewards,
      onClick: onOpenRewards,
    },
    {
      key: 'team',
      icon: Users,
      label: t.myTeam,
      meta: teamCount > 0 ? `${teamCount}` : undefined,
      onClick: onOpenTeam,
    },
    {
      key: 'security',
      icon: Shield,
      label: t.accountSecurity,
      onClick: onOpenSettings,
    },
  ];

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-12 lg:gap-6 lg:space-y-0">
      {/* Left profile summary & quick actions */}
      <div className="space-y-3.5 lg:col-span-5">
        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          type="button"
          onClick={() => setRevealEmail((prev) => !prev)}
          className="iep-glass-card w-full flex items-center gap-4 rounded-[24px] p-5 text-left hover:bg-white transition-colors cursor-pointer"
        >
          <div className="relative shrink-0">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#0B5949] to-[#042A22] text-white shadow-sm">
              <User className="h-7 w-7" />
            </div>
            <CheckCircle2 className="h-5 w-5 text-[#0C8C6E] fill-white absolute -bottom-0.5 -right-0.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base font-extrabold text-[#0B221D] truncate">
              {revealEmail ? profile.email : maskEmail(profile.email)}
            </p>
            <p className="mt-0.5 font-display text-sm font-extrabold text-[#064C3F] tabular-nums">
              {formatUsd(profile.balance)} USD
            </p>
          </div>
        </motion.button>

        {/* Deposit / Withdraw dual buttons */}
        <div className="grid grid-cols-2 gap-3">
          <motion.button
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onOpenDeposit}
            className="iep-glass-card flex min-h-[58px] items-center justify-center gap-2.5 rounded-2xl hover:bg-white px-4 py-3 text-base font-bold text-[#0B221D] transition-colors cursor-pointer"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#12A37D] to-[#065E48] text-white shrink-0">
              <ArrowDown className="h-4 w-4 stroke-[2.5]" />
            </span>
            <span>{t.deposit}</span>
          </motion.button>

          <motion.button
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onOpenWithdraw}
            className="iep-glass-card flex min-h-[58px] items-center justify-center gap-2.5 rounded-2xl hover:bg-white px-4 py-3 text-base font-bold text-[#0B221D] transition-colors cursor-pointer"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#F4BE46] to-[#D4830E] text-white shrink-0">
              <ArrowUp className="h-4 w-4 stroke-[2.5]" />
            </span>
            <span>{t.withdraw}</span>
          </motion.button>
        </div>

        {/* Dedicated PWA App Download row */}
        <PWAInstallButton
          lang={lang}
          variant="profile_row"
          brandName={brandName}
          logoText={logoText}
          logoUrl={logoUrl}
          onInstalledToast={onShowToast}
        />

        {/* Language switcher card */}
        <motion.button
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.99 }}
          type="button"
          onClick={onToggleLang}
          className="iep-glass-card w-full flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left hover:bg-white transition-colors min-h-[62px] cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Globe className="h-5 w-5 text-[#064C3F]" />
            <div>
              <p className="text-xs text-[#546E66]">{t.language}</p>
              <p className="text-sm font-bold text-[#0B221D]">{t.langName}</p>
            </div>
          </div>
          <span className="text-xs font-extrabold text-[#064C3F]">{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
        </motion.button>

        {/* Admin Panel Shortcut (visible strictly to verified admin email) */}
        {isAdmin && (
          <motion.button
            whileHover={{ y: -1.5 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onOpenAdmin}
            className="w-full flex items-center justify-between gap-3 rounded-2xl bg-[#04241E] hover:bg-[#083B31] text-white px-4 py-3.5 min-h-[58px] shadow-md transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-[#FDE08D]" />
              <span className="text-sm font-bold">{t.adminPanel}</span>
            </div>
            <div className="flex items-center gap-2">
              {adminPendingCount > 0 && (
                <span className="font-display text-xs font-extrabold text-[#FDE08D] tabular-nums">
                  {adminPendingCount}
                </span>
              )}
              <ChevronRight className="h-4 w-4 text-emerald-200" />
            </div>
          </motion.button>
        )}
      </div>

      {/* Right grouped menu blocks */}
      <div className="space-y-3.5 lg:col-span-7">
        <div className="iep-glass-card rounded-[24px] divide-y divide-[#E4EFEA] overflow-hidden">
          {primaryRows.map((row) => {
            const Icon = row.icon;
            return (
              <motion.button
                key={row.key}
                whileHover={{ x: 2 }}
                type="button"
                onClick={row.onClick}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 min-h-[58px] text-left hover:bg-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E3F2EC] text-[#064C3F]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-bold text-[#0B221D] truncate">{row.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {row.meta && (
                    <span className="text-xs font-bold text-[#064C3F] tabular-nums">
                      {row.meta}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 text-[#6F877F]" />
                </div>
              </motion.button>
            );
          })}
        </div>

        <div className="iep-glass-card rounded-[24px] divide-y divide-[#E4EFEA] overflow-hidden">
          {secondaryRows.map((row) => {
            const Icon = row.icon;
            return (
              <motion.button
                key={row.key}
                whileHover={{ x: 2 }}
                type="button"
                onClick={row.onClick}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 min-h-[58px] text-left hover:bg-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E3F2EC] text-[#064C3F]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-bold text-[#0B221D] truncate">{row.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {row.meta && (
                    <span className="text-xs font-bold text-[#064C3F] tabular-nums">
                      {row.meta}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 text-[#6F877F]" />
                </div>
              </motion.button>
            );
          })}
        </div>

        <motion.button
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.99 }}
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-white/90 border border-[#F2CACA] hover:bg-[#FEF2F2] min-h-[52px] text-sm font-bold text-[#B42318] transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>{t.logout}</span>
        </motion.button>
      </div>
    </div>
  );
}
