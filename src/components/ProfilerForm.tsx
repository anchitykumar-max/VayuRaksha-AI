import React, { useCallback } from 'react';
import {
  COMMUTE_LABELS,
  ENERGY_WASTE_LABELS,
  INDIAN_CITIES,
  INDOOR_HABIT_LABELS,
  PURIFIER_LABELS,
  UI_COPY,
  VULNERABLE_GROUP_LABELS,
} from '../data/citiesAndPresets';
import type {
  CityId,
  CommuteMode,
  EnergyWasteHabit,
  HouseholdProfile,
  IndoorHabit,
  Language,
  PurifierStatus,
  VulnerableGroup,
} from '../types/airQuality';
import { sanitizeNumber, sanitizeText } from '../utils/security';

interface ProfilerFormProps {
  profile: HouseholdProfile;
  language: Language;
  isGenerating: boolean;
  onChangeProfile: (next: HouseholdProfile) => void;
  onCityChange: (cityId: CityId) => void;
  onSubmit: () => void;
}

const VULNERABLE_KEYS: readonly VulnerableGroup[] = [
  'infants',
  'elderly',
  'asthma_copd',
  'pregnant',
  'school_kids',
];

const PURIFIER_KEYS: readonly PurifierStatus[] = ['none', 'budget_diy', 'hepa'];

const COMMUTE_KEYS: readonly CommuteMode[] = [
  'petrol_diesel_car',
  'two_wheeler',
  'metro_ev',
  'wfh',
];

const INDOOR_KEYS: readonly IndoorHabit[] = [
  'agarbatti_dhoop',
  'gas_no_chimney',
  'dry_sweeping',
  'peak_ventilation',
];

const ENERGY_KEYS: readonly EnergyWasteHabit[] = [
  'leaf_waste_burning',
  'diesel_backup',
  'unsegregated_waste',
  'composting_solar',
];

