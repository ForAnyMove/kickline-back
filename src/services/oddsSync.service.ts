import { env, type OddsPlanTier } from '../config/env.js'
import { ODDS_TIER_PRESETS, type OddsTierPreset } from '../config/oddsPresets.js'
import { supabaseAdmin } from '../config/supabase.js'
import { accountService } from './account.service.js'
import { responseCache } from './responseCache.service.js'

const ODDS_API_BASE = 'https://api.the-odds-api.com/v4'

// Max duration after kickoff before a match without live score update is considered finished
const MAX_LIVE_WINDOW_MS = 3.5 * 60 * 60 * 1000

const PREFERRED_BOOKMAKERS = [
  'pinnacle',
  'williamhill',
  'unibet_eu',
  'unibet',
  'marathonbet',
  'betfair_ex_eu',
  'onexbet',
  'sport888',
  'betclic',
  'bwin',
  'bet365',
  'draftkings',
  'fanduel',
]

interface OddsApiSportItem {
  key: string
  group: string
  title: string
  description: string
  active: boolean
  has_outrights: boolean
}

interface OddsApiOutcome {
  name: string
  price: number
  point?: number
}

interface OddsApiMarket {
  key: string
  last_update?: string
  outcomes: OddsApiOutcome[]
}

interface OddsApiBookmaker {
  key: string
  title: string
  last_update: string
  markets: OddsApiMarket[]
}

interface OddsApiEvent {
  id: string
  sport_key: string
  sport_title: string
  commence_time: string
  home_team: string
  away_team: string
  bookmakers: OddsApiBookmaker[]
}

interface OddsApiScoreItem {
  id: string
  sport_key: string
  commence_time: string
  completed: boolean
  home_team: string
  away_team: string
  scores: { name: string; score: string }[] | null
  last_update: string | null
}

interface CuratedLeagueMeta {
  id: string
  name: string
  country: string
  sportId: string
  hasDraw: boolean
  isTop: boolean
  priority: number
}

const CURATED_LEAGUES: Record<string, CuratedLeagueMeta> = {
  soccer_epl: {
    id: 'premier-league',
    name: 'Premier League',
    country: 'England',
    sportId: 'soccer',
    hasDraw: true,
    isTop: true,
    priority: 1,
  },
  soccer_uefa_champions_league: {
    id: 'ucl',
    name: 'UEFA Champions League',
    country: 'Europe',
    sportId: 'soccer',
    hasDraw: true,
    isTop: true,
    priority: 2,
  },
  soccer_spain_la_liga: {
    id: 'la-liga',
    name: 'La Liga',
    country: 'Spain',
    sportId: 'soccer',
    hasDraw: true,
    isTop: true,
    priority: 3,
  },
  soccer_portugal_primeira_liga: {
    id: 'liga-portugal',
    name: 'Liga Portugal',
    country: 'Portugal',
    sportId: 'soccer',
    hasDraw: true,
    isTop: true,
    priority: 4,
  },
  soccer_italy_serie_a: {
    id: 'serie-a',
    name: 'Serie A',
    country: 'Italy',
    sportId: 'soccer',
    hasDraw: true,
    isTop: true,
    priority: 5,
  },
  soccer_germany_bundesliga: {
    id: 'bundesliga',
    name: 'Bundesliga',
    country: 'Germany',
    sportId: 'soccer',
    hasDraw: true,
    isTop: false,
    priority: 6,
  },
  soccer_netherlands_eredivisie: {
    id: 'eredivisie',
    name: 'Eredivisie',
    country: 'Netherlands',
    sportId: 'soccer',
    hasDraw: true,
    isTop: false,
    priority: 7,
  },
  soccer_france_ligue_one: {
    id: 'ligue-1',
    name: 'Ligue 1',
    country: 'France',
    sportId: 'soccer',
    hasDraw: true,
    isTop: false,
    priority: 8,
  },
  soccer_uefa_europa_league: {
    id: 'europa-league',
    name: 'UEFA Europa League',
    country: 'Europe',
    sportId: 'soccer',
    hasDraw: true,
    isTop: false,
    priority: 9,
  },
  basketball_nba: {
    id: 'nba',
    name: 'NBA',
    country: 'USA',
    sportId: 'basketball',
    hasDraw: false,
    isTop: true,
    priority: 1,
  },
  basketball_euroleague: {
    id: 'euroleague',
    name: 'EuroLeague',
    country: 'Europe',
    sportId: 'basketball',
    hasDraw: false,
    isTop: false,
    priority: 2,
  },
  mma_mixed_martial_arts: {
    id: 'ufc-mma-main',
    name: 'UFC / MMA',
    country: 'International',
    sportId: 'ufc-mma',
    hasDraw: false,
    isTop: true,
    priority: 1,
  },
  boxing_boxing: {
    id: 'world-boxing',
    name: 'World Boxing',
    country: 'International',
    sportId: 'boxing',
    hasDraw: false,
    isTop: false,
    priority: 1,
  },
  baseball_mlb: {
    id: 'mlb',
    name: 'MLB',
    country: 'USA',
    sportId: 'baseball',
    hasDraw: false,
    isTop: false,
    priority: 1,
  },
  cricket_ipl: {
    id: 'cricket-ipl',
    name: 'IPL',
    country: 'India',
    sportId: 'cricket',
    hasDraw: false,
    isTop: false,
    priority: 1,
  },
  cricket_international_t20: {
    id: 'cricket-t20',
    name: 'International T20',
    country: 'International',
    sportId: 'cricket',
    hasDraw: false,
    isTop: false,
    priority: 2,
  },
  rugbyleague_nrl: {
    id: 'rugby-nrl',
    name: 'NRL',
    country: 'Australia',
    sportId: 'rugby',
    hasDraw: true,
    isTop: false,
    priority: 1,
  },
  rugbyunion_six_nations: {
    id: 'rugby-six-nations',
    name: 'Six Nations',
    country: 'Europe',
    sportId: 'rugby',
    hasDraw: true,
    isTop: false,
    priority: 2,
  },
}

