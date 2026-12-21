import { Router } from 'express'
import { z } from 'zod'
import { supabaseAdmin } from '../config/supabase.js'
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js'
import { accountService } from '../services/account.service.js'
import { calculateDoubleChanceOdds } from '../services/oddsSync.service.js'

export const betsRouter = Router()

const OUTCOME_ENUM = z.enum([
  '1',
  'X',
  '2',
  '1X',
  '12',
  'X2',
  'Over',
  'Under',
])

const placeBetSchema = z.object({
  stake: z.number().positive(),
  picks: z
    .array(
      z.object({
        matchId: z.string().min(1),
        matchLabel: z.string().min(1),
        outcome: OUTCOME_ENUM,
        odds: z.number().positive(),
        totalLine: z.number().optional(),
      })
    )
    .min(1),
})

betsRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = placeBetSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bet payload' })
    return
  }

  const userId = req.user!.id
  const { stake, picks } = parsed.data

  try {
    await accountService.assertBetAllowed(userId, stake)
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
    return
  }

  const { data: profile, error: profileErr } = await supabaseAdmin
    .from('profiles')
    .select('balance')
    .eq('id', userId)
    .single()

  if (profileErr || !profile) {
    res.status(404).json({ error: 'User profile not found' })
    return
  }

  const currentBalance = Number(profile.balance)
  if (currentBalance < stake) {
    res.status(400).json({ error: 'Insufficient balance' })
    return
  }

  // Verify referenced matches against sport_matches (prevent betting on finished matches & verify server odds)
  const matchIds = picks.map((p) => p.matchId)
  const { data: dbMatches } = await supabaseAdmin
    .from('sport_matches')
    .select('*')
    .in('id', matchIds)

  const matchById = new Map((dbMatches ?? []).map((m) => [m.id, m]))

  let verifiedPicks: {
    matchId: string
    matchLabel: string
    outcome: z.infer<typeof OUTCOME_ENUM>
    odds: number
    totalLine?: number
    resolvedLine: number | null
  }[]
  let totalOdds: number

  try {
    verifiedPicks = picks.map((p) => {
      const dbMatch = matchById.get(p.matchId)
      if (!dbMatch) {
        return { ...p, resolvedLine: p.totalLine ?? null }
      }

      if (dbMatch.completed === true) {
        throw new Error(
          `Match "${dbMatch.home_team} vs ${dbMatch.away_team}" has already finished`
        )
      }

      let authoritativeOdds = p.odds
      const resolvedLine: number | null =
        p.totalLine ??
        (dbMatch.total_line !== null && dbMatch.total_line !== undefined
          ? Number(dbMatch.total_line)
          : null)

      const o1 = Number(dbMatch.odds_1)
      const oX =
        dbMatch.odds_x !== null && dbMatch.odds_x !== undefined
          ? Number(dbMatch.odds_x)
          : null
      const o2 = Number(dbMatch.odds_2)

      switch (p.outcome) {
        case '1':
          authoritativeOdds = o1
          break
        case 'X':
          if (oX === null) {
            throw new Error(
              'Draw outcome is not available for this 2-way match'
            )
          }
          authoritativeOdds = oX
          break
        case '2':
          authoritativeOdds = o2
          break
        case '1X':
        case '12':
        case 'X2': {
          const dc = calculateDoubleChanceOdds(o1, oX, o2)
          if (dc) authoritativeOdds = dc[p.outcome]
          break
        }
        case 'Over':
          if (dbMatch.odds_over != null) {
            authoritativeOdds = Number(dbMatch.odds_over)
          }
          break
        case 'Under':
          if (dbMatch.odds_under != null) {
            authoritativeOdds = Number(dbMatch.odds_under)
          }
          break
      }

      return {
        ...p,
        odds: authoritativeOdds,
        resolvedLine,
      }
    })

    totalOdds = Number(
      verifiedPicks.reduce((acc, p) => acc * p.odds, 1).toFixed(2)
    )
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
    return
  }

  const possibleWin = Math.round(stake * totalOdds)
  const ticketId = `KL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`

  const { data: bet, error: betErr } = await supabaseAdmin
    .from('bets')
    .insert({
      ticket_id: ticketId,
      user_id: userId,
      total_odds: totalOdds,
      stake,
      possible_win: possibleWin,
    })
    .select('id, ticket_id, total_odds, stake, possible_win, created_at')
    .single()

  if (betErr || !bet) {
    res.status(500).json({ error: betErr?.message ?? 'Failed to save bet' })
    return
  }

  // Insert picks (gracefully fallback if total_line column hasn't been migrated yet)
  let { error: picksErr } = await supabaseAdmin.from('bet_picks').insert(
    verifiedPicks.map((p) => ({
      bet_id: bet.id,
      match_id: p.matchId,
      match_label: p.matchLabel,
      outcome: p.outcome,
      total_line: p.resolvedLine,
      odds: p.odds,
    }))
  )

  if (picksErr && picksErr.message.includes('total_line')) {
    const fallbackRes = await supabaseAdmin.from('bet_picks').insert(
      verifiedPicks.map((p) => ({
        bet_id: bet.id,
        match_id: p.matchId,
        match_label: p.matchLabel,
        outcome: p.outcome,
        odds: p.odds,
      }))
    )
    picksErr = fallbackRes.error
  }

  if (picksErr) {
    res.status(500).json({ error: picksErr.message })
    return
  }

  const newBalance = Number((currentBalance - stake).toFixed(2))
  await supabaseAdmin
    .from('profiles')
    .update({ balance: newBalance })
    .eq('id', userId)

  await accountService.recordBetPlaced(userId, {
    ticketId: bet.ticket_id,
    stake: Number(bet.stake),
    possibleWin: Number(bet.possible_win),
    balanceAfter: newBalance,
    placedAt: bet.created_at,
  })

  res.status(201).json({
    ticketId: bet.ticket_id,
    totalOdds: Number(bet.total_odds),
    stake: Number(bet.stake),
    possibleWin: Number(bet.possible_win),
    placedAt: bet.created_at,
    balance: newBalance,
  })
})

