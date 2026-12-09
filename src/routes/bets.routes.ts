import { Router } from 'express'
import { z } from 'zod'
import { supabaseAdmin } from '../config/supabase.js'
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js'

export const betsRouter = Router()

const placeBetSchema = z.object({
  stake: z.number().positive(),
  picks: z
    .array(
      z.object({
        matchId: z.string().min(1),
        matchLabel: z.string().min(1),
        outcome: z.enum(['1', 'X', '2']),
        odds: z.number().positive(),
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

  const totalOdds = Number(
    picks.reduce((acc, p) => acc * p.odds, 1).toFixed(2)
  )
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

  const { error: picksErr } = await supabaseAdmin.from('bet_picks').insert(
    picks.map((p) => ({
      bet_id: bet.id,
      match_id: p.matchId,
      match_label: p.matchLabel,
      outcome: p.outcome,
      odds: p.odds,
    }))
  )

  if (picksErr) {
    res.status(500).json({ error: picksErr.message })
    return
  }

  const newBalance = Number((currentBalance - stake).toFixed(2))
  await supabaseAdmin
    .from('profiles')
    .update({ balance: newBalance })
    .eq('id', userId)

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
  const { data, error } = await supabaseAdmin
    .from('bets')
    .select('id, ticket_id, total_odds, stake, possible_win, created_at, bet_picks(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    res.status(500).json({ error: error.message })
    return
  }

  res.json({ bets: data ?? [] })
})