const TARGET_SPORT_ORDER = [
  'soccer',
  'basketball',
  'tennis',
  'ufc-mma',
  'cricket',
  'boxing',
  'baseball',
  'rugby',
] as const

function mapApiSportToKicklineSportId(item: OddsApiSportItem): string | null {
  const k = item.key.toLowerCase()
  const g = item.group.toLowerCase()
  if (k.startsWith('soccer_') || g.includes('soccer')) return 'soccer'
  if (k.startsWith('tennis_') || g.includes('tennis')) return 'tennis'
  if (k.startsWith('basketball_') || g.includes('basketball')) return 'basketball'
  if (k.startsWith('cricket_') || g.includes('cricket')) return 'cricket'
  if (k.startsWith('rugby') || g.includes('rugby')) return 'rugby'
  if (k.startsWith('mma_') || g.includes('mixed martial arts')) return 'ufc-mma'
  if (k.startsWith('boxing_') || g.includes('boxing')) return 'boxing'
  if (k.startsWith('baseball_') || g.includes('baseball')) return 'baseball'
  return null
}

function inferCountry(item: OddsApiSportItem): string {
  const desc = item.description || item.group
  if (item.key.includes('atp')) return 'ATP Tour'
  if (item.key.includes('wta')) return 'WTA Tour'
  if (desc && desc !== item.title) return desc
  const parts = item.group.split('-')
  return parts.length > 1 ? parts[1].trim() : 'International'
}

export function formatKickoffLabel(isoTime: string): string {
  const date = new Date(isoTime)
  if (Number.isNaN(date.getTime())) return 'Upcoming'

  const now = new Date()
  const isToday = date.toDateString() === now.toDateString()
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const isTomorrow = date.toDateString() === tomorrow.toDateString()

  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const timePart = `${hh}:${mm}`

  if (isToday) return `Today ${timePart}`
  if (isTomorrow) return `Tomorrow ${timePart}`

  const dayName = date.toLocaleDateString('en-US', { weekday: 'short' })
  return `${dayName} ${timePart}`
}

export function calculateDoubleChanceOdds(
  odds1: number,
  oddsX: number | null | undefined,
  odds2: number
): { '1X': number; '12': number; X2: number } | null {
  if (!oddsX || oddsX <= 1 || odds1 <= 1 || odds2 <= 1) return null

  const p1 = 1 / odds1
  const pX = 1 / oddsX
  const p2 = 1 / odds2
  const sum = p1 + pX + p2

  const fair1 = p1 / sum
  const fairX = pX / sum
  const fair2 = p2 / sum
  const margin = 1.05

  const toOdd = (prob: number) =>
    Math.max(1.01, Number((1 / Math.min(0.98, prob * margin)).toFixed(2)))

  return {
    '1X': toOdd(fair1 + fairX),
    '12': toOdd(fair1 + fair2),
    X2: toOdd(fairX + fair2),
  }
}

export interface SyncStatusSummary {
  hasApiKey: boolean
  planTier: OddsPlanTier
  preset: OddsTierPreset
  lastPrematchSyncAt: string | null
  lastLiveSyncAt: string | null
  creditsRemaining: number | null
  creditsUsed: number | null
  syncedLeaguesCount: number
  syncedMatchesCount: number
  isSyncing: boolean
  lastError: string | null
}

class OddsSyncService {
  private currentTier: OddsPlanTier = env.oddsPlanTier
  private isSyncing = false
  private initialized = false
  private prematchTimer: ReturnType<typeof setInterval> | null = null
  private liveTimer: ReturnType<typeof setInterval> | null = null

  private cachedState: {
    lastPrematchSyncAt: string | null
    lastLiveSyncAt: string | null
    creditsRemaining: number | null
    creditsUsed: number | null
    syncedLeaguesCount: number
    syncedMatchesCount: number
    lastError: string | null
  } = {
    lastPrematchSyncAt: null,
    lastLiveSyncAt: null,
    creditsRemaining: null,
    creditsUsed: null,
    syncedLeaguesCount: 0,
    syncedMatchesCount: 0,
    lastError: null,
  }

  get hasApiKey(): boolean {
    return Boolean(env.oddsApiKey && env.oddsApiKey !== 'your_odds_api_key')
  }

