import type { OddsPlanTier } from './env.js'

export interface OddsTierPreset {
  tier: OddsPlanTier
  label: string
  priceLabel: string
  monthlyCredits: number
  /** How often full prematch + markets sync runs automatically (in minutes) */
  prematchIntervalMinutes: number
  /** How often live in-play scores & live odds are polled (0 = disabled on free tier) */
  liveIntervalSeconds: number
  /** Regions passed to The Odds API */
  regions: string
  /** Markets requested from The Odds API */
  markets: string
  /** Maximum active leagues tracked simultaneously across all sports */
  maxLeaguesTotal: number
  /** Minimum credits kept in reserve for manual 1-click demo syncs */
  minReserveCredits: number
  /** Recommended React Query refetch interval on the frontend (0 = manual / navigation only) */
  frontendPollMs: number
}

export const ODDS_TIER_PRESETS: Record<OddsPlanTier, OddsTierPreset> = {
  free: {
    tier: 'free',
    label: 'Starter Free',
    priceLabel: '$0 / mo (500 cr)',
    monthlyCredits: 500,
    prematchIntervalMinutes: 2880, // Once every 48h (~15 syncs/mo ≈ 285 cr, leaving 200+ cr buffer for manual demos)
    liveIntervalSeconds: 0, // Live scores fetched during scheduled sync & manual sync
    regions: 'eu',
    markets: 'h2h,totals',
    maxLeaguesTotal: 9,
    minReserveCredits: 50,
    frontendPollMs: 0,
  },
  '20k': {
    tier: '20k',
    label: '20K Plan',
    priceLabel: '$30 / mo (20K cr)',
    monthlyCredits: 20_000,
    prematchIntervalMinutes: 45,
    liveIntervalSeconds: 240, // Every 4 min ONLY for leagues with active live matches
    regions: 'eu',
    markets: 'h2h,totals',
    maxLeaguesTotal: 12,
    minReserveCredits: 100,
    frontendPollMs: 60_000,
  },
  '100k': {
    tier: '100k',
    label: '100K Plan',
    priceLabel: '$59 / mo (100K cr)',
    monthlyCredits: 100_000,
    prematchIntervalMinutes: 10,
    liveIntervalSeconds: 45, // Every 45 sec for active live leagues
    regions: 'eu',
    markets: 'h2h,totals',
    maxLeaguesTotal: 20,
    minReserveCredits: 250,
    frontendPollMs: 20_000,
  },
  '5m': {
    tier: '5m',
    label: '5M Plan',
    priceLabel: '$119 / mo (5M cr)',
    monthlyCredits: 5_000_000,
    prematchIntervalMinutes: 1,
    liveIntervalSeconds: 20, // Near-realtime 20s live updates
    regions: 'eu,uk',
    markets: 'h2h,totals',
    maxLeaguesTotal: 35,
    minReserveCredits: 1000,
    frontendPollMs: 10_000,
  },
  '15m': {
    tier: '15m',
    label: '15M Plan',
    priceLabel: '$249 / mo (15M cr)',
    monthlyCredits: 15_000_000,
    prematchIntervalMinutes: 1,
    liveIntervalSeconds: 15,
    regions: 'eu,uk,us',
    markets: 'h2h,totals',
    maxLeaguesTotal: 50,
    minReserveCredits: 2000,
    frontendPollMs: 8_000,
  },
}
