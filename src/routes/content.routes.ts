import { Router } from 'express'
import { z } from 'zod'
import type { OddsPlanTier } from '../config/env.js'
import { ODDS_TIER_PRESETS } from '../config/oddsPresets.js'
import { supabaseAdmin } from '../config/supabase.js'
import {
  calculateDoubleChanceOdds,
  oddsSyncService,
} from '../services/oddsSync.service.js'
import { responseCache } from '../services/responseCache.service.js'

export const contentRouter = Router()

const SPORT_FRESH_TTL_MS = 20_000
const SPORT_STALE_TTL_MS = 120_000
const LOBBY_FRESH_TTL_MS = 5 * 60_000
const LOBBY_STALE_TTL_MS = 30 * 60_000

function buildSyncMeta() {
  const status = oddsSyncService.getStatus()
  return {
    hasApiKey: status.hasApiKey,
    planTier: status.planTier,
    planLabel: status.preset.label,
    priceLabel: status.preset.priceLabel,
    prematchIntervalMinutes: status.preset.prematchIntervalMinutes,
    liveIntervalSeconds: status.preset.liveIntervalSeconds,
    frontendPollMs: status.preset.frontendPollMs,
    lastSyncedAt: status.lastPrematchSyncAt,
    lastLiveSyncAt: status.lastLiveSyncAt,
    creditsRemaining: status.creditsRemaining,
    syncedLeaguesCount: status.syncedLeaguesCount,
    syncedMatchesCount: status.syncedMatchesCount,
    isSyncing: status.isSyncing,
    lastError: status.lastError,
  }
}

async function fetchHeroOffers() {
  const { data, error } = await supabaseAdmin
    .from('hero_offers')
    .select('*')
    .order('sort_order', { ascending: true })

  if (error) throw new Error(error.message)

  return (data ?? []).map((row) => ({
    id: row.id,
    tag: row.tag,
    titleHighlight: row.title_highlight,
    title: row.title,
    subtitle: row.subtitle,
    ctaLabel: row.cta_label,
    ctaPath: row.cta_path === '/aviator' ? '/crash' : row.cta_path,
    imageUrl: row.image_key,
  }))
}

