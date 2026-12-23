import { Router } from 'express'
import { z } from 'zod'
import { supabaseAdmin } from '../config/supabase.js'
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js'
import { spinService } from '../services/spin.service.js'

export const spinRouter = Router()

async function resolveOptionalUserId(
  authHeader?: string
): Promise<string | null> {
  if (!authHeader?.startsWith('Bearer ')) return null
  const token = authHeader.slice('Bearer '.length).trim()
  if (!token) return null
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token)
    if (error || !data?.user) return null
    return data.user.id
  } catch {
    return null
  }
}

const executeSpinSchema = z.object({
  code: z.string().min(1, 'Please enter your spin code').max(64),
})

spinRouter.post('/execute', async (req, res) => {
  const parsed = executeSpinSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({
      error:
        parsed.error.issues[0]?.message ?? 'Please enter a valid spin code.',
    })
    return
  }

  try {
    const userId = await resolveOptionalUserId(req.headers.authorization)
    const result = await spinService.executeSpin(parsed.data.code, userId)
    res.json(result)
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

const claimSpinSchema = z.object({
  claimToken: z.string().min(32).max(128),
})

spinRouter.post(
  '/claim',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const parsed = claimSpinSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid claim token format' })
      return
    }

    try {
      const result = await spinService.claimGuestSpin(
        parsed.data.claimToken,
        req.user!.id
      )
      res.json(result)
    } catch (err) {
      res.status(409).json({ error: (err as Error).message })
    }
  }
)
