import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS } from '../data/citiesAndPresets';
import type { AirQualityReading, HouseholdProfile, RoutineSwap } from '../types/airQuality';
import {
  calculateCigaretteEquivalent,
  calculateEffectiveIndoorPm25,
  calculateImpactTotals,
  calculateIndianAQI,
  calculateIndoorExposureMultiplier,
  calculateRoutineSwaps,
  getAQICategory,
} from './impactCalculator';

const mockReading: AirQualityReading = {
  cityId: 'delhi-anand-vihar',
  cityNameEn: 'New Delhi — Anand Vihar',
  cityNameHi: 'नई दिल्ली — आनंद विहार',
  pm25: 385,
  pm10: 540,
  no2: 112,
  usAqi: 425,
  indianAqi: 460,
  severity: 'severe',
  source: 'preset',
  fetchedAt: '2026-11-27T08:00:00.000Z',
};

describe('impactCalculator — CPCB AQI boundary values & sub-index dominance', () => {
  it('handles zero, negative, NaN, and Infinity inputs safely without crashing', () => {
    expect(calculateIndianAQI(0, 0, 0)).toBe(0);
    expect(calculateIndianAQI(-50, -100, -20)).toBe(0);
    expect(calculateIndianAQI(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY)).toBe(0);
    expect(calculateCigaretteEquivalent(0)).toBe(0);
    expect(calculateCigaretteEquivalent(-22)).toBe(0);
    expect(calculateCigaretteEquivalent(Number.NaN)).toBe(0);
    expect(calculateCigaretteEquivalent(100, -2)).toBe(0);
    expect(calculateCigaretteEquivalent(100, 0)).toBe(0);
    expect(calculateCigaretteEquivalent(Number.POSITIVE_INFINITY, 1)).toBe(0);
  });

  it('hits exact CPCB NAQI breakpoint boundaries (0, 50, 100, 200, 300, 400, 500, 500+)', () => {
    expect(calculateIndianAQI(0, 0, 0)).toBe(0);
    expect(calculateIndianAQI(30, 0, 0)).toBe(50);
    expect(calculateIndianAQI(60, 0, 0)).toBe(100);
    expect(calculateIndianAQI(90, 0, 0)).toBe(200);
    expect(calculateIndianAQI(120, 0, 0)).toBe(300);
    expect(calculateIndianAQI(250, 0, 0)).toBe(400);
    expect(calculateIndianAQI(500, 0, 0)).toBe(500);
    expect(calculateIndianAQI(950, 1200, 900)).toBe(500);
  });

  it('selects the highest sub-index when PM10 or NO2 dominates over PM2.5', () => {
    // PM10 = 350 -> sub-index 300, while PM2.5 = 10 -> sub-index 17
    expect(calculateIndianAQI(10, 350, 10)).toBe(300);
    // NO2 = 400 -> sub-index 400, while PM2.5 and PM10 are low
    expect(calculateIndianAQI(10, 20, 400)).toBe(400);
    // Out-of-scale PM10 and NO2 clamp cleanly at 500
    expect(calculateIndianAQI(5, 900, 5)).toBe(500);
    expect(calculateIndianAQI(5, 5, 950)).toBe(500);
  });

  it('maps exact AQI boundary thresholds (0, 50, 51, 100, 200, 300, 400, 500+) to bilingual categories', () => {
    expect(getAQICategory(-15).severity).toBe('good');
    expect(getAQICategory(0).severity).toBe('good');
    expect(getAQICategory(50).severity).toBe('good');
    expect(getAQICategory(51).severity).toBe('satisfactory');
    expect(getAQICategory(100).severity).toBe('satisfactory');
    expect(getAQICategory(101).severity).toBe('moderate');
    expect(getAQICategory(200).severity).toBe('moderate');
    expect(getAQICategory(201).severity).toBe('poor');
    expect(getAQICategory(300).severity).toBe('poor');
    expect(getAQICategory(301).severity).toBe('very_poor');
    expect(getAQICategory(400).severity).toBe('very_poor');
    expect(getAQICategory(401).severity).toBe('severe');
    expect(getAQICategory(500).severity).toBe('severe');
    expect(getAQICategory(750).severity).toBe('severe');
    expect(getAQICategory(Number.NaN).severity).toBe('good');
    expect(getAQICategory(460).labelHi).toBe('गंभीर');
    expect(getAQICategory(50).labelEn).toBe('Good');
  });

  it('computes Berkeley Earth cigarette equivalent (~22 ug/m3 = 1 cigarette)', () => {
    expect(calculateCigaretteEquivalent(22)).toBe(1);
    expect(calculateCigaretteEquivalent(220)).toBe(10);
    expect(calculateCigaretteEquivalent(110, 0.5)).toBe(2.5);
  });
});

