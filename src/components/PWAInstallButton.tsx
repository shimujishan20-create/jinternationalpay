import { useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types';
import { MuktaEmblem } from './Illustrations';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'compact' | 'header_icon' | 'sidebar_card' | 'profile_row' | 'hero_light';
  brandName?: string;
  logoText?: string;
  logoUrl?: string;
  onInstalledToast?: (message: string) => void;
}

export function PWAInstallButton({
  lang,
  variant = 'compact',
  brandName = 'International Earning Pay',
  logoText = 'IEP',
  logoUrl = '',
  onInstalledToast,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Hide install triggers automatically once already launched as standalone PWA
  if (isInstalled) {
    return null;
  }

  const label = lang === 'bn' ? 'অ্যাপ ডাউনলোড' : 'Download App';
  const shortLabel = lang === 'bn' ? 'অ্যাপ' : 'App';
  const subLabel = isInstallable
    ? lang === 'bn'
      ? '১ ক্লিকে ইনস্টল করুন'
      : 'Install with 1 tap'
    : lang === 'bn'
    ? 'মোবাইল PWA অ্যাপ'
    : 'Install mobile app';

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onInstalledToast?.(
          lang === 'bn'
            ? 'অ্যাপ ইনস্টল শুরু হয়েছে!'
            : 'App installation started!'
        );
        return;
      }
      if (outcome === 'dismissed') return;
    }
    setShowGuide(true);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  const handleCopyUrl = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(currentUrl).then(() => {
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2000);
      });
    }
  };

  return (
    <>
      {variant === 'compact' && (
        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => void handleClick()}
          className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#074A3D] hover:bg-[#05382E] px-3 py-1.5 text-xs font-bold text-white shadow-[0_6px_16px_-6px_rgba(6,59,50,0.45)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[#F7CC66]" />
          <span>{label}</span>
        </motion.button>
      )}

      {variant === 'header_icon' && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => void handleClick()}
          aria-label={label}
          title={label}
          className="flex h-[38px] items-center gap-1.5 rounded-xl bg-[#074A3D] hover:bg-[#05382E] px-2.5 sm:px-3 text-white shadow-[0_4px_12px_-4px_rgba(6,59,50,0.4)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[#F7CC66] shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold">{shortLabel}</span>
        </motion.button>
      )}

      {variant === 'hero_light' && (
        <motion.button
          type="button"
          whileHover={{ y: -2, scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => void handleClick()}
          className="inline-flex min-h-[46px] items-center gap-2.5 rounded-2xl bg-[#F4C553] hover:bg-[#F7CF6C] px-5 py-2.5 text-sm font-extrabold text-[#062922] shadow-[0_12px_28px_-10px_rgba(244,197,83,0.6)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4 stroke-[2.6]" />
          <span>{label}</span>
        </motion.button>
      )}

      {variant === 'sidebar_card' && (
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => void handleClick()}
          className="mt-2.5 w-full flex items-center justify-between gap-2.5 rounded-2xl bg-gradient-to-r from-[#063B32] via-[#0A594A] to-[#0E725E] p-3 text-left text-white shadow-[0_10px_24px_-12px_rgba(6,59,50,0.55)] cursor-pointer relative overflow-hidden"
        >
          <span className="iep-sheen-layer pointer-events-none" aria-hidden="true" />
          <div className="flex items-center gap-2.5 min-w-0 relative z-10">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4C553]/20 border border-[#F4C553]/40 text-[#FDE08D]">
              <Download className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-white truncate">{label}</p>
              <p className="text-[11px] text-emerald-100/80 truncate">{subLabel}</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#FDE08D] relative z-10" />
        </motion.button>
      )}

      {variant === 'profile_row' && (
        <motion.button
          type="button"
          whileHover={{ x: 2 }}
          whileTap={{ scale: 0.99 }}
          onClick={() => void handleClick()}
          className="w-full flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#063B32] to-[#0C6553] text-white px-4 py-3.5 min-h-[60px] shadow-[0_10px_24px_-14px_rgba(6,59,50,0.6)] transition-all cursor-pointer relative overflow-hidden"
        >
          <span className="iep-sheen-layer pointer-events-none" aria-hidden="true" />
          <div className="flex items-center gap-3 min-w-0 relative z-10">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4C553] text-[#052922]">
              <Smartphone className="h-4 w-4 stroke-[2.3]" />
            </span>
            <div className="min-w-0 text-left">
              <p className="text-sm font-extrabold text-white truncate">{label}</p>
              <p className="text-[11px] text-emerald-100/85 truncate">{subLabel}</p>
            </div>
          </div>
          <Download className="h-4 w-4 shrink-0 text-[#FDE08D] relative z-10" />
        </motion.button>
      )}

      {/* Guided PWA Install Sheet (iOS Safari, iframe preview, or manual Chrome install) */}
      <AnimatePresence>
        {showGuide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowGuide(false)}
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#031F1A]/60 backdrop-blur-sm p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 32, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={label}
              className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#F7FBF9] border border-white p-6 shadow-2xl pb-safe"
            >
              <div className="sm:hidden w-10 h-1.5 rounded-full bg-[#C7DCD4] mx-auto mb-4" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MuktaEmblem
                    size={50}
                    shape="rounded"
                    logoText={logoText}
                    logoUrl={logoUrl}
                    animated
                    className="shrink-0 shadow-md"
                  />
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-[#0B221D] truncate">
                      {brandName}
                    </h3>
                    <p className="text-xs font-medium text-[#4D665E]">
                      {lang === 'bn'
                        ? 'ফুল-স্ক্রিন মোবাইল অ্যাপ (PWA)'
                        : 'Full-screen mobile app (PWA)'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#415750] hover:bg-[#E7F2EE] cursor-pointer shrink-0"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-5 space-y-2.5 text-sm text-[#17332C]">
                  <li className="flex items-start gap-3 rounded-2xl bg-white p-3.5 border border-[#E2EFEA]">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#074A3D] text-xs font-extrabold text-white">
                      1
                    </span>
                    <span className="leading-relaxed">
                      {lang === 'bn' ? (
                        <>
                          Safari ব্রাউজারের নিচের{' '}
                          <strong className="inline-flex items-center gap-1 text-[#074A3D]">
                            Share <Share className="h-3.5 w-3.5" />
                          </strong>{' '}
                          বাটনে ট্যাপ করুন।
                        </>
                      ) : (
                        <>
                          Tap the{' '}
                          <strong className="inline-flex items-center gap-1 text-[#074A3D]">
                            Share <Share className="h-3.5 w-3.5" />
                          </strong>{' '}
                          button in your Safari toolbar.
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3 rounded-2xl bg-white p-3.5 border border-[#E2EFEA]">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#074A3D] text-xs font-extrabold text-white">
                      2
                    </span>
                    <span className="leading-relaxed">
                      {lang === 'bn' ? (
                        <>
                          নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                        </>
                      ) : (
                        <>
                          Scroll down and select <strong>Add to Home Screen</strong>.
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-3 rounded-2xl bg-white p-3.5 border border-[#E2EFEA]">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#074A3D] text-xs font-extrabold text-white">
                      3
                    </span>
                    <span className="leading-relaxed">
                      {lang === 'bn' ? (
                        <>
                          ডানদিকের উপরে <strong>Add</strong> চাপলেই অ্যাপটি হোম স্ক্রিনে যুক্ত হবে।
                        </>
                      ) : (
                        <>
                          Tap <strong>Add</strong> at the top right to install on your home screen.
                        </>
                      )}
                    </span>
                  </li>
                </ol>
              ) : (
                <div className="mt-5 space-y-3">
                  {isInIframe && (
                    <div className="rounded-2xl bg-[#FFF7E3] border border-[#F3DA99] px-4 py-3 text-xs font-medium text-[#5D3C04] leading-relaxed">
                      {lang === 'bn'
                        ? 'সরাসরি ১-ক্লিক ইনস্টল পপআপ দেখতে অ্যাপটি প্রথমে আপনার ব্রাউজারের নতুন ট্যাবে খুলুন।'
                        : 'To trigger the native 1-tap install prompt, open this app directly in a new browser tab first.'}
                    </div>
                  )}

                  <ol className="space-y-2.5 text-sm text-[#17332C]">
                    <li className="flex items-start gap-3 rounded-2xl bg-white p-3.5 border border-[#E2EFEA]">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#074A3D] text-xs font-extrabold text-white">
                        1
                      </span>
                      <span className="leading-relaxed">
                        {lang === 'bn'
                          ? 'Chrome বা Edge ব্রাউজারে অ্যাপটির লিংক খুলুন।'
                          : 'Open this website in Chrome or Edge.'}
                      </span>
                    </li>
                    <li className="flex items-start gap-3 rounded-2xl bg-white p-3.5 border border-[#E2EFEA]">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#074A3D] text-xs font-extrabold text-white">
                        2
                      </span>
                      <span className="leading-relaxed">
                        {lang === 'bn' ? (
                          <>
                            উপরের ডানপাশের <strong>⋮ মেনু</strong> (বা অ্যাড্রেস বারের ইনস্টল আইকন) চাপুন।
                          </>
                        ) : (
                          <>
                            Tap the top-right <strong>⋮ menu</strong> (or install icon in the address bar).
                          </>
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-3 rounded-2xl bg-white p-3.5 border border-[#E2EFEA]">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#074A3D] text-xs font-extrabold text-white">
                        3
                      </span>
                      <span className="leading-relaxed">
                        {lang === 'bn' ? (
                          <>
                            <strong>Install app</strong> বা <strong>Add to Home screen</strong> চাপলেই অ্যাপটি ডাউনলোড ও ইনস্টল হয়ে যাবে।
                          </>
                        ) : (
                          <>
                            Tap <strong>Install app</strong> or <strong>Add to Home screen</strong> to finish.
                          </>
                        )}
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
                {isInIframe && (
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[46px] rounded-xl bg-[#074A3D] hover:bg-[#05382E] px-4 text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="h-4 w-4 text-[#F7CC66]" />
                    <span>{lang === 'bn' ? 'নতুন ট্যাবে খুলুন' : 'Open Full Site'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#E4F1EC] hover:bg-[#D5E9E2] px-4 text-xs sm:text-sm font-bold text-[#0B221D] flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedUrl ? <Check className="h-4 w-4 text-[#074A3D]" /> : <Copy className="h-4 w-4" />}
                  <span>
                    {copiedUrl
                      ? lang === 'bn'
                        ? 'লিংক কপি হয়েছে'
                        : 'Link Copied'
                      : lang === 'bn'
                      ? 'লিংক কপি করুন'
                      : 'Copy App Link'}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 18 }}
          role="status"
          className="fixed bottom-20 lg:bottom-5 left-4 z-[65] flex items-center gap-2 rounded-xl bg-[#9A5B06] px-3.5 py-2 text-xs font-bold text-white shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            {lang === 'bn'
              ? 'অফলাইন মোড — সংরক্ষিত ডেটা দেখানো হচ্ছে'
              : 'Offline mode — showing cached view'}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
