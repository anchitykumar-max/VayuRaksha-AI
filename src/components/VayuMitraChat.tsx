import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { PURIFIER_LABELS, VULNERABLE_GROUP_LABELS } from '../data/citiesAndPresets';
import { sendVayuMitraMessage } from '../services/groundingService';
import type {
  AirQualityReading,
  ChatMessage,
  HouseholdProfile,
  Language,
} from '../types/airQuality';
import { sanitizeText } from '../utils/security';

interface VayuMitraChatProps {
  profile: HouseholdProfile;
  reading: AirQualityReading;
  language: Language;
}

export const VayuMitraChat: React.FC<VayuMitraChatProps> = React.memo(
  function VayuMitraChat({ profile, reading, language }) {
    const isHi = language === 'hi';
    const [isOpen, setIsOpen] = useState(false);
    const [input, setInput] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>(() => [
      {
        id: 'welcome-1',
        role: 'assistant',
        text: 'Namaste! I am VayuMitra. I already see your live city AQI, purifier setup, and household risks. Ask me any follow-up question about masks, ventilation timing, DIY filters, or GRAP rules.',
        timestamp: new Date().toISOString(),
        source: 'deterministic',
      },
    ]);

    const scrollRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      if (isOpen) {
        inputRef.current?.focus();
      }
    }, [isOpen]);

    useEffect(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }, [messages, isOpen]);

    useEffect(() => {
      if (!isOpen) {
        return;
      }
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          setIsOpen(false);
        }
      };
      document.addEventListener('keydown', onKeyDown);
      return () => document.removeEventListener('keydown', onKeyDown);
    }, [isOpen]);

    const contextSummary = useMemo(() => {
      const city = isHi ? reading.cityNameHi : reading.cityNameEn;
      const purifier = PURIFIER_LABELS[profile.purifierStatus][language];
      const vuln =
        profile.vulnerableGroups.length > 0
          ? profile.vulnerableGroups
              .slice(0, 2)
              .map((g) => VULNERABLE_GROUP_LABELS[g][language])
              .join(', ')
          : isHi
            ? 'सामान्य परिवार'
            : 'General household';
      return `${city} · AQI ${reading.indianAqi} · ${purifier} · ${vuln}`;
    }, [isHi, language, profile.purifierStatus, profile.vulnerableGroups, reading]);

    const quickPrompts = useMemo(
      () =>
        isHi
          ? [
              'आज दोपहर खिड़कियां कब खोलें?',
              'क्या ₹1,200 में DIY HEPA फ़िल्टर बनाना सुरक्षित है?',
              'मेरे शहर में आज कौन से GRAP नियम लागू हैं?',
            ]
          : [
              'When is it safest to open windows today?',
              'How do I build a ₹1,200 DIY HEPA box safely?',
              'Which GRAP restrictions affect my daily commute?',
            ],
      [isHi]
    );

    const dispatchMessage = useCallback(
      async (rawText: string) => {
        const clean = sanitizeText(rawText, 400);
        if (!clean || isSending) {
          return;
        }
        const userMsg: ChatMessage = {
          id: `usr-${Date.now()}`,
          role: 'user',
          text: clean,
          timestamp: new Date().toISOString(),
        };
        const updatedHistory = [...messages, userMsg];
        setMessages(updatedHistory);
        setInput('');
        setIsSending(true);
        try {
          const reply = await sendVayuMitraMessage(
            clean,
            updatedHistory,
            profile,
            reading,
            language
          );
          setMessages((prev) => [...prev, reply]);
        } finally {
          setIsSending(false);
        }
      },
      [isSending, language, messages, profile, reading]
    );

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void dispatchMessage(input);
    };

    if (!isOpen) {
      return (
        <div className="fixed bottom-4 right-4 z-40">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label={isHi ? 'वायुमित्र चैटबॉट खोलें' : 'Open VayuMitra AI Assistant'}
            className="inline-flex min-h-[46px] items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-teal-800"
          >
            <MessageSquare aria-hidden="true" className="h-4 w-4" />
            <span>{isHi ? 'वायुमित्र AI सहायक' : 'Ask VayuMitra AI'}</span>
          </button>
        </div>
      );
    }

    return (
      <aside
        aria-label={isHi ? 'वायुमित्र AI चैटबॉट' : 'VayuMitra AI Chatbot'}
        className="fixed bottom-4 right-4 z-40 flex h-[540px] max-h-[82vh] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
      >
        {/* Chat Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight">
              {isHi ? 'वायुमित्र (VayuMitra AI)' : 'VayuMitra AI Assistant'}
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-slate-300" title={contextSummary}>
              {contextSummary}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={isHi ? 'चैट बंद करें' : 'Close VayuMitra chat'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {/* Message List */}
        <div
          ref={scrollRef}
          aria-live="polite"
          className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-teal-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-800'
                }`}
              >
                <p>{msg.text}</p>
              </div>
            </div>
          ))}
          {isSending && (
            <div className="flex justify-start">
              <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-500">
                {isHi ? 'वायुमित्र उत्तर तैयार कर रहा है...' : 'VayuMitra is responding...'}
              </div>
            </div>
          )}
        </div>

        {/* Starter Quick Prompts */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 bg-white px-3 py-2">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void dispatchMessage(prompt)}
              disabled={isSending}
              className="shrink-0 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-teal-600 hover:text-teal-900 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
        >
          <label htmlFor="vayumitra-input" className="sr-only">
            {isHi ? 'वायुमित्र से सवाल पूछें' : 'Ask VayuMitra a question'}
          </label>
          <input
            ref={inputRef}
            id="vayumitra-input"
            type="text"
            maxLength={400}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isHi
                ? 'मास्क, प्यूरीफायर या GRAP के बारे में पूछें...'
                : 'Ask about masks, purifiers, or GRAP rules...'
            }
            className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            aria-label={isHi ? 'संदेश भेजें' : 'Send message'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send aria-hidden="true" className="h-4 w-4" />
          </button>
        </form>
      </aside>
    );
  }
);