async function computeHomePayload() {
  const [heroOffers, matchesRes, categoriesRes, promosRes] = await Promise.all([
    fetchHeroOffers(),
    supabaseAdmin
      .from('sport_matches')
      .select('*')
      .eq('is_featured_home', true)
      .order('sort_order', { ascending: true }),
    supabaseAdmin
      .from('lobby_categories')
      .select('*')
      .eq('scope', 'home_game')
      .order('sort_order', { ascending: true }),
    supabaseAdmin
      .from('promotions')
      .select('*')
      .eq('scope', 'home')
      .order('sort_order', { ascending: true }),
  ])

  if (matchesRes.error) throw new Error(matchesRes.error.message)
  if (categoriesRes.error) throw new Error(categoriesRes.error.message)
  if (promosRes.error) throw new Error(promosRes.error.message)

  const activeFeatured = (matchesRes.data ?? []).filter(
    (m) => m.completed !== true
  )

  return {
    heroOffers,
    featuredMatches: activeFeatured.map((m) => {
      const hasDraw = m.odds_x !== null && m.odds_x !== undefined
      const outcomes = [
        { outcome: '1', odds: Number(m.odds_1) },
        ...(hasDraw ? [{ outcome: 'X', odds: Number(m.odds_x) }] : []),
        { outcome: '2', odds: Number(m.odds_2) },
      ]
      return {
        id: m.id,
        homeTeam: m.home_team,
        awayTeam: m.away_team,
        kickoffLabel: m.kickoff_label,
        isLive: m.is_live,
        liveMinute: m.live_minute ?? undefined,
        marketLabel: hasDraw ? '1X2, full time' : 'Winner (1-2)',
        outcomes,
      }
    }),
    gameCategories: (categoriesRes.data ?? []).map((c) => {
      let resolvedPath = c.path ?? '/casino'
      if (resolvedPath === '/quick-games') {
        resolvedPath = c.slug === 'lite-games' ? '/lite-games' : '/instant-games'
      } else if (resolvedPath.startsWith('/casino/')) {
        resolvedPath = resolvedPath.replace(/^\/casino\//, '/')
      }
      return {
        id: c.slug,
        title: c.title,
        countLabel: c.count_label,
        path: resolvedPath,
        imageUrl: c.image_key,
        isNew: c.is_new,
      }
    }),
    promotions: (promosRes.data ?? []).map((p) => ({
      id: p.id,
      title: p.title_highlight,
      description: p.description,
      ctaLabel: p.cta_label,
      ctaPath: p.cta_path,
      imageUrl: p.image_key,
    })),
    appBanner: {
      title: 'Bet faster with the app',
      description:
        'Light on data, quick on slow networks. Live scores and alerts when your match kicks off.',
      ctaLabel: 'Download for Android',
      downloadUrl: '#download-android',
      imageUrl: 'appBanner',
    },
    paymentMethods: ['Bank transfer', 'USSD', 'Debit card', 'Opay', 'Paga'],
  }
}

contentRouter.get('/home', async (_req, res) => {
  try {
    const base = await responseCache.getOrCompute(
      'home',
      SPORT_FRESH_TTL_MS,
      SPORT_STALE_TTL_MS,
      computeHomePayload
    )
    res.setHeader(
      'Cache-Control',
      'public, max-age=15, stale-while-revalidate=60'
    )
    res.json({
      ...base,
      syncMeta: buildSyncMeta(),
    })
    // Trigger lazy odds check AFTER sending the HTTP response so it never slows down the reader
    setImmediate(() => oddsSyncService.maybeTriggerLazySync())
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

async function computeSportPayload() {
  const [promosRes, recBetsRes, recLegsRes, catsRes, leaguesRes, matchesRes, winnersRes] =
      await Promise.all([
        supabaseAdmin
          .from('promotions')
          .select('*')
          .eq('scope', 'sport_carousel')
          .order('sort_order', { ascending: true }),
        supabaseAdmin
          .from('recommended_bets')
          .select('*')
          .order('sort_order', { ascending: true }),
        supabaseAdmin
          .from('recommended_bet_legs')
          .select('*')
          .order('sort_order', { ascending: true }),
        supabaseAdmin
          .from('sport_categories')
          .select('*')
          .order('sort_order', { ascending: true }),
        supabaseAdmin
          .from('sport_leagues')
          .select('*')
          .order('sort_order', { ascending: true }),
        supabaseAdmin
          .from('sport_matches')
          .select('*')
          .order('sort_order', { ascending: true }),
        supabaseAdmin
          .from('recent_winners')
          .select('*')
          .eq('scope', 'sport')
          .order('sort_order', { ascending: true }),
      ])

    for (const r of [promosRes, recBetsRes, recLegsRes, catsRes, leaguesRes, matchesRes, winnersRes]) {
      if (r.error) throw new Error(r.error.message)
    }

    const legsByBet = new Map<string, typeof recLegsRes.data>()
    for (const leg of recLegsRes.data ?? []) {
      const list = legsByBet.get(leg.bet_id) ?? []
      list.push(leg)
      legsByBet.set(leg.bet_id, list)
    }

    const activeMatches = (matchesRes.data ?? []).filter(
      (m) => m.completed !== true
    )

    const matchesByLeague = new Map<string, typeof activeMatches>()
    for (const m of activeMatches) {
      const list = matchesByLeague.get(m.league_id) ?? []
      list.push(m)
      matchesByLeague.set(m.league_id, list)
    }

    // Compute real live counts per sport dynamically
    const sportByLeagueId = new Map<string, string>()
    for (const l of leaguesRes.data ?? []) {
      sportByLeagueId.set(l.id, l.sport_id)
    }
    const liveCountBySport = new Map<string, number>()
    for (const m of activeMatches) {
      if (!m.is_live) continue
      const sid = sportByLeagueId.get(m.league_id)
      if (!sid) continue
      liveCountBySport.set(sid, (liveCountBySport.get(sid) ?? 0) + 1)
    }

    const topLeagues = (leaguesRes.data ?? [])
      .filter((l) => l.is_top && (matchesByLeague.get(l.id)?.length ?? 0) > 0)
      .map((l) => ({
        id: l.id,
        name: l.name,
        country: l.country,
        sportId: l.sport_id,
      }))

    const leagues = (leaguesRes.data ?? [])
      .filter((l) => (matchesByLeague.get(l.id)?.length ?? 0) > 0)
      .map((l) => ({
        id: l.id,
        name: l.name,
        country: l.country,
        sportId: l.sport_id,
        matches: (matchesByLeague.get(l.id) ?? []).map((m) => {
          const odds1 = Number(m.odds_1)
          const oddsX =
            m.odds_x !== null && m.odds_x !== undefined
              ? Number(m.odds_x)
              : null
          const odds2 = Number(m.odds_2)
          const doubleChance = calculateDoubleChanceOdds(odds1, oddsX, odds2)
          const totals =
            m.total_line !== null &&
            m.total_line !== undefined &&
            m.odds_over !== null &&
            m.odds_over !== undefined &&
            m.odds_under !== null &&
            m.odds_under !== undefined
              ? {
                  line: Number(m.total_line),
                  over: Number(m.odds_over),
                  under: Number(m.odds_under),
                }
              : null

          return {
            id: m.id,
            homeTeam: m.home_team,
            awayTeam: m.away_team,
            isLive: m.is_live,
            scoreOrTime: m.score_or_time,
            commenceTime: m.commence_time ?? undefined,
            odds: {
              '1': odds1,
              X: oddsX,
              '2': odds2,
            },
            doubleChance,
            totals,
            moreMarketsCount: m.more_markets_count,
            status: m.status,
          }
        }),
      }))

  return {
    promoCards: (promosRes.data ?? []).map((p) => ({
      id: p.id,
      titleHighlight: p.title_highlight,
      titleRest: p.title_rest ?? undefined,
      subtitle: p.description,
      ctaLabel: p.cta_label,
      ctaPath: p.cta_path,
      imageUrl: p.image_key,
    })),
    quickLinks: [
      { id: 'ql-recommended', label: 'Recommended bets', icon: 'quick-recommended', targetId: 'recommended' },
      { id: 'ql-leagues', label: 'Top leagues', icon: 'quick-top-leagues', targetId: 'top-leagues' },
      { id: 'ql-live', label: 'Live matches', icon: 'quick-live-matches', targetId: 'matches' },
      { id: 'ql-winners', label: 'Recent big winners', icon: 'quick-winners', targetId: 'winners' },
    ],
    recommendedBets: (recBetsRes.data ?? []).map((b) => ({
      id: b.id,
      totalOdds: Number(b.total_odds),
      boostLabel: b.boost_label,
      code: b.code,
      legs: (legsByBet.get(b.id) ?? []).map((leg) => ({
        matchId: leg.match_id,
        pickLabel: leg.pick_label,
        matchLabel: leg.match_label,
        outcome: leg.outcome,
        odds: Number(leg.odds),
      })),
    })),
    sportCategories: (catsRes.data ?? []).map((c) => {
      const computedLive = liveCountBySport.get(c.id)
      return {
        id: c.id,
        label: c.label,
        icon: c.icon,
        liveCount:
          computedLive && computedLive > 0 ? computedLive : undefined,
      }
    }),
    topLeagues,
    leagues,
    recentWinners: (winnersRes.data ?? []).map((w) => ({
      id: w.id,
      amount: w.amount,
      userMask: w.user_mask,
      betType: w.bet_type ?? '',
    })),
    tierPresets: Object.values(ODDS_TIER_PRESETS),
  }
}

contentRouter.get('/sport', async (_req, res) => {
  try {
    const base = await responseCache.getOrCompute(
      'sport',
      SPORT_FRESH_TTL_MS,
      SPORT_STALE_TTL_MS,
      computeSportPayload
    )
    res.setHeader(
      'Cache-Control',
      'public, max-age=15, stale-while-revalidate=60'
    )
    res.json({
      ...base,
      syncMeta: buildSyncMeta(),
    })
    setImmediate(() => oddsSyncService.maybeTriggerLazySync())
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

contentRouter.get('/sport/sync-status', (_req, res) => {
  res.json({
    syncMeta: buildSyncMeta(),
    tierPresets: Object.values(ODDS_TIER_PRESETS),
  })
})

contentRouter.post('/sport/sync', async (_req, res) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(403).json({ error: 'Manual sync endpoint is disabled in production' })
    return
  }
  try {
    await oddsSyncService.syncAllOdds({ force: true })
    res.json({
      syncMeta: buildSyncMeta(),
      tierPresets: Object.values(ODDS_TIER_PRESETS),
    })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

const setTierSchema = z.object({
  tier: z.enum(['free', '20k', '100k', '5m', '15m']),
  syncNow: z.boolean().optional(),
})

contentRouter.post('/sport/plan-tier', async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(403).json({
      error: 'Change ODDS_PLAN_TIER in server environment variables in production',
    })
    return
  }
  const parsed = setTierSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid plan tier' })
    return
  }

  try {
    await oddsSyncService.setPlanTier(
      parsed.data.tier as OddsPlanTier,
      parsed.data.syncNow ?? false
    )
    res.json({
      syncMeta: buildSyncMeta(),
      tierPresets: Object.values(ODDS_TIER_PRESETS),
    })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

contentRouter.get('/sport/booking-code/:code', async (req, res) => {
  const rawCode = String(req.params.code ?? '').trim().toUpperCase()
  if (!rawCode) {
    res.status(400).json({ error: 'Booking code is required' })
    return
  }

  try {
    // 1. Search Recommended Bets promo codes (e.g. KL1...)
    const { data: recBet } = await supabaseAdmin
      .from('recommended_bets')
      .select('id, code')
      .ilike('code', rawCode)
      .maybeSingle()

    if (recBet) {
      const { data: legs, error: legsErr } = await supabaseAdmin
        .from('recommended_bet_legs')
        .select('*')
        .eq('bet_id', recBet.id)
        .order('sort_order', { ascending: true })

      if (legsErr) throw new Error(legsErr.message)

      res.json({
        code: recBet.code,
        picks: (legs ?? []).map((leg) => ({
          matchId: leg.match_id,
          matchLabel: `${leg.match_label} (${leg.pick_label})`,
          outcome: leg.outcome,
          odds: Number(leg.odds),
        })),
      })
      return
    }

    // 2. Also allow loading any existing user ticket ID (e.g. KL-XXXXXX or KLXXXXXX)
    const normalizedTicket = rawCode.startsWith('KL-')
      ? rawCode
      : rawCode.startsWith('KL') && rawCode.length === 8
        ? `KL-${rawCode.slice(2)}`
        : rawCode

    const { data: ticket } = await supabaseAdmin
      .from('bets')
      .select('id, ticket_id, bet_picks(*)')
      .ilike('ticket_id', normalizedTicket)
      .maybeSingle()

    if (ticket && ticket.bet_picks && ticket.bet_picks.length > 0) {
      res.json({
        code: ticket.ticket_id,
        picks: ticket.bet_picks.map((p: Record<string, unknown>) => ({
          matchId: String(p.match_id),
          matchLabel: String(p.match_label),
          outcome: String(p.outcome),
          odds: Number(p.odds),
          ...(p.total_line !== null && p.total_line !== undefined
            ? { totalLine: Number(p.total_line) }
            : {}),
        })),
      })
      return
    }

    res.status(404).json({ error: `Booking code "${rawCode}" not found` })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

async function buildLobbyResponse(scope: 'casino' | 'virtuals') {
  const [heroOffers, winnersRes, categoriesRes, gamesRes] = await Promise.all([
    fetchHeroOffers(),
    supabaseAdmin
      .from('recent_winners')
      .select('*')
      .eq('scope', 'lobby')
      .order('sort_order', { ascending: true }),
    supabaseAdmin
      .from('lobby_categories')
      .select('*')
      .eq('scope', scope)
      .order('sort_order', { ascending: true }),
    supabaseAdmin
      .from('lobby_games')
      .select('*')
      .order('sort_order', { ascending: true }),
  ])

  if (winnersRes.error) throw new Error(winnersRes.error.message)
  if (categoriesRes.error) throw new Error(categoriesRes.error.message)
  if (gamesRes.error) throw new Error(gamesRes.error.message)

  const gamesByCategory = new Map<string, typeof gamesRes.data>()
  for (const g of gamesRes.data ?? []) {
    const targetCats: string[] =
      Array.isArray(g.category_ids) && g.category_ids.length > 0
        ? g.category_ids
        : [g.category_id]

    for (const catId of targetCats) {
      const list = gamesByCategory.get(catId) ?? []
      list.push(g)
      gamesByCategory.set(catId, list)
    }
  }

  return {
    heroOffers,
    winners: (winnersRes.data ?? []).map((w) => ({
      id: w.id,
      userMask: w.user_mask,
      amount: w.amount,
      accentColor: w.accent_color ?? 'bg-blue-700',
    })),
    sections: (categoriesRes.data ?? []).map((c) => ({
      id: c.slug,
      title: c.title,
      headerTitle: c.header_title,
      countLabel: c.count_label,
      imageUrl: c.image_key,
      icon: c.icon ?? 'nav-casino',
      games: (gamesByCategory.get(c.id) ?? []).map((g) => ({
        id: g.id,
        title: g.title,
        provider: g.provider,
        gradient: g.gradient,
        imageUrl: g.image_key,
        isNew: g.is_new,
      })),
    })),
    seoTitle:
      scope === 'casino'
        ? 'Play online casino games in Nigeria with Kickline'
        : 'Play virtual sports in Nigeria with Kickline',
    seoSummary:
      scope === 'casino'
        ? 'Kickline gives players access to slots, crash games, instant games, tables and live casino from one account, on mobile, tablet and desktop. Browse by category, search by game name and start with small stakes. Play responsibly: set deposit limits, take breaks, and use self-exclusion if entertainment stops being fun for you.'
        : 'Experience non-stop virtual football, basketball, racing, tennis and golf every few minutes with instant settlements. Play responsibly: set deposit limits, take breaks, and use self-exclusion if entertainment stops being fun for you.',
    seoMoreText:
      scope === 'casino'
        ? 'All casino games on Kickline are provided by certified studios with provably fair RNG mechanics. Instant deposits and fast withdrawals are supported via Bank Transfer, USSD, Debit Card, Opay and Paga.'
        : 'Virtual sports on Kickline run 24/7 with realistic 3D simulations and fast payouts directly to your wallet.',
  }
}

contentRouter.get('/casino', async (_req, res) => {
  try {
    const payload = await responseCache.getOrCompute(
      'casino',
      LOBBY_FRESH_TTL_MS,
      LOBBY_STALE_TTL_MS,
      () => buildLobbyResponse('casino')
    )
    res.setHeader(
      'Cache-Control',
      'public, max-age=60, stale-while-revalidate=300'
    )
    res.json(payload)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

contentRouter.get('/virtuals', async (_req, res) => {
  try {
    const payload = await responseCache.getOrCompute(
      'virtuals',
      LOBBY_FRESH_TTL_MS,
      LOBBY_STALE_TTL_MS,
      () => buildLobbyResponse('virtuals')
    )
    res.setHeader(
      'Cache-Control',
      'public, max-age=60, stale-while-revalidate=300'
    )
    res.json(payload)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

async function computePromotionsPayload() {
  const [sportRes, casinoRes] = await Promise.all([
    supabaseAdmin
      .from('promotions')
      .select('*')
      .eq('scope', 'sport')
      .order('sort_order', { ascending: true }),
    supabaseAdmin
      .from('promotions')
      .select('*')
      .eq('scope', 'casino')
      .order('sort_order', { ascending: true }),
  ])

  if (sportRes.error) throw new Error(sportRes.error.message)
  if (casinoRes.error) throw new Error(casinoRes.error.message)

  const mapPromo = (p: NonNullable<typeof sportRes.data>[number]) => ({
    id: p.id,
    category: p.scope as 'sport' | 'casino',
    tags: p.tags ?? [],
    badge: p.badge ?? '',
    titleHighlight: p.title_highlight,
    titleRest: p.title_rest ?? '',
    description: p.description,
    ctaLabel: p.cta_label,
    ctaPath: p.cta_path,
    imageUrl: p.image_key,
  })

  return {
    filters: [
      { id: 'all', label: 'All', icon: 'promo-all' },
      { id: 'new', label: 'New', icon: 'promo-new' },
      { id: 'sport', label: 'Sport', icon: 'promo-sport' },
      { id: 'casino', label: 'Casino', icon: 'promo-casino' },
      { id: 'features', label: 'Features', icon: 'promo-features' },
    ],
    sportPromotions: (sportRes.data ?? []).map(mapPromo),
    casinoPromotions: (casinoRes.data ?? []).map(mapPromo),
    disclaimer:
      '18+. All promotions are subject to terms and conditions. Offers shown are placeholders.',
  }
}

contentRouter.get('/promotions', async (_req, res) => {
  try {
    const payload = await responseCache.getOrCompute(
      'promotions',
      LOBBY_FRESH_TTL_MS,
      LOBBY_STALE_TTL_MS,
      computePromotionsPayload
    )
    res.setHeader(
      'Cache-Control',
      'public, max-age=60, stale-while-revalidate=300'
    )
    res.json(payload)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

/**
 * Warms up public content cache on server boot so even the very first visitor gets <2ms response times.
 */
export async function warmupContentCache(): Promise<void> {
  try {
    await Promise.all([
      responseCache.getOrCompute(
        'home',
        SPORT_FRESH_TTL_MS,
        SPORT_STALE_TTL_MS,
        computeHomePayload
      ),
      responseCache.getOrCompute(
        'sport',
        SPORT_FRESH_TTL_MS,
        SPORT_STALE_TTL_MS,
        computeSportPayload
      ),
      responseCache.getOrCompute(
        'casino',
        LOBBY_FRESH_TTL_MS,
        LOBBY_STALE_TTL_MS,
        () => buildLobbyResponse('casino')
      ),
      responseCache.getOrCompute(
        'promotions',
        LOBBY_FRESH_TTL_MS,
        LOBBY_STALE_TTL_MS,
        computePromotionsPayload
      ),
    ])
    console.log('[Cache] Public content endpoints warmed up in RAM')
  } catch (err) {
    console.warn('[Cache] Initial warmup warning:', (err as Error).message)
  }
}
