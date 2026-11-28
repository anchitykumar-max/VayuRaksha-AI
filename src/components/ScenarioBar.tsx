import React from 'react';
import { SCENARIO_PRESETS, UI_COPY } from '../data/citiesAndPresets';
import type { Language, ScenarioPreset } from '../types/airQuality';

interface ScenarioBarProps {
  language: Language;
  activePresetId: string | null;
  onSelectPreset: (preset: ScenarioPreset) => void;
}

export const ScenarioBar: React.FC<ScenarioBarProps> = React.memo(function ScenarioBar({
  language,
  activePresetId,
  onSelectPreset,
}) {
  const copy = UI_COPY[language];

  return (
    <section
      aria-labelledby="scenarios-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2
          id="scenarios-heading"
          className="text-base font-bold tracking-tight text-slate-900 sm:text-lg"
        >
          {copy.presetsHeading}
        </h2>
        <p className="text-sm text-slate-600">{copy.presetsSubtext}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SCENARIO_PRESETS.map((preset) => {
          const isActive = activePresetId === preset.id;
          const title = language === 'hi' ? preset.shortTitleHi : preset.shortTitleEn;
          const subtitle = language === 'hi' ? preset.subtitleHi : preset.subtitleEn;

          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectPreset(preset)}
              className={`group flex min-h-[96px] flex-col justify-between rounded-lg border p-4 text-left transition-colors ${
                isActive
                  ? 'border-teal-700 bg-teal-50/70 text-slate-900'
                  : 'border-slate-200 bg-slate-50/50 text-slate-900 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold leading-snug text-slate-900">
                  {title}
                </span>
                <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-rose-800">
                  {preset.targetAqiLabel}
                </span>
              </div>
              <span className="mt-2 text-xs leading-relaxed text-slate-600">
                {subtitle}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
});
