import { Router } from 'express'
import { z } from 'zod'
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js'
import { accountService } from '../services/account.service.js'

export const accountRouter = Router()

accountRouter.use(requireAuth)

// 2.1 Account Overview
accountRouter.get('/overview', async (req: AuthenticatedRequest, res) => {
  try {
    const data = await accountService.getOverview(req.user!.id, req)
    res.json(data)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

// 2.5 Personal Information
const updateProfileSchema = z.object({
  firstName: z.string().max(80).default(''),
  lastName: z.string().max(80).default(''),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be YYYY-MM-DD')
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  phone: z.string().max(24).default(''),
  addressLine: z.string().max(160).default(''),
  city: z.string().max(80).default(''),
  state: z.string().max(80).default(''),
})

accountRouter.patch('/profile', async (req: AuthenticatedRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Invalid profile data',
    })
    return
  }

  try {
    const profile = await accountService.updatePersonalInfo(
      req.user!.id,
      parsed.data
    )
    res.json({ profile })
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

// 2.2 Wallet
accountRouter.get('/wallet', async (req: AuthenticatedRequest, res) => {
  try {
    const data = await accountService.getWalletData(req.user!.id)
    res.json(data)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

// 2.7 Bank Accounts & Payment Methods
accountRouter.get('/bank-accounts', async (req: AuthenticatedRequest, res) => {
  try {
    const methods = await accountService.getPaymentMethods(req.user!.id)
    res.json({ paymentMethods: methods })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

const addPaymentMethodSchema = z.object({
  methodType: z.enum(['bank_account', 'opay', 'palmpay', 'paystack']),
  providerName: z.string().min(2).max(80),
  accountHolderName: z.string().min(2).max(120),
  accountNumber: z.string().min(10).max(16),
  setAsPrimary: z.boolean().optional(),
  currentPassword: z.string().min(1, 'Current password is required to confirm changes'),
})

accountRouter.post('/bank-accounts', async (req: AuthenticatedRequest, res) => {
  const parsed = addPaymentMethodSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Invalid bank account details',
    })
    return
  }

  try {
    const methods = await accountService.addPaymentMethod(
      req.user!.id,
      parsed.data
    )
    res.status(201).json({ paymentMethods: methods })
  } catch (err) {
    res.status(400).json({ error: (err as Error).message })
  }
})

accountRouter.patch(
  '/bank-accounts/:id/primary',
  async (req: AuthenticatedRequest, res) => {
    try {
      const methods = await accountService.setPrimaryPaymentMethod(
        req.user!.id,
        String(req.params.id)
      )
      res.json({ paymentMethods: methods })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

const confirmPasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
})

accountRouter.delete(
  '/bank-accounts/:id',
  async (req: AuthenticatedRequest, res) => {
    const parsed = confirmPasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter your current password to remove a saved account',
      })
      return
    }

    try {
      const methods = await accountService.removePaymentMethod(
        req.user!.id,
        String(req.params.id),
        parsed.data.currentPassword
      )
      res.json({ paymentMethods: methods })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

// 2.4 Bonuses & Rewards
accountRouter.get('/bonuses', async (req: AuthenticatedRequest, res) => {
  try {
    const bonuses = await accountService.getBonuses(req.user!.id)
    res.json({ bonuses })
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

accountRouter.post(
  '/bonuses/:id/activate',
  async (req: AuthenticatedRequest, res) => {
    try {
      const bonuses = await accountService.activateBonus(
        req.user!.id,
        String(req.params.id)
      )
      res.json({ bonuses })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

accountRouter.post(
  '/bonuses/:id/cancel',
  async (req: AuthenticatedRequest, res) => {
    try {
      const bonuses = await accountService.cancelBonus(
        req.user!.id,
        String(req.params.id)
      )
      res.json({ bonuses })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

// 2.6 Verification / KYC
accountRouter.get('/kyc', async (req: AuthenticatedRequest, res) => {
  try {
    const data = await accountService.getKycOverview(req.user!.id)
    res.json(data)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

// 2.8 Messages & Notifications
accountRouter.get('/notifications', async (req: AuthenticatedRequest, res) => {
  try {
    const data = await accountService.getNotifications(req.user!.id)
    res.json(data)
  } catch (err) {
    res.status(500).json({ error: (err as Error).message })
  }
})

accountRouter.patch(
  '/notifications/:id',
  async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ isRead: z.boolean() }).safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: 'isRead boolean is required' })
      return
    }
    try {
      const data = await accountService.setNotificationRead(
        req.user!.id,
        String(req.params.id),
        parsed.data.isRead
      )
      res.json(data)
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

accountRouter.post(
  '/notifications/read-all',
  async (req: AuthenticatedRequest, res) => {
    try {
      const data = await accountService.markAllNotificationsRead(req.user!.id)
      res.json(data)
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }
)

// 2.9 Security & Settings
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(6, 'New password must be at least 6 characters'),
})

accountRouter.post(
  '/security/change-password',
  async (req: AuthenticatedRequest, res) => {
    const parsed = changePasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid password input',
      })
      return
    }
    if (parsed.data.currentPassword === parsed.data.newPassword) {
      res.status(400).json({
        error: 'New password must be different from your current password',
      })
      return
    }

    try {
      await accountService.changePassword(
        req.user!.id,
        parsed.data.currentPassword,
        parsed.data.newPassword
      )
      res.json({ ok: true })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

accountRouter.get(
  '/security/sessions',
  async (req: AuthenticatedRequest, res) => {
    try {
      const sessions = await accountService.getSessions(req.user!.id, req)
      res.json({ sessions })
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }
)

accountRouter.delete(
  '/security/sessions/:id',
  async (req: AuthenticatedRequest, res) => {
    try {
      const sessions = await accountService.revokeSession(
        req.user!.id,
        String(req.params.id),
        req
      )
      res.json({ sessions })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

accountRouter.post(
  '/security/sessions/revoke-others',
  async (req: AuthenticatedRequest, res) => {
    try {
      const sessions = await accountService.revokeOtherSessions(
        req.user!.id,
        req
      )
      res.json({ sessions })
    } catch (err) {
      res.status(500).json({ error: (err as Error).message })
    }
  }
)

const notificationPrefsSchema = z.object({
  system: z.boolean(),
  transactions: z.boolean(),
  bonuses: z.boolean(),
  email: z.boolean(),
  sms: z.boolean(),
})

accountRouter.patch(
  '/security/notifications',
  async (req: AuthenticatedRequest, res) => {
    const parsed = notificationPrefsSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid notification preferences' })
      return
    }
    try {
      const notificationPrefs = await accountService.updateNotificationPrefs(
        req.user!.id,
        parsed.data
      )
      res.json({ notificationPrefs })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)

const responsibleGamingSchema = z.object({
  dailyDepositLimit: z.number().positive().nullable(),
  weeklyDepositLimit: z.number().positive().nullable(),
  dailyStakeLimit: z.number().positive().nullable(),
  selfExclusionDays: z.number().int().positive().nullable().optional(),
  clearSelfExclusion: z.boolean().optional(),
})

accountRouter.patch(
  '/security/responsible-gaming',
  async (req: AuthenticatedRequest, res) => {
    const parsed = responsibleGamingSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid responsible gaming limits',
      })
      return
    }
    try {
      const responsibleGaming = await accountService.updateResponsibleGaming(
        req.user!.id,
        parsed.data
      )
      res.json({ responsibleGaming })
    } catch (err) {
      res.status(400).json({ error: (err as Error).message })
    }
  }
)