  getPreset(): OddsTierPreset {
    return ODDS_TIER_PRESETS[this.currentTier]
  }

  async init(options?: { skipAutoSync?: boolean }): Promise<void> {
    if (this.initialized) return
    this.initialized = true

    try {
      const { data } = await supabaseAdmin
        .from('odds_sync_state')
        .select('*')
        .eq('id', 'singleton')
        .maybeSingle()

      if (data) {
        const dbTier = data.plan_tier as OddsPlanTier | undefined
        // If ODDS_PLAN_TIER in .env was explicitly set to a paid tier, prefer .env; otherwise load saved DB tier
        if (env.oddsPlanTier !== 'free') {
          this.currentTier = env.oddsPlanTier
        } else if (dbTier && dbTier in ODDS_TIER_PRESETS) {
          this.currentTier = dbTier
        }

        this.cachedState = {
          lastPrematchSyncAt: data.last_prematch_sync_at ?? null,
          lastLiveSyncAt: data.last_live_sync_at ?? null,
          creditsRemaining: data.credits_remaining ?? null,
          creditsUsed: data.credits_used ?? null,
          syncedLeaguesCount: data.synced_leagues_count ?? 0,
          syncedMatchesCount: data.synced_matches_count ?? 0,
          lastError: data.last_error ?? null,
        }
      }
    } catch {
      // Table may not exist before migration_odds_api.sql is executed
    }

    this.configureTimers()
    if (!options?.skipAutoSync) {
      void this.maybeTriggerLazySync()
    }
  }

  getStatus(): SyncStatusSummary {
    return {
      hasApiKey: this.hasApiKey,
      planTier: this.currentTier,
      preset: this.getPreset(),
      lastPrematchSyncAt: this.cachedState.lastPrematchSyncAt,
      lastLiveSyncAt: this.cachedState.lastLiveSyncAt,
      creditsRemaining: this.cachedState.creditsRemaining,
      creditsUsed: this.cachedState.creditsUsed,
      syncedLeaguesCount: this.cachedState.syncedLeaguesCount,
      syncedMatchesCount: this.cachedState.syncedMatchesCount,
      isSyncing: this.isSyncing,
      lastError: this.cachedState.lastError,
    }
  }

  async setPlanTier(tier: OddsPlanTier, syncNow = false): Promise<SyncStatusSummary> {
    this.currentTier = tier
    await this.persistState({ plan_tier: tier })
    this.configureTimers()

    if (syncNow && this.hasApiKey) {
      await this.syncAllOdds({ force: true })
    } else {
      void this.maybeTriggerLazySync()
    }

    return this.getStatus()
  }

  private configureTimers(): void {
    if (this.prematchTimer) {
      clearInterval(this.prematchTimer)
      this.prematchTimer = null
    }
    if (this.liveTimer) {
      clearInterval(this.liveTimer)
      this.liveTimer = null
    }

    if (!this.hasApiKey) return

    const preset = this.getPreset()

    // Background prematch timer (cap setInterval delay safely below 24.8 days max 32-bit int)
    const prematchMs = Math.min(
      preset.prematchIntervalMinutes * 60 * 1000,
      24 * 60 * 60 * 1000
    )
    this.prematchTimer = setInterval(() => {
      void this.maybeTriggerLazySync()
    }, prematchMs)

    if (preset.liveIntervalSeconds > 0) {
      this.liveTimer = setInterval(() => {
        void this.syncLiveScoresOnly()
      }, preset.liveIntervalSeconds * 1000)
    }
  }

  /**
   * Non-blocking check called on /home and /sport requests:
   * If cached data is older than the active tier's prematchIntervalMinutes, triggers a background sync.
   */
  maybeTriggerLazySync(): void {
    if (!this.hasApiKey || this.isSyncing) return

    const preset = this.getPreset()
    if (
      this.cachedState.creditsRemaining !== null &&
      this.cachedState.creditsRemaining <= preset.minReserveCredits
    ) {
      return
    }

    const lastSyncMs = this.cachedState.lastPrematchSyncAt
      ? Date.parse(this.cachedState.lastPrematchSyncAt)
      : 0
    const ageMs = Date.now() - lastSyncMs
    const thresholdMs = preset.prematchIntervalMinutes * 60 * 1000

    if (!lastSyncMs || ageMs >= thresholdMs) {
      void this.syncAllOdds({ force: false })
    }
  }

  private async fetchOddsApi<T>(pathWithQuery: string): Promise<{ data: T }> {
    const separator = pathWithQuery.includes('?') ? '&' : '?'
    const url = `${ODDS_API_BASE}${pathWithQuery}${separator}apiKey=${encodeURIComponent(env.oddsApiKey)}`
    const response = await fetch(url)

    const remHeader = response.headers.get('x-requests-remaining')
    const usedHeader = response.headers.get('x-requests-used')
    if (remHeader !== null) {
      const parsed = Math.floor(Number(remHeader))
      if (Number.isFinite(parsed)) this.cachedState.creditsRemaining = parsed
    }
    if (usedHeader !== null) {
      const parsed = Math.floor(Number(usedHeader))
      if (Number.isFinite(parsed)) this.cachedState.creditsUsed = parsed
    }

    if (!response.ok) {
      let detail = `${response.status} ${response.statusText}`
      try {
        const errJson = (await response.json()) as { message?: string }
        if (errJson.message) detail = errJson.message
      } catch {
        // ignore
      }
      throw new Error(`The Odds API error: ${detail}`)
    }

    const data = (await response.json()) as T
    return { data }
  }

