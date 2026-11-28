import React from 'react';
import { ShieldCheck, Trash2 } from 'lucide-react';
import { UI_COPY } from '../data/citiesAndPresets';
import type { EncryptionStatus, Language } from '../types/airQuality';

interface HeaderProps {
  language: Language;
  isGenerating: boolean;
  encryptionStatus: EncryptionStatus;
  onGeneratePlan: () => void;
  onWipeEncryptedData: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(function Header({
  language,
  isGenerating,
  encryptionStatus,
  onGeneratePlan,
  onWipeEncryptedData,
}) {
  const copy = UI_COPY[language];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:gap-6 lg:px-8">
        <a
          href="#top"
          className="shrink-0 whitespace-nowrap font-display text-lg font-bold tracking-tight text-slate-900"
        >
          VayuRaksha AI
        </a>

        <nav
          aria-label={language === 'hi' ? 'मुख्य नेविगेशन' : 'Primary navigation'}
          className="hidden items-center gap-5 text-sm font-medium text-slate-600 xl:flex"
        >
          <a
            href="#live-aqi"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
          >
            {copy.navLiveAqi}
          </a>
          <a
            href="#safe-zones"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
          >
            {copy.navSafeZones}
          </a>
          <a
            href="#grap-feed"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
          >
            {copy.navGrapFeed}
          </a>
          <a
            href="#action-plan"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
          >
            {copy.navActionPlan}
          </a>
          <a
            href="#rwa-kit"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
          >
            {copy.navRwaKit}
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          <div
            aria-label={copy.aesBadgeLabel}
            title={
              encryptionStatus.active
                ? 'Browser-native Web Crypto API AES-GCM 256-bit local storage protection active'
                : 'Local storage protection active'
            }
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 md:inline-flex"
          >
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>{copy.aesBadgeLabel}</span>
          </div>

          <button
            type="button"
            onClick={onWipeEncryptedData}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-900"
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{copy.wipeEncryptedData}</span>
            <span className="sm:hidden">{language === 'hi' ? 'मिटाएं' : 'Wipe'}</span>
          </button>

          <button
            type="button"
            onClick={onGeneratePlan}
            disabled={isGenerating}
            className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 sm:px-4 sm:text-sm"
          >
            {isGenerating ? copy.generatingPlanBtn : copy.headerCta}
          </button>
        </div>
      </div>
    </header>
  );
});
