import { Router } from 'express'
import { supabaseAdmin } from '../config/supabase.js'

export const contentRouter = Router()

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
    ctaPath: row.cta_path,
    imageUrl: row.image_key,
  }))
}

contentRouter.get('/home', async (_req, res) => {
  try {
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

    res.json({
      heroOffers,
      featuredMatches: (matchesRes.data ?? []).map((m) => ({
        id: m.id,
        homeTeam: m.home_team,
        awayTeam: m.away_team,
        kickoffLabel: m.kickoff_label,
        isLive: m.is_live,
        liveMinute: m.live_minute ?? undefined,
        marketLabel: '1X2, full time',
        outcomes: [
          { outcome: '1', odds: Number(m.odds_1) },
          { outcome: 'X', odds: Number(m.odds_x) },
          { outcome: '2', odds: Number(m.odds_2) },
        ],
      })),
      gameCategories: (categoriesRes.data ?? []).map((c) => ({
        id: c.slug,
        title: c.title,
        countLabel: c.count_label,
        path: c.path ?? '/casino',
        imageUrl: c.image_key,
        isNew: c.is_new,
      })),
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
    })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

contentRouter.get('/sport', async (_req, res) => {
  try {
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
          .eq('is_featured_home', false)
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

    const matchesByLeague = new Map<string, typeof matchesRes.data>()
    for (const m of matchesRes.data ?? []) {
      const list = matchesByLeague.get(m.league_id) ?? []
      list.push(m)
      matchesByLeague.set(m.league_id, list)
    }

    const topLeagues = (leaguesRes.data ?? [])
      .filter((l) => l.is_top)
      .map((l) => ({ id: l.id, name: l.name, country: l.country }))

    const leagues = (leaguesRes.data ?? [])
      .filter((l) => (matchesByLeague.get(l.id)?.length ?? 0) > 0)
      .map((l) => ({
        id: l.id,
        name: l.name,
        country: l.country,
        sportId: l.sport_id,
        matches: (matchesByLeague.get(l.id) ?? []).map((m) => ({
          id: m.id,
          homeTeam: m.home_team,
          awayTeam: m.away_team,
          isLive: m.is_live,
          scoreOrTime: m.score_or_time,
          odds: {
            '1': Number(m.odds_1),
            X: Number(m.odds_x),
            '2': Number(m.odds_2),
          },
          moreMarketsCount: m.more_markets_count,
          status: m.status,
        })),
      }))

    res.json({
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
      sportCategories: (catsRes.data ?? []).map((c) => ({
        id: c.id,
        label: c.label,
        icon: c.icon,
        liveCount: c.live_count ?? undefined,
      })),
      topLeagues,
      leagues,
      recentWinners: (winnersRes.data ?? []).map((w) => ({
        id: w.id,
        amount: w.amount,
        userMask: w.user_mask,
        betType: w.bet_type ?? '',
      })),
    })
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
    const list = gamesByCategory.get(g.category_id) ?? []
    list.push(g)
    gamesByCategory.set(g.category_id, list)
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
    res.json(await buildLobbyResponse('casino'))
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

contentRouter.get('/virtuals', async (_req, res) => {
  try {
    res.json(await buildLobbyResponse('virtuals'))
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

contentRouter.get('/promotions', async (_req, res) => {
  try {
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

    res.json({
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
    })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})