  private selectBalancedLeagues(
    catalog: OddsApiSportItem[],
    maxLeagues: number
  ): (CuratedLeagueMeta & { oddsApiKey: string })[] {
    const eligible = catalog.filter((s) => s.active && !s.has_outrights)
    const bySport = new Map<
      string,
      (CuratedLeagueMeta & { oddsApiKey: string })[]
    >()

    for (const item of eligible) {
      const curated = CURATED_LEAGUES[item.key]
      const sportId = curated?.sportId ?? mapApiSportToKicklineSportId(item)
      if (!sportId) continue

      const entry: CuratedLeagueMeta & { oddsApiKey: string } = curated
        ? { ...curated, oddsApiKey: item.key }
        : {
            id: item.key.replace(/_/g, '-'),
            name: item.title,
            country: inferCountry(item),
            sportId,
            hasDraw:
              sportId === 'soccer' ||
              sportId === 'rugby' ||
              item.key.includes('test_match'),
            isTop: false,
            priority: 50,
            oddsApiKey: item.key,
          }

      const list = bySport.get(sportId) ?? []
      list.push(entry)
      bySport.set(sportId, list)
    }

    for (const list of bySport.values()) {
      list.sort((a, b) => a.priority - b.priority)
    }

    const selected: (CuratedLeagueMeta & { oddsApiKey: string })[] = []
    const pickedKeys = new Set<string>()

    // Pass 1: 1 best active league from each distinct sport for rich multi-sport showcase
    for (const sportId of TARGET_SPORT_ORDER) {
      if (selected.length >= maxLeagues) break
      const list = bySport.get(sportId)
      if (list && list.length > 0) {
        selected.push(list[0])
        pickedKeys.add(list[0].oddsApiKey)
      }
    }

    // Pass 2: Fill remaining slots with top curated leagues (Soccer top-5, EuroLeague, etc.)
    const remainingCandidates = Array.from(bySport.values())
      .flat()
      .filter((l) => !pickedKeys.has(l.oddsApiKey))
      .sort((a, b) => {
        if (a.isTop !== b.isTop) return a.isTop ? -1 : 1
        return a.priority - b.priority
      })

    for (const candidate of remainingCandidates) {
      if (selected.length >= maxLeagues) break
      selected.push(candidate)
      pickedKeys.add(candidate.oddsApiKey)
    }

    return selected
  }

  private extractMarketsFromBookmakers(
    event: OddsApiEvent,
    leagueHasDraw: boolean
  ): {
    odds1: number
    oddsX: number | null
    odds2: number
    totalLine: number | null
    oddsOver: number | null
    oddsUnder: number | null
    bookmaker: string
    moreMarketsCount: number
  } | null {
    if (!event.bookmakers || event.bookmakers.length === 0) return null

    const sortedBookmakers = [...event.bookmakers].sort((a, b) => {
      const idxA = PREFERRED_BOOKMAKERS.indexOf(a.key)
      const idxB = PREFERRED_BOOKMAKERS.indexOf(b.key)
      const rankA = idxA === -1 ? 999 : idxA
      const rankB = idxB === -1 ? 999 : idxB
      return rankA - rankB
    })

    let odds1: number | null = null
    let oddsX: number | null = null
    let odds2: number | null = null
    let chosenBookmaker = sortedBookmakers[0].title

    for (const bm of sortedBookmakers) {
      const h2h = bm.markets.find((m) => m.key === 'h2h')
      if (!h2h) continue

      const homeOut = h2h.outcomes.find((o) => o.name === event.home_team)
      const awayOut = h2h.outcomes.find((o) => o.name === event.away_team)
      const drawOut = h2h.outcomes.find(
        (o) => o.name.toLowerCase() === 'draw'
      )

      if (homeOut && awayOut && homeOut.price > 1 && awayOut.price > 1) {
        odds1 = Number(homeOut.price.toFixed(2))
        odds2 = Number(awayOut.price.toFixed(2))
        oddsX =
          drawOut && drawOut.price > 1
            ? Number(drawOut.price.toFixed(2))
            : leagueHasDraw
              ? Number((((odds1 + odds2) / 2) * 1.15).toFixed(2))
              : null
        chosenBookmaker = bm.title
        break
      }
    }

    if (odds1 === null || odds2 === null) return null

    let totalLine: number | null = null
    let oddsOver: number | null = null
    let oddsUnder: number | null = null

    for (const bm of sortedBookmakers) {
      const totals = bm.markets.find((m) => m.key === 'totals')
      if (!totals) continue

      const overOut = totals.outcomes.find(
        (o) => o.name.toLowerCase() === 'over'
      )
      const underOut = totals.outcomes.find(
        (o) => o.name.toLowerCase() === 'under'
      )
      if (
        overOut &&
        underOut &&
        overOut.point !== undefined &&
        overOut.price > 1 &&
        underOut.price > 1
      ) {
        totalLine = Number(overOut.point)
        oddsOver = Number(overOut.price.toFixed(2))
        oddsUnder = Number(underOut.price.toFixed(2))
        break
      }
    }

    const moreMarketsCount = Math.min(
      64,
      Math.max(12, event.bookmakers.length * 3)
    )

    return {
      odds1,
      oddsX,
      odds2,
      totalLine,
      oddsOver,
      oddsUnder,
      bookmaker: chosenBookmaker,
      moreMarketsCount,
    }
  }

