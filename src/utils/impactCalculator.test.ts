import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS } from '../data/citiesAndPresets';
import type { AirQualityReading, HouseholdProfile } from '../types/airQuality';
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

describe('impactCalculator — CPCB AQI & cigarette equivalence', () => {
  it('handles zero, negative, NaN, and Infinity inputs safely without crashing', () => {
    expect(calculateIndianAQI(0, 0, 0)).toBe(0);
    expect(calculateIndianAQI(-50, -100, -20)).toBe(0);
    expect(calculateIndianAQI(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY)).toBe(0);
    expect(calculateCigaretteEquivalent(-22)).toBe(0);
    expect(calculateCigaretteEquivalent(Number.NaN)).toBe(0);
    expect(calculateCigaretteEquivalent(100, -2)).toBe(0);
  });

  it('computes Indian CPCB NAQI accurately across severity brackets', () => {
    expect(calculateIndianAQI(15, 25, 20)).toBeLessThanOrEqual(50);
    expect(calculateIndianAQI(45, 70, 50)).toBeGreaterThan(50);
    expect(calculateIndianAQI(45, 70, 50)).toBeLessThanOrEqual(100);
    expect(calculateIndianAQI(150, 220, 60)).toBeGreaterThan(300);
    expect(calculateIndianAQI(385, 540, 112)).toBeGreaterThan(400);
    expect(calculateIndianAQI(9999, 9999, 9999)).toBe(500);
  });

  it('maps AQI levels to accessible bilingual severity categories', () => {
    expect(getAQICategory(35).severity).toBe('good');
    expect(getAQICategory(85).severity).toBe('satisfactory');
    expect(getAQICategory(150).severity).toBe('moderate');
    expect(getAQICategory(260).severity).toBe('poor');
    expect(getAQICategory(360).severity).toBe('very_poor');
    expect(getAQICategory(460).severity).toBe('severe');
    expect(getAQICategory(-10).severity).toBe('good');
    expect(getAQICategory(460).labelHi).toBe('गंभीर');
  });

  it('computes Berkeley Earth cigarette equivalent (~22 ug/m3 = 1 cigarette)', () => {
    expect(calculateCigaretteEquivalent(22)).toBe(1);
    expect(calculateCigaretteEquivalent(220)).toBe(10);
    expect(calculateCigaretteEquivalent(110, 0.5)).toBe(2.5);
  });
});

describe('impactCalculator — indoor exposure & routine swaps', () => {
  it('applies lower indoor exposure multiplier for HEPA purifiers vs no purifier', () => {
    const baseProfile: HouseholdProfile = {
      ...SCENARIO_PRESETS[0].profile,
      indoorHabits: [],
    };
    const noPurifier = calculateIndoorExposureMultiplier({ ...baseProfile, purifierStatus: 'none' });
    const diyPurifier = calculateIndoorExposureMultiplier({ ...baseProfile, purifierStatus: 'budget_diy' });
    const hepaPurifier = calculateIndoorExposureMultiplier({ ...baseProfile, purifierStatus: 'hepa' });

    expect(hepaPurifier).toBeLessThan(diyPurifier);
    expect(diyPurifier).toBeLessThan(noPurifier);
    expect(calculateEffectiveIndoorPm25(200, { ...baseProfile, purifierStatus: 'hepa' })).toBe(70);
  });

  it('increases indoor exposure multiplier when incense and unvented gas cooking are active', () => {
    const cleanHome: HouseholdProfile = {
      ...SCENARIO_PRESETS[0].profile,
      purifierStatus: 'none',
      indoorHabits: [],
    };
    const smokyHome: HouseholdProfile = {
      ...cleanHome,
      indoorHabits: ['agarbatti_dhoop', 'gas_no_chimney', 'dry_sweeping'],
    };
    expect(calculateIndoorExposureMultiplier(smokyHome)).toBeGreaterThan(
      calculateIndoorExposureMultiplier(cleanHome)
    );
  });

  it('generates 3 quantified swaps in both English and Hindi and aggregates totals accurately', () => {
    const commuterProfile = SCENARIO_PRESETS[1].profile;
    const swapsEn = calculateRoutineSwaps(commuterProfile, mockReading, 'en');
    const swapsHi = calculateRoutineSwaps(commuterProfile, mockReading, 'hi');

    expect(swapsEn).toHaveLength(3);
    expect(swapsHi).toHaveLength(3);
    for (const swap of swapsEn) {
      expect(swap.co2SavedGramsPerDay).toBeGreaterThan(0);
      expect(swap.pm25AvoidedUgPerM3).toBeGreaterThan(0);
      expect(swap.monthlyMoneySavedInr).toBeGreaterThan(0);
    }

    const totals = calculateImpactTotals(swapsEn);
    expect(totals.dailyCo2SavedGrams).toBe(
      swapsEn.reduce((sum, item) => sum + item.co2SavedGramsPerDay, 0)
    );
    expect(totals.monthlyCo2SavedKg).toBeGreaterThan(0);
    expect(totals.monthlyMoneySavedInr).toBeGreaterThan(0);
  });
});
