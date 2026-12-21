import { Router } from 'express'
import { z } from 'zod'
import { supabaseAdmin, supabaseAuth } from '../config/supabase.js'
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js'
import { accountService } from '../services/account.service.js'

export const authRouter = Router()

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

authRouter.post('/register', async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email or password (min 6 chars)' })
    return
  }

  const { email, password } = parsed.data

  // Create confirmed user via admin client so registration works immediately
  const { data: created, error: createError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })

  if (createError || !created.user) {
    res.status(400).json({ error: createError?.message ?? 'Registration failed' })
    return
  }

  const { error: profileError } = await supabaseAdmin.from('profiles').insert({
    id: created.user.id,
    email,
    balance: 50000,
  })

  if (profileError) {
    res.status(500).json({ error: profileError.message })
    return
  }

  const { data: sessionData, error: signInError } =
    await supabaseAuth.auth.signInWithPassword({ email, password })

  if (signInError || !sessionData.session) {
    res.status(500).json({ error: signInError?.message ?? 'Login after register failed' })
    return
  }

  const userPayload = await accountService.getAuthMePayload(
    created.user.id,
    req
  )

  res.status(201).json({
    accessToken: sessionData.session.access_token,
    refreshToken: sessionData.session.refresh_token,
    user: userPayload,
  })
})

authRouter.post('/login', async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email or password' })
    return
  }

  const { email, password } = parsed.data
  const { data, error } = await supabaseAuth.auth.signInWithPassword({
    email,
    password,
  })

  if (error || !data.session || !data.user) {
    res.status(401).json({ error: error?.message ?? 'Invalid credentials' })
    return
  }

  const userPayload = await accountService.getAuthMePayload(data.user.id, req)

  res.json({
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    user: userPayload,
  })
})

authRouter.post('/refresh', async (req, res) => {
  const refreshToken = z.string().min(1).safeParse(req.body?.refreshToken)
  if (!refreshToken.success) {
    res.status(400).json({ error: 'Missing refreshToken' })
    return
  }

  const { data, error } = await supabaseAuth.auth.refreshSession({
    refresh_token: refreshToken.data,
  })

  if (error || !data.session) {
    res.status(401).json({ error: error?.message ?? 'Session refresh failed' })
    return
  }

  res.json({
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  })
})

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userPayload = await accountService.getAuthMePayload(
      req.user!.id,
      req
    )
    res.json({ user: userPayload })
  } catch (err) {
    res.status(404).json({ error: (err as Error).message })
  }
})