  async syncAllOdds(options?: { force?: boolean }): Promise<SyncStatusSummary> {
    if (!this.hasApiKey) {
      this.cachedState.lastError =
        'ODDS_API_KEY is not configured in Casino-server/.env'
      return this.getStatus()
    }

    if (this.isSyncing) {
      return this.getStatus()
    }

    const preset = this.getPreset()
    if (
      !options?.force &&
      this.cachedState.creditsRemaining !== null &&
      this.cachedState.creditsRemaining <= preset.minReserveCredits
    ) {
      return this.getStatus()
    }

    this.isSyncing = true
    this.cachedState.lastError = null

    try {
      // 1. Free 0-credit call: discover currently active in-season sports & tournaments
      const { data: catalog } = await this.fetchOddsApi<OddsApiSportItem[]>(
        '/sports?all=false'
      )

      const targetLeagues = this.selectBalancedLeagues(
        catalog,
        preset.maxLeaguesTotal
      )

      // Check if there are pending bets in DB to know whether we need completed scores for settlement
      const { data: pendingBets } = await supabaseAdmin
        .from('bets')
        .select('id, bet_picks(match_id)')
        .eq('status', 'pending')

      const pendingMatchIds = new Set<string>()
      for (const b of pendingBets ?? []) {
        const picks = (b as { bet_picks?: { match_id: string }[] }).bet_picks ?? []
        for (const p of picks) pendingMatchIds.add(p.match_id)
      }

      const leagueRows: Record<string, unknown>[] = []
      const matchRows: Record<string, unknown>[] = []
      const nowMs = Date.now()
      let sortCounter = 1

      for (let i = 0; i < targetLeagues.length; i++) {
        const league = targetLeagues[i]
        leagueRows.push({
          id: league.id,
          name: league.name,
          country: league.country,
          sport_id: league.sportId,
          odds_api_key: league.oddsApiKey,
          has_draw: league.hasDraw,
          active: true,
          is_top: league.isTop || i < 5,
          sort_order: i + 1,
        })

        let events: OddsApiEvent[] = []
        try {
          const res = await this.fetchOddsApi<OddsApiEvent[]>(
            `/sports/${encodeURIComponent(league.oddsApiKey)}/odds?regions=${encodeURIComponent(preset.regions)}&markets=${encodeURIComponent(preset.markets)}&oddsFormat=decimal&dateFormat=iso`
          )
          events = res.data
        } catch (err) {
          this.cachedState.lastError = (err as Error).message
          break
        }

        // Determine if any event in this league has already kicked off (live)
        const hasLiveInLeague = events.some((ev) => {
          const startMs = Date.parse(ev.commence_time)
          return startMs <= nowMs && nowMs - startMs <= MAX_LIVE_WINDOW_MS
        })

        let scoresById = new Map<string, OddsApiScoreItem>()
        if (hasLiveInLeague || pendingMatchIds.size > 0) {
          const daysQuery = pendingMatchIds.size > 0 ? '?daysFrom=2&dateFormat=iso' : '?dateFormat=iso'
          try {
            const scoresRes = await this.fetchOddsApi<OddsApiScoreItem[]>(
              `/sports/${encodeURIComponent(league.oddsApiKey)}/scores${daysQuery}`
            )
            scoresById = new Map(scoresRes.data.map((s) => [s.id, s]))

            // Also update completed matches for pending bet settlement
            for (const s of scoresRes.data) {
              if (s.completed && pendingMatchIds.has(s.id) && s.scores) {
                const hs = Number(
                  s.scores.find((x) => x.name === s.home_team)?.score ?? NaN
                )
                const as = Number(
                  s.scores.find((x) => x.name === s.away_team)?.score ?? NaN
                )
                if (Number.isFinite(hs) && Number.isFinite(as)) {
                  await supabaseAdmin
                    .from('sport_matches')
                    .update({
                      completed: true,
                      is_live: false,
                      home_score: hs,
                      away_score: as,
                      score_or_time: `${hs}–${as} · FT`,
                      updated_at: new Date().toISOString(),
                    })
                    .eq('id', s.id)
                }
              }
            }
          } catch {
            // Non-fatal if scores endpoint fails for a specific league
          }
        }

        // Keep up to 10 soonest matches per league to keep UI snappy and clean
        const sortedEvents = [...events]
          .sort(
            (a, b) =>
              Date.parse(a.commence_time) - Date.parse(b.commence_time)
          )
          .slice(0, 10)

        for (let idx = 0; idx < sortedEvents.length; idx++) {
          const ev = sortedEvents[idx]
          const extracted = this.extractMarketsFromBookmakers(
            ev,
            league.hasDraw
          )
          if (!extracted) continue

          const scoreInfo = scoresById.get(ev.id)
          if (scoreInfo?.completed) continue

          const startMs = Date.parse(ev.commence_time)
          const elapsedMs = nowMs - startMs
          if (elapsedMs > MAX_LIVE_WINDOW_MS) continue

          const isLive = startMs <= nowMs && elapsedMs <= MAX_LIVE_WINDOW_MS
          let homeScore: number | null = null
          let awayScore: number | null = null

          if (scoreInfo?.scores) {
            const h = Number(
              scoreInfo.scores.find((s) => s.name === ev.home_team)?.score ??
                NaN
            )
            const a = Number(
              scoreInfo.scores.find((s) => s.name === ev.away_team)?.score ??
                NaN
            )
            if (Number.isFinite(h) && Number.isFinite(a)) {
              homeScore = h
              awayScore = a
            }
          }

          const kickoffLabel = formatKickoffLabel(ev.commence_time)
          const scoreOrTime = isLive
            ? homeScore !== null && awayScore !== null
              ? `${homeScore}–${awayScore} · Live`
              : 'Live'
            : kickoffLabel

          const status = isLive
            ? 'live'
            : league.isTop && idx < 3
              ? 'highlights'
              : 'upcoming'

          matchRows.push({
            id: ev.id,
            league_id: league.id,
            home_team: ev.home_team,
            away_team: ev.away_team,
            kickoff_label: kickoffLabel,
            commence_time: ev.commence_time,
            is_live: isLive,
            completed: false,
            home_score: homeScore,
            away_score: awayScore,
            live_minute: isLive
              ? homeScore !== null && awayScore !== null
                ? `${homeScore}–${awayScore} · Live`
                : 'Live'
              : null,
            score_or_time: scoreOrTime,
            odds_1: extracted.odds1,
            odds_x: extracted.oddsX,
            odds_2: extracted.odds2,
            total_line: extracted.totalLine,
            odds_over: extracted.oddsOver,
            odds_under: extracted.oddsUnder,
            bookmaker: extracted.bookmaker,
            more_markets_count: extracted.moreMarketsCount,
            status,
            is_featured_home: false,
            sort_order: sortCounter++,
            updated_at: new Date().toISOString(),
          })
        }
      }

      if (matchRows.length > 0) {
        // Mark top 5 matches for Home page Featured Matches (preferring 3-way soccer/live matches first)
        const featuredIndices = matchRows
          .map((m, index) => ({ m, index }))
          .sort((a, b) => {
            const aHasDraw = a.m.odds_x !== null ? 1 : 0
            const bHasDraw = b.m.odds_x !== null ? 1 : 0
            if (aHasDraw !== bHasDraw) return bHasDraw - aHasDraw
            const aLive = a.m.is_live ? 1 : 0
            const bLive = b.m.is_live ? 1 : 0
            if (aLive !== bLive) return bLive - aLive
            return a.index - b.index
          })
          .slice(0, 5)

        for (const item of featuredIndices) {
          matchRows[item.index].is_featured_home = true
        }

        const { error: leagueErr } = await supabaseAdmin
          .from('sport_leagues')
          .upsert(leagueRows, { onConflict: 'id' })
        if (leagueErr) throw new Error(leagueErr.message)

        // Remove stale mock matches or expired matches not in the fresh active batch
        // while keeping completed matches referenced by pending bets until settled
        await this.settleCompletedBets()

        const activeIds = matchRows.map((m) => String(m.id))
        await supabaseAdmin
          .from('sport_matches')
          .delete()
          .not('id', 'in', `(${activeIds.map((id) => `"${id}"`).join(',')})`)

        const { error: matchErr } = await supabaseAdmin
          .from('sport_matches')
          .upsert(matchRows, { onConflict: 'id' })
        if (matchErr) throw new Error(matchErr.message)

        await this.refreshCategoryLiveCounts(leagueRows, matchRows)
        await this.rebuildRecommendedBets(matchRows)
        responseCache.invalidate(['home', 'sport'])
      }

      const nowIso = new Date().toISOString()
      this.cachedState.lastPrematchSyncAt = nowIso
      this.cachedState.lastLiveSyncAt = nowIso
      this.cachedState.syncedLeaguesCount = leagueRows.length
      this.cachedState.syncedMatchesCount = matchRows.length

      await this.persistState({
        plan_tier: this.currentTier,
        last_prematch_sync_at: nowIso,
        last_live_sync_at: nowIso,
        credits_remaining: this.cachedState.creditsRemaining,
        credits_used: this.cachedState.creditsUsed,
        synced_leagues_count: leagueRows.length,
        synced_matches_count: matchRows.length,
        last_error: this.cachedState.lastError,
      })

      console.log(
        `[OddsSync] Synced ${matchRows.length} matches across ${leagueRows.length} leagues (tier=${this.currentTier}, remaining=${this.cachedState.creditsRemaining ?? '?'})`
      )
    } catch (err) {
      const msg = (err as Error).message
      this.cachedState.lastError = msg
      await this.persistState({ last_error: msg })
      console.error('[OddsSync] Sync failed:', msg)
    } finally {
      this.isSyncing = false
    }

    return this.getStatus()
  }

