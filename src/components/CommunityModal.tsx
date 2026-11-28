import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { UI_COPY } from '../data/citiesAndPresets';
import type { Language, RwaActionKit } from '../types/airQuality';

interface CommunityModalProps {
  isOpen: boolean;
  language: Language;
  rwaKit: RwaActionKit;
  onClose: () => void;
}

export const CommunityModal: React.FC<CommunityModalProps> = React.memo(
  function CommunityModal({ isOpen, language, rwaKit, onClose }) {
    const copy = UI_COPY[language];
    const [noticeLang, setNoticeLang] = useState<Language>(language);
    const [copied, setCopied] = useState(false);
    const closeBtnRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
      setNoticeLang(language);
    }, [language]);

    useEffect(() => {
      if (!isOpen) {
        return;
      }
      closeBtnRef.current?.focus();
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          onClose();
        }
      };
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) {
      return null;
    }

    const activeNotice =
      noticeLang === 'hi' ? rwaKit.whatsappNoticeHi : rwaKit.whatsappNoticeEn;

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(activeNotice);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      } catch {
        setCopied(false);
      }
    };

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rwa-modal-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
            <div>
              <h2
                id="rwa-modal-title"
                className="text-lg font-bold tracking-tight text-slate-900"
              >
                {copy.rwaModalTitle}
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">{copy.rwaModalSubtitle}</p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label={copy.closeModalBtn}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <div className="overflow-y-auto px-6 py-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Notice language"
                className="inline-flex rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={noticeLang === 'en'}
                  onClick={() => setNoticeLang('en')}
                  className={`min-h-[36px] whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    noticeLang === 'en'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  English Circular
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={noticeLang === 'hi'}
                  onClick={() => setNoticeLang('hi')}
                  className={`min-h-[36px] whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    noticeLang === 'hi'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  हिन्दी परिपत्र
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
              >
                {copied ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span>
                  {copied
                    ? copy.copiedLabel
                    : noticeLang === 'hi'
                      ? copy.copyHindiBtn
                      : copy.copyEnglishBtn}
                </span>
              </button>
            </div>

            <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800">
              {activeNotice}
            </pre>

            <div className="border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-slate-900">
                {copy.rwaChecklistHeading}
              </h3>
              <ul className="mt-2.5 space-y-2 text-sm text-slate-700">
                {rwaKit.actionChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-teal-800"
                    >
                      0{idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100"
            >
              {copy.closeModalBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }
);