betsRouter.get('/my', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id
  let betsData: Record<string, unknown>[] = []

  const { data, error } = await supabaseAdmin
    .from('bets')
    .select('id, ticket_id, total_odds, stake, possible_win, status, settled_at, created_at, bet_picks(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    // Fallback if status/settled_at not migrated yet
    const fallback = await supabaseAdmin
      .from('bets')
      .select('id, ticket_id, total_odds, stake, possible_win, created_at, bet_picks(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    if (fallback.error) {
      res.status(500).json({ error: fallback.error.message })
      return
    }
    betsData = (fallback.data ?? []) as Record<string, unknown>[]
  } else {
    betsData = (data ?? []) as Record<string, unknown>[]
  }

  // Enrich bet_picks with live/completed match status & scores from sport_matches
  const matchIds = new Set<string>()
  for (const b of betsData) {
    const picks = (b.bet_picks as Record<string, unknown>[] | undefined) ?? []
    for (const p of picks) {
      if (p.match_id) matchIds.add(String(p.match_id))
    }
  }

  const matchInfoById = new Map<
    string,
    {
      is_live: boolean
      completed: boolean
      home_score: number | null
      away_score: number | null
      score_or_time: string
    }
  >()

  if (matchIds.size > 0) {
    const { data: matches } = await supabaseAdmin
      .from('sport_matches')
      .select('id, is_live, completed, home_score, away_score, score_or_time')
      .in('id', Array.from(matchIds))

    for (const m of matches ?? []) {
      matchInfoById.set(m.id, {
        is_live: Boolean(m.is_live),
        completed: Boolean(m.completed),
        home_score: m.home_score ?? null,
        away_score: m.away_score ?? null,
        score_or_time: String(m.score_or_time ?? ''),
      })
    }
  }

  const enriched = betsData.map((b) => {
    const picks = ((b.bet_picks as Record<string, unknown>[] | undefined) ?? []).map(
      (p) => {
        const mInfo = matchInfoById.get(String(p.match_id ?? ''))
        return {
          ...p,
          match_score_label: mInfo?.score_or_time ?? null,
          match_is_live: mInfo?.is_live ?? false,
          match_completed: mInfo?.completed ?? false,
          home_score: mInfo?.home_score ?? null,
          away_score: mInfo?.away_score ?? null,
        }
      }
    )
    return {
      ...b,
      bet_picks: picks,
    }
  })

  res.json({ bets: enriched })
})