  /**
   * Smart Live Polling (used on 20k / 100k / 5m / 15m plans):
   * Only queries /scores for leagues that currently have an active live match window.
   */
  async syncLiveScoresOnly(): Promise<void> {
    if (!this.hasApiKey || this.isSyncing) return
    const preset = this.getPreset()
    if (
      this.cachedState.creditsRemaining !== null &&
      this.cachedState.creditsRemaining <= preset.minReserveCredits
    ) {
      return
    }

    this.isSyncing = true
    try {
      const nowIso = new Date().toISOString()
      const { data: activeMatches } = await supabaseAdmin
        .from('sport_matches')
        .select('id, league_id, home_team, away_team, commence_time')
        .eq('completed', false)
        .lte('commence_time', nowIso)

      if (!activeMatches || activeMatches.length === 0) return

      const leagueIds = Array.from(
        new Set(activeMatches.map((m) => m.league_id))
      )
      const { data: leagues } = await supabaseAdmin
        .from('sport_leagues')
        .select('id, odds_api_key')
        .in('id', leagueIds)

      for (const league of leagues ?? []) {
        if (!league.odds_api_key) continue
        const { data: scores } = await this.fetchOddsApi<OddsApiScoreItem[]>(
          `/sports/${encodeURIComponent(league.odds_api_key)}/scores?daysFrom=1&dateFormat=iso`
        )

        for (const s of scores) {
          let hs: number | null = null
          let as: number | null = null
          if (s.scores) {
            const h = Number(
              s.scores.find((x) => x.name === s.home_team)?.score ?? NaN
            )
            const a = Number(
              s.scores.find((x) => x.name === s.away_team)?.score ?? NaN
            )
            if (Number.isFinite(h) && Number.isFinite(a)) {
              hs = h
              as = a
            }
          }

          if (s.completed) {
            await supabaseAdmin
              .from('sport_matches')
              .update({
                completed: true,
                is_live: false,
                home_score: hs,
                away_score: as,
                score_or_time:
                  hs !== null && as !== null ? `${hs}–${as} · FT` : 'FT',
                updated_at: new Date().toISOString(),
              })
              .eq('id', s.id)
          } else if (Date.parse(s.commence_time) <= Date.now()) {
            const label =
              hs !== null && as !== null ? `${hs}–${as} · Live` : 'Live'
            await supabaseAdmin
              .from('sport_matches')
              .update({
                is_live: true,
                home_score: hs,
                away_score: as,
                live_minute: label,
                score_or_time: label,
                status: 'live',
                updated_at: new Date().toISOString(),
              })
              .eq('id', s.id)
          }
        }
      }

      await this.settleCompletedBets()
      responseCache.invalidate(['home', 'sport'])

      const syncedAt = new Date().toISOString()
      this.cachedState.lastLiveSyncAt = syncedAt
      await this.persistState({
        last_live_sync_at: syncedAt,
        credits_remaining: this.cachedState.creditsRemaining,
        credits_used: this.cachedState.creditsUsed,
      })
    } catch (err) {
      console.error('[OddsSync] Live scores poll error:', (err as Error).message)
    } finally {
      this.isSyncing = false
    }
  }