export const ProfilerForm: React.FC<ProfilerFormProps> = React.memo(function ProfilerForm({
  profile,
  language,
  isGenerating,
  onChangeProfile,
  onCityChange,
  onSubmit,
}) {
  const copy = UI_COPY[language];

  const toggleVulnerable = useCallback(
    (group: VulnerableGroup) => {
      const exists = profile.vulnerableGroups.includes(group);
      const next = exists
        ? profile.vulnerableGroups.filter((g) => g !== group)
        : [...profile.vulnerableGroups, group];
      onChangeProfile({ ...profile, vulnerableGroups: next });
    },
    [profile, onChangeProfile]
  );

  const toggleIndoorHabit = useCallback(
    (habit: IndoorHabit) => {
      const exists = profile.indoorHabits.includes(habit);
      const next = exists
        ? profile.indoorHabits.filter((h) => h !== habit)
        : [...profile.indoorHabits, habit];
      onChangeProfile({ ...profile, indoorHabits: next });
    },
    [profile, onChangeProfile]
  );

  const toggleEnergyHabit = useCallback(
    (habit: EnergyWasteHabit) => {
      const exists = profile.energyWasteHabits.includes(habit);
      const next = exists
        ? profile.energyWasteHabits.filter((h) => h !== habit)
        : [...profile.energyWasteHabits, habit];
      onChangeProfile({ ...profile, energyWasteHabits: next });
    },
    [profile, onChangeProfile]
  );

  const handleFormSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      onSubmit();
    },
    [onSubmit]
  );

  return (
    <section
      id="household-profiler"
      aria-labelledby="profiler-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="border-b border-slate-200 pb-4">
        <h2
          id="profiler-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          {copy.profilerTitle}
        </h2>
        <p className="mt-1 text-sm text-slate-600">{copy.profilerSubtitle}</p>
      </div>

      <form onSubmit={handleFormSubmit} className="mt-5 space-y-6">
        {/* City Selector */}
        <div>
          <label
            htmlFor="city-select"
            className="block text-sm font-semibold text-slate-800"
          >
            {copy.cityFieldLabel}
          </label>
          <select
            id="city-select"
            value={profile.cityId}
            onChange={(e) => onCityChange(e.target.value as CityId)}
            className="mt-2 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition-colors hover:border-slate-400"
          >
            {INDIAN_CITIES.map((city) => (
              <option key={city.id} value={city.id}>
                {language === 'hi'
                  ? `${city.nameHi} (${city.stateHi})`
                  : `${city.nameEn} (${city.stateEn})`}
              </option>
            ))}
          </select>
        </div>

        {/* Vulnerable Household Members */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            {copy.vulnerableFieldLabel}
          </legend>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {VULNERABLE_KEYS.map((key) => {
              const checked = profile.vulnerableGroups.includes(key);
              return (
                <label
                  key={key}
                  className={`flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    checked
                      ? 'border-teal-700 bg-teal-50/70 font-medium text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleVulnerable(key)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>{VULNERABLE_GROUP_LABELS[key][language]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Air Purifier Status */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            {copy.purifierFieldLabel}
          </legend>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
            {PURIFIER_KEYS.map((status) => {
              const active = profile.purifierStatus === status;
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeProfile({ ...profile, purifierStatus: status })}
                  className={`min-h-[40px] whitespace-nowrap rounded-md px-2 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {PURIFIER_LABELS[status][language]}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Commute Mode & Distance */}
        <div className="space-y-4">
          <fieldset>
            <legend className="text-sm font-semibold text-slate-800">
              {copy.commuteFieldLabel}
            </legend>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {COMMUTE_KEYS.map((mode) => {
                const active = profile.commuteMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeProfile({ ...profile, commuteMode: mode })}
                    className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors sm:text-sm ${
                      active
                        ? 'border-teal-700 bg-teal-50/70 font-semibold text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {COMMUTE_LABELS[mode][language]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="commute-km"
                className="text-sm font-semibold text-slate-800"
              >
                {copy.distanceFieldLabel}
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-teal-800">
                {profile.dailyCommuteKm} km
              </span>
            </div>
            <input
              id="commute-km"
              type="range"
              min={0}
              max={100}
              step={2}
              value={profile.dailyCommuteKm}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  dailyCommuteKm: sanitizeNumber(e.target.value, 0, 100, 20),
                })
              }
              className="mt-2 h-2 w-full cursor-pointer accent-teal-700"
            />
          </div>
        </div>

        {/* Indoor Habits */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            {copy.indoorHabitsFieldLabel}
          </legend>
          <div className="mt-2.5 space-y-2">
            {INDOOR_KEYS.map((habit) => {
              const checked = profile.indoorHabits.includes(habit);
              return (
                <label
                  key={habit}
                  className={`flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    checked
                      ? 'border-teal-700 bg-teal-50/70 font-medium text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleIndoorHabit(habit)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>{INDOOR_HABIT_LABELS[habit][language]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Energy & Waste Habits */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            {copy.energyWasteFieldLabel}
          </legend>
          <div className="mt-2.5 space-y-2">
            {ENERGY_KEYS.map((habit) => {
              const checked = profile.energyWasteHabits.includes(habit);
              return (
                <label
                  key={habit}
                  className={`flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    checked
                      ? 'border-teal-700 bg-teal-50/70 font-medium text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleEnergyHabit(habit)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>{ENERGY_WASTE_LABELS[habit][language]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Optional RWA / Society Name */}
        <div>
          <label
            htmlFor="society-name-input"
            className="block text-sm font-semibold text-slate-800"
          >
            {copy.societyNameFieldLabel}
          </label>
          <input
            id="society-name-input"
            type="text"
            maxLength={80}
            value={profile.societyName}
            placeholder={copy.societyNamePlaceholder}
            onChange={(e) =>
              onChangeProfile({
                ...profile,
                societyName: sanitizeText(e.target.value, 80),
              })
            }
            className="mt-2 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <button
          type="submit"
          disabled={isGenerating}
          className="min-h-[46px] w-full rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isGenerating ? copy.generatingPlanBtn : copy.generatePlanBtn}
        </button>
      </form>
    </section>
  );
});