describe('impactCalculator — indoor exposure & all routine swap branches', () => {
  it('applies lower indoor exposure multiplier for HEPA vs DIY vs no purifier and caps at 1.45', () => {
    const baseProfile: HouseholdProfile = {
      ...SCENARIO_PRESETS[0].profile,
      indoorHabits: [],
    };
    const noPurifier = calculateIndoorExposureMultiplier({ ...baseProfile, purifierStatus: 'none' });
    const diyPurifier = calculateIndoorExposureMultiplier({ ...baseProfile, purifierStatus: 'budget_diy' });
    const hepaPurifier = calculateIndoorExposureMultiplier({ ...baseProfile, purifierStatus: 'hepa' });

    expect(hepaPurifier).toBe(0.35);
    expect(diyPurifier).toBe(0.62);
    expect(noPurifier).toBe(0.9);
    expect(calculateEffectiveIndoorPm25(200, { ...baseProfile, purifierStatus: 'hepa' })).toBe(70);
    expect(calculateEffectiveIndoorPm25(-50, { ...baseProfile, purifierStatus: 'none' })).toBe(0);

    // Verify every indoor habit adds penalty and total never exceeds cap
    const maxSmoky: HouseholdProfile = {
      ...baseProfile,
      purifierStatus: 'none',
      indoorHabits: ['agarbatti_dhoop', 'gas_no_chimney', 'dry_sweeping', 'peak_ventilation'],
    };
    expect(calculateIndoorExposureMultiplier(maxSmoky)).toBeLessThanOrEqual(1.45);
    expect(calculateIndoorExposureMultiplier(maxSmoky)).toBeGreaterThan(1.3);
  });

  it('covers all commute branches (car, two-wheeler, metro/ev, wfh, zero distance) in EN & HI', () => {
    const base = SCENARIO_PRESETS[0].profile;

    const carEn = calculateRoutineSwaps(
      { ...base, commuteMode: 'petrol_diesel_car', dailyCommuteKm: 0 },
      mockReading,
      'en'
    );
    const carHi = calculateRoutineSwaps(
      { ...base, commuteMode: 'petrol_diesel_car', dailyCommuteKm: 30 },
      mockReading,
      'hi'
    );
    expect(carEn[0].id).toBe('swap-commute-car');
    expect(carEn[0].co2SavedGramsPerDay).toBeGreaterThan(0);
    expect(carHi[0].title).toContain('कार');

    const bikeEn = calculateRoutineSwaps(
      { ...base, commuteMode: 'two_wheeler', dailyCommuteKm: 20 },
      mockReading,
      'en'
    );
    const bikeHi = calculateRoutineSwaps(
      { ...base, commuteMode: 'two_wheeler', dailyCommuteKm: 20 },
      mockReading,
      'hi'
    );
    expect(bikeEn[0].id).toBe('swap-commute-bike');
    expect(bikeHi[0].title).toContain('टू-व्हीलर');

    const metroEn = calculateRoutineSwaps(
      { ...base, commuteMode: 'metro_ev', dailyCommuteKm: 15 },
      mockReading,
      'en'
    );
    const wfhHi = calculateRoutineSwaps(
      { ...base, commuteMode: 'wfh', dailyCommuteKm: 0 },
      mockReading,
      'hi'
    );
    expect(metroEn[0].id).toBe('swap-commute-batch');
    expect(wfhHi[0].id).toBe('swap-commute-batch');
  });

  it('covers all indoor habit branches (incense, gas_no_chimney, default wet mop) in EN & HI', () => {
    const base = SCENARIO_PRESETS[0].profile;

    const incenseEn = calculateRoutineSwaps({ ...base, indoorHabits: ['agarbatti_dhoop'] }, mockReading, 'en');
    const incenseHi = calculateRoutineSwaps({ ...base, indoorHabits: ['agarbatti_dhoop'] }, mockReading, 'hi');
    expect(incenseEn[1].id).toBe('swap-indoor-incense');
    expect(incenseHi[1].id).toBe('swap-indoor-incense');

    const kitchenEn = calculateRoutineSwaps({ ...base, indoorHabits: ['gas_no_chimney'] }, mockReading, 'en');
    const kitchenHi = calculateRoutineSwaps({ ...base, indoorHabits: ['gas_no_chimney'] }, mockReading, 'hi');
    expect(kitchenEn[1].id).toBe('swap-indoor-kitchen');
    expect(kitchenHi[1].id).toBe('swap-indoor-kitchen');

    const mopEn = calculateRoutineSwaps({ ...base, indoorHabits: ['dry_sweeping'] }, mockReading, 'en');
    const mopHi = calculateRoutineSwaps({ ...base, indoorHabits: [] }, mockReading, 'hi');
    expect(mopEn[1].id).toBe('swap-indoor-wetmop');
    expect(mopHi[1].id).toBe('swap-indoor-wetmop');
  });

  it('covers all energy/waste branches (leaf burning, diesel backup, default heating) in EN & HI', () => {
    const base = SCENARIO_PRESETS[0].profile;

    const leafEn = calculateRoutineSwaps({ ...base, energyWasteHabits: ['leaf_waste_burning'] }, mockReading, 'en');
    const leafHi = calculateRoutineSwaps({ ...base, energyWasteHabits: ['leaf_waste_burning'] }, mockReading, 'hi');
    expect(leafEn[2].id).toBe('swap-rwa-compost');
    expect(leafHi[2].id).toBe('swap-rwa-compost');

    const dgEn = calculateRoutineSwaps({ ...base, energyWasteHabits: ['diesel_backup'] }, mockReading, 'en');
    const dgHi = calculateRoutineSwaps({ ...base, energyWasteHabits: ['diesel_backup'] }, mockReading, 'hi');
    expect(dgEn[2].id).toBe('swap-dg-inverter');
    expect(dgHi[2].id).toBe('swap-dg-inverter');

    const heatEn = calculateRoutineSwaps({ ...base, energyWasteHabits: ['composting_solar'] }, mockReading, 'en');
    const heatHi = calculateRoutineSwaps({ ...base, energyWasteHabits: [] }, mockReading, 'hi');
    expect(heatEn[2].id).toBe('swap-energy-heating');
    expect(heatHi[2].id).toBe('swap-energy-heating');
  });

  it('aggregates impact totals accurately including empty arrays and malformed negative swap figures', () => {
    const emptyTotals = calculateImpactTotals([]);
    expect(emptyTotals).toEqual({
      dailyCo2SavedGrams: 0,
      monthlyCo2SavedKg: 0,
      totalPm25AvoidedUgPerM3: 0,
      monthlyMoneySavedInr: 0,
    });

    const malformedSwaps: RoutineSwap[] = [
      {
        id: 'bad',
        title: 'Test',
        currentHabit: 'A',
        proposedSwap: 'B',
        co2SavedGramsPerDay: -500,
        pm25AvoidedUgPerM3: Number.NaN,
        monthlyMoneySavedInr: Number.NEGATIVE_INFINITY,
        impactNote: '',
      },
      {
        id: 'good',
        title: 'Valid',
        currentHabit: 'A',
        proposedSwap: 'B',
        co2SavedGramsPerDay: 1000,
        pm25AvoidedUgPerM3: 50,
        monthlyMoneySavedInr: 1500,
        impactNote: '',
      },
    ];

    const totals = calculateImpactTotals(malformedSwaps);
    expect(totals.dailyCo2SavedGrams).toBe(1000);
    expect(totals.monthlyCo2SavedKg).toBe(30);
    expect(totals.totalPm25AvoidedUgPerM3).toBe(50);
    expect(totals.monthlyMoneySavedInr).toBe(1500);
  });

  it('handles extreme AQI > 500 pollution episodes and NaN/negative commute distances cleanly', () => {
    expect(calculateIndianAQI(1500, 2500, 1200)).toBe(500);
    expect(getAQICategory(501).severity).toBe('severe');
    expect(getAQICategory(9999).labelEn).toBe('Severe');
    expect(getAQICategory(9999).labelHi).toBe('गंभीर');
    expect(calculateCigaretteEquivalent(1100, 1)).toBe(50);

    const extremeReading: AirQualityReading = {
      ...mockReading,
      pm25: 1200,
      pm10: 1800,
      no2: 600,
      indianAqi: 500,
    };
    const swaps = calculateRoutineSwaps(
      { ...SCENARIO_PRESETS[1].profile, dailyCommuteKm: Number.NaN },
      extremeReading,
      'en'
    );
    expect(swaps).toHaveLength(3);
    expect(swaps[0].co2SavedGramsPerDay).toBeGreaterThan(0);
    expect(swaps[0].pm25AvoidedUgPerM3).toBeLessThanOrEqual(85);
  });
});