  private async refreshCategoryLiveCounts(
    leagueRows: Record<string, unknown>[],
    matchRows: Record<string, unknown>[]
  ): Promise<void> {
    const sportByLeague = new Map<string, string>()
    for (const l of leagueRows) {
      sportByLeague.set(String(l.id), String(l.sport_id))
    }

    const liveCounts = new Map<string, number>()
    for (const m of matchRows) {
      if (!m.is_live) continue
      const sportId = sportByLeague.get(String(m.league_id))
      if (!sportId) continue
      liveCounts.set(sportId, (liveCounts.get(sportId) ?? 0) + 1)
    }

    const { data: cats } = await supabaseAdmin
      .from('sport_categories')
      .select('id')

    for (const cat of cats ?? []) {
      const count = liveCounts.get(cat.id) ?? null
      await supabaseAdmin
        .from('sport_categories')
        .update({ live_count: count && count > 0 ? count : null })
        .eq('id', cat.id)
    }
  }

  private async rebuildRecommendedBets(
    matchRows: Record<string, unknown>[]
  ): Promise<void> {
    if (matchRows.length < 4) return

    // Pick up to 6 diverse attractive matches for 3 accumulator cards
    const pool = matchRows.slice(0, 12)
    const pairs = [
      [pool[0], pool[1]],
      [pool[2] ?? pool[0], pool[3] ?? pool[1]],
      [pool[4] ?? pool[1], pool[5] ?? pool[2] ?? pool[0]],
    ]

    const betRows: Record<string, unknown>[] = []
    const legRows: Record<string, unknown>[] = []

    pairs.forEach((legs, idx) => {
      const betId = `rec-${idx + 1}`
      let combinedOdds = 1

      legs.forEach((m, legIdx) => {
        const o1 = Number(m.odds_1)
        const o2 = Number(m.odds_2)
        const pickHome = o1 <= o2
        const chosenOutcome = pickHome ? '1' : '2'
        const chosenOdds = pickHome ? o1 : o2
        const teamName = pickHome ? String(m.home_team) : String(m.away_team)
        combinedOdds *= chosenOdds

        legRows.push({
          id: `leg-${idx + 1}-${legIdx + 1}`,
          bet_id: betId,
          match_id: String(m.id),
          pick_label: `${teamName} to win`,
          match_label: `${m.home_team} vs ${m.away_team}`,
          outcome: chosenOutcome,
          odds: chosenOdds,
          sort_order: legIdx + 1,
        })
      })

      const boostedTotal = Number((combinedOdds * 1.03).toFixed(2))
      const codeSuffix = String(legs[0].id).slice(0, 6).toUpperCase()
      betRows.push({
        id: betId,
        total_odds: boostedTotal,
        boost_label: 'Win boost 3%',
        code: `KL${idx + 1}${codeSuffix}`,
        sort_order: idx + 1,
      })
    })

    await supabaseAdmin.from('recommended_bet_legs').delete().neq('id', '')
    await supabaseAdmin
      .from('recommended_bets')
      .upsert(betRows, { onConflict: 'id' })
    await supabaseAdmin
      .from('recommended_bet_legs')
      .upsert(legRows, { onConflict: 'id' })
  }

