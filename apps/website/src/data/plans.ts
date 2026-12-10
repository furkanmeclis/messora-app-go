// Plans and prices come from the app's public API (GET /api/v1/plans), loaded
// once at build time; see src/lib/plans.ts and README "Plans and prices".
// plans-fallback.json is the last resort when the build cannot reach the API
// (same shape as the API response; also usable as a local fixture).
// Its TL prices are the dollar list at TCMB's USD forex buying rate of
// 10.12.2026 (51.0035 TL, bulletin 2026/233), rounded to the lira; they only
// keep the Turkish pages from being empty, the live API's prices win.
import fallback from './plans-fallback.json';
export const fallbackPlans = fallback;