  /**
   * Automatically grades pending bets once all their matches are completed,
   * and credits winnings to the user's balance!
   */
  async settleCompletedBets(): Promise<void> {
    try {
      const { data: pendingBets, error } = await supabaseAdmin
        .from('bets')
        .select('id, ticket_id, user_id, possible_win, status, bet_picks(*)')
        .eq('status', 'pending')

      if (error || !pendingBets || pendingBets.length === 0) return

      const allMatchIds = new Set<string>()
      for (const bet of pendingBets) {
        for (const p of bet.bet_picks ?? []) {
          allMatchIds.add(p.match_id)
        }
      }
      if (allMatchIds.size === 0) return

      const { data: matches } = await supabaseAdmin
        .from('sport_matches')
        .select('id, completed, home_score, away_score')
        .in('id', Array.from(allMatchIds))

      const matchMap = new Map((matches ?? []).map((m) => [m.id, m]))

      for (const bet of pendingBets) {
        const picks = bet.bet_picks ?? []
        if (picks.length === 0) continue

        let hasPendingPick = false
        let hasLostPick = false

        for (const pick of picks) {
          const m = matchMap.get(pick.match_id)
          if (
            !m ||
            !m.completed ||
            m.home_score === null ||
            m.away_score === null
          ) {
            hasPendingPick = true
            continue
          }

          const hs = Number(m.home_score)
          const as = Number(m.away_score)
          let won = false

          switch (pick.outcome) {
            case '1':
              won = hs > as
              break
            case 'X':
              won = hs === as
              break
            case '2':
              won = as > hs
              break
            case '1X':
              won = hs >= as
              break
            case '12':
              won = hs !== as
              break
            case 'X2':
              won = as >= hs
              break
            case 'Over':
              won =
                pick.total_line !== null && pick.total_line !== undefined
                  ? hs + as > Number(pick.total_line)
                  : false
              break
            case 'Under':
              won =
                pick.total_line !== null && pick.total_line !== undefined
                  ? hs + as < Number(pick.total_line)
                  : false
              break
          }

          if (!won) {
            hasLostPick = true
          }
        }

        if (hasLostPick) {
          const settledAt = new Date().toISOString()
          await supabaseAdmin
            .from('bets')
            .update({ status: 'lost', settled_at: settledAt })
            .eq('id', bet.id)
          await accountService.recordBetSettled(bet.user_id, {
            ticketId: String((bet as { ticket_id?: string }).ticket_id ?? bet.id),
            status: 'lost',
            payout: 0,
            settledAt,
          })
        } else if (!hasPendingPick) {
          const settledAt = new Date().toISOString()
          await supabaseAdmin
            .from('bets')
            .update({ status: 'won', settled_at: settledAt })
            .eq('id', bet.id)

          const { data: profile } = await supabaseAdmin
            .from('profiles')
            .select('balance')
            .eq('id', bet.user_id)
            .maybeSingle()

          let updatedBalance: number | undefined
          if (profile) {
            updatedBalance = Number(
              (Number(profile.balance) + Number(bet.possible_win)).toFixed(2)
            )
            await supabaseAdmin
              .from('profiles')
              .update({ balance: updatedBalance })
              .eq('id', bet.user_id)
          }

          await accountService.recordBetSettled(bet.user_id, {
            ticketId: String((bet as { ticket_id?: string }).ticket_id ?? bet.id),
            status: 'won',
            payout: Number(bet.possible_win),
            balanceAfter: updatedBalance,
            settledAt,
          })
        }
      }
    } catch {
      // Ignore if status column hasn't been migrated yet
    }
  }

  private async persistState(patch: Record<string, unknown>): Promise<void> {
    try {
      await supabaseAdmin.from('odds_sync_state').upsert(
        {
          id: 'singleton',
          ...patch,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
    } catch {
      // Ignore if odds_sync_state table does not exist yet
    }
  }
}

export const oddsSyncService = new OddsSyncService()
