import crypto from 'node:crypto'
import type { Request } from 'express'
import { supabaseAdmin, supabaseAuth } from '../config/supabase.js'

export type KycStatus =
  | 'not_verified'
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'additional_info_required'

export type WalletTxType =
  | 'deposit'
  | 'withdrawal'
  | 'bet_stake'
  | 'bet_payout'
  | 'bet_refund'
  | 'bonus_credit'

export type WalletTxStatus = 'pending' | 'completed' | 'failed' | 'cancelled'

export type PaymentMethodType =
  | 'bank_account'
  | 'opay'
  | 'palmpay'
  | 'paystack'

export interface NotificationPreferences {
  system: boolean
  transactions: boolean
  bonuses: boolean
  email: boolean
  sms: boolean
}

export interface ResponsibleGamingSettings {
  dailyDepositLimit: number | null
  weeklyDepositLimit: number | null
  dailyStakeLimit: number | null
  selfExcludedUntil: string | null
}

export interface AccountProfileDto {
  id: string
  accountNumber: string
  email: string
  balance: number
  freeSpins: number
  firstName: string
  lastName: string
  dateOfBirth: string | null
  phone: string
  addressLine: string
  city: string
  state: string
  country: string
  kycStatus: KycStatus
  emailVerified: boolean
  phoneVerified: boolean
  twoFactorEnabled: boolean
  createdAt: string
  notificationPrefs: NotificationPreferences
  responsibleGaming: ResponsibleGamingSettings
}

export interface SavedPaymentMethodDto {
  id: string
  methodType: PaymentMethodType
  providerName: string
  accountHolderName: string
  accountNumberMasked: string
  accountNumberLast4: string
  isPrimary: boolean
  isVerified: boolean
  createdAt: string
}

export interface WalletTransactionDto {
  id: string
  reference: string
  type: WalletTxType
  direction: 'credit' | 'debit'
  amount: number
  balanceAfter: number
  status: WalletTxStatus
  provider: string
  description: string
  ticketId?: string
  createdAt: string
}

export interface UserBonusDto {
  id: string
  templateId: string
  title: string
  badge: string
  category: 'sport' | 'casino' | 'welcome' | 'cashback'
  amountLabel: string
  bonusAmount: number
  wageringTarget: number
  wageringProgress: number
  status: 'available' | 'active' | 'completed' | 'expired' | 'cancelled'
  terms: string
  activatedAt: string | null
  expiresAt: string
}

export interface KycHistoryItemDto {
  id: string
  documentType: string
  documentNumberMasked: string
  status: Exclude<KycStatus, 'not_verified'>
  rejectionReason: string | null
  submittedAt: string
  reviewedAt: string | null
}

export interface AccountNotificationDto {
  id: string
  category: 'system' | 'admin' | 'transaction' | 'bonus'
  title: string
  body: string
  actionPath: string | null
  actionLabel: string | null
  isRead: boolean
  createdAt: string
}

export interface AccountSessionDto {
  id: string
  fingerprint: string
  deviceLabel: string
  ipAddress: string
  locationLabel: string
  lastActiveAt: string
  isCurrent: boolean
  createdAt: string
}

interface StoredSessionRecord {
  id: string
  fingerprint: string
  deviceLabel: string
  ipAddress: string
  locationLabel: string
  lastActiveAt: string
  revokedAt?: string | null
  createdAt: string
}

interface MetadataAccountStore {
  version: number
  accountNumber: string
  freeSpins: number
  firstName: string
  lastName: string
  dateOfBirth: string | null
  phone: string
  addressLine: string
  city: string
  state: string
  country: string
  kycStatus: KycStatus
  emailVerified: boolean
  phoneVerified: boolean
  twoFactorEnabled: boolean
  notificationPrefs: NotificationPreferences
  responsibleGaming: ResponsibleGamingSettings
  paymentMethods: SavedPaymentMethodDto[]
  transactions: WalletTransactionDto[]
  bonuses: UserBonusDto[]
  kycHistory: KycHistoryItemDto[]
  notifications: AccountNotificationDto[]
  sessions: StoredSessionRecord[]
}

function buildAccountNumber(userId: string): string {
  const clean = userId.replace(/-/g, '').toUpperCase()
  return `KL-${clean.slice(0, 8)}`
}

function maskAccountNumber(raw: string): { masked: string; last4: string } {
  const digits = raw.replace(/\s+/g, '')
  const last4 = digits.slice(-4)
  if (digits.length <= 4) {
    return { masked: digits, last4 }
  }
  const prefix = digits.slice(0, Math.min(3, digits.length - 4))
  const stars = '*'.repeat(Math.max(3, digits.length - prefix.length - 4))
  return {
    masked: `${prefix}${stars}${last4}`,
    last4,
  }
}

export function parseDeviceLabel(userAgent?: string): string {
  if (!userAgent) return 'Web Browser'
  const ua = userAgent.toLowerCase()
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('chrome/')
      ? 'Chrome'
      : ua.includes('firefox/')
        ? 'Firefox'
        : ua.includes('safari/')
          ? 'Safari'
          : 'Browser'
  const os = ua.includes('windows')
    ? 'Windows'
    : ua.includes('android')
      ? 'Android'
      : ua.includes('iphone') || ua.includes('ipad')
        ? 'iOS'
        : ua.includes('mac os')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : 'Device'
  return `${browser} on ${os}`
}

export function computeRequestFingerprint(req: Request): {
  fingerprint: string
  deviceLabel: string
  ipAddress: string
} {
  const ua = String(req.headers['user-agent'] ?? 'Unknown')
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')[0]
    .trim()
  const rawIp = forwarded || req.ip || '127.0.0.1'
  const ipAddress = rawIp === '::1' ? '127.0.0.1' : rawIp
  const fingerprint = crypto
    .createHash('sha256')
    .update(`${ua}|${ipAddress}`)
    .digest('hex')
    .slice(0, 16)
  return {
    fingerprint,
    deviceLabel: parseDeviceLabel(ua),
    ipAddress,
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function ensureUuid(id: string): string {
  return UUID_REGEX.test(id) ? id : crypto.randomUUID()
}

function buildDefaultBonuses(nowIso: string): UserBonusDto[] {
  const baseMs = Date.parse(nowIso) || Date.now()
  const inDays = (d: number) =>
    new Date(baseMs + d * 24 * 60 * 60 * 1000).toISOString()

  return [
    {
      id: crypto.randomUUID(),
      templateId: 'sp-welcome',
      title: '100% Welcome Deposit Bonus',
      badge: 'Welcome Offer',
      category: 'welcome',
      amountLabel: 'Up to ₦250,000',
      bonusAmount: 50000,
      wageringTarget: 150000,
      wageringProgress: 0,
      status: 'available',
      terms:
        '18+ Nigerian players only. Minimum qualifying deposit ₦500. 5x wagering requirement on Sports accumulator bets with 3+ selections at min odds 1.40 per selection within 30 days.',
      activatedAt: null,
      expiresAt: inDays(30),
    },
    {
      id: crypto.randomUUID(),
      templateId: 'sp-acc-boost',
      title: 'Multi-Bet Win Boost up to 100%',
      badge: 'Sportsbook Boost',
      category: 'sport',
      amountLabel: '3% – 100% Extra Payout',
      bonusAmount: 0,
      wageringTarget: 15000,
      wageringProgress: 0,
      status: 'active',
      terms:
        'Automatically boosts net winnings on winning accumulators with 5 or more selections (min odds 1.25 per pick). Maximum extra payout ₦5,000,000 per ticket.',
      activatedAt: nowIso,
      expiresAt: inDays(45),
    },
    {
      id: crypto.randomUUID(),
      templateId: 'sp-cashback',
      title: 'Weekend 10% Cashback Saver',
      badge: 'Weekly Cashback',
      category: 'cashback',
      amountLabel: '10% up to ₦50,000',
      bonusAmount: 25000,
      wageringTarget: 25000,
      wageringProgress: 0,
      status: 'available',
      terms:
        'Receive 10% of net weekend sports & casino losses back every Monday as a 1x wagering bonus credit. Minimum 3 settled bets between Friday 00:00 and Sunday 23:59 WAT.',
      activatedAt: null,
      expiresAt: inDays(14),
    },
    {
      id: crypto.randomUUID(),
      templateId: 'sp-free-bet',
      title: 'First Match Risk-Free Token',
      badge: 'Starter Reward',
      category: 'sport',
      amountLabel: '₦2,500 Free Bet',
      bonusAmount: 2500,
      wageringTarget: 5000,
      wageringProgress: 5000,
      status: 'completed',
      terms:
        'Introductory test-mode reward credited upon registration. Settled winnings exclude free-bet stake.',
      activatedAt: nowIso,
      expiresAt: inDays(7),
    },
  ]
}

function buildDefaultNotifications(
  accountNumber: string,
  createdAt: string
): AccountNotificationDto[] {
  return [
    {
      id: crypto.randomUUID(),
      category: 'system',
      title: 'Welcome to Kickline Nigeria',
      body: `Your personal account (${accountNumber}) is active with a ₦50,000 test balance. Place pre-match or live bets directly from the sportsbook and track every ticket in My Bets.`,
      actionPath: '/account/bets',
      actionLabel: 'Open My Bets',
      isRead: false,
      createdAt,
    },
    {
      id: crypto.randomUUID(),
      category: 'admin',
      title: 'Platform Operating in Test Mode',
      body: 'Live payment gateways (OPay, PalmPay, Paystack, NIBSS transfers) and external KYC document providers are currently paused while Kickline runs in test mode. Your account profile, bets, saved bank details and security settings are fully operational.',
      actionPath: '/account/wallet',
      actionLabel: 'View Wallet',
      isRead: false,
      createdAt,
    },
    {
      id: crypto.randomUUID(),
      category: 'bonus',
      title: 'Multi-Bet Win Boost Activated',
      body: 'Your Sportsbook Multi-Bet Win Boost (up to 100% extra winnings) is active on your account. Check Bonuses & Rewards for wagering progress and full terms.',
      actionPath: '/account/bonuses',
      actionLabel: 'View Bonuses',
      isRead: true,
      createdAt,
    },
  ]
}

function createInitialStore(
  userId: string,
  createdAt: string
): MetadataAccountStore {
  const accountNumber = buildAccountNumber(userId)
  return {
    version: 1,
    accountNumber,
    freeSpins: 0,
    firstName: '',
    lastName: '',
    dateOfBirth: null,
    phone: '',
    addressLine: '',
    city: '',
    state: '',
    country: 'Nigeria',
    kycStatus: 'not_verified',
    emailVerified: true,
    phoneVerified: false,
    twoFactorEnabled: false,
    notificationPrefs: {
      system: true,
      transactions: true,
      bonuses: true,
      email: true,
      sms: false,
    },
    responsibleGaming: {
      dailyDepositLimit: null,
      weeklyDepositLimit: null,
      dailyStakeLimit: null,
      selfExcludedUntil: null,
    },
    paymentMethods: [],
    transactions: [
      {
        id: crypto.randomUUID(),
        reference: `TXN-INIT-${accountNumber.replace('KL-', '')}`,
        type: 'bonus_credit',
        direction: 'credit',
        amount: 50000,
        balanceAfter: 50000,
        status: 'completed',
        provider: 'Kickline Test Mode',
        description: 'Initial Test Mode Account Balance',
        createdAt,
      },
    ],
    bonuses: buildDefaultBonuses(createdAt),
    kycHistory: [],
    notifications: buildDefaultNotifications(accountNumber, createdAt),
    sessions: [],
  }
}

class AccountService {
  private async loadUserContext(userId: string): Promise<{
    email: string
    balance: number
    createdAt: string
    rawMetadata: Record<string, unknown>
    store: MetadataAccountStore
  }> {
    const [{ data: profileRow }, { data: authData, error: authErr }] =
      await Promise.all([
        supabaseAdmin
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle(),
        supabaseAdmin.auth.admin.getUserById(userId),
      ])

    if (authErr || !authData?.user) {
      throw new Error(authErr?.message ?? 'Authenticated user not found')
    }

    const authUser = authData.user
    const email = profileRow?.email ?? authUser.email ?? ''
    const balance = Number(profileRow?.balance ?? 50000)
    const createdAt =
      profileRow?.created_at ?? authUser.created_at ?? new Date().toISOString()

    // Ensure profile row exists if missing
    if (!profileRow) {
      await supabaseAdmin.from('profiles').upsert(
        {
          id: userId,
          email,
          balance,
        },
        { onConflict: 'id' }
      )
    }

    const rawMetadata = (authUser.user_metadata ?? {}) as Record<
      string,
      unknown
    >
    const existing = rawMetadata.kickline_account as
      | Partial<MetadataAccountStore>
      | undefined
    const defaults = createInitialStore(userId, createdAt)

    const store: MetadataAccountStore = {
      ...defaults,
      ...existing,
      freeSpins:
        typeof (profileRow as Record<string, unknown> | null)?.free_spins ===
        'number'
          ? Math.max(
              Number((profileRow as Record<string, unknown>).free_spins),
              Number(existing?.freeSpins ?? 0)
            )
          : Number(existing?.freeSpins ?? 0),
      accountNumber:
        (profileRow as Record<string, unknown> | null)?.account_number
          ? String((profileRow as Record<string, unknown>).account_number)
          : (existing?.accountNumber ?? defaults.accountNumber),
      firstName:
        (profileRow as Record<string, unknown> | null)?.first_name !== undefined
          ? String((profileRow as Record<string, unknown>).first_name ?? existing?.firstName ?? '')
          : (existing?.firstName ?? ''),
      lastName:
        (profileRow as Record<string, unknown> | null)?.last_name !== undefined
          ? String((profileRow as Record<string, unknown>).last_name ?? existing?.lastName ?? '')
          : (existing?.lastName ?? ''),
      notificationPrefs: {
        ...defaults.notificationPrefs,
        ...(existing?.notificationPrefs ?? {}),
      },
      responsibleGaming: {
        ...defaults.responsibleGaming,
        ...(existing?.responsibleGaming ?? {}),
      },
      paymentMethods: Array.isArray(existing?.paymentMethods)
        ? existing.paymentMethods
        : defaults.paymentMethods,
      transactions:
        Array.isArray(existing?.transactions) &&
        existing.transactions.length > 0
          ? existing.transactions
          : defaults.transactions,
      bonuses:
        Array.isArray(existing?.bonuses) && existing.bonuses.length > 0
          ? existing.bonuses
          : defaults.bonuses,
      kycHistory: Array.isArray(existing?.kycHistory)
        ? existing.kycHistory
        : defaults.kycHistory,
      notifications:
        Array.isArray(existing?.notifications) &&
        existing.notifications.length > 0
          ? existing.notifications
          : defaults.notifications,
      sessions: Array.isArray(existing?.sessions) ? existing.sessions : [],
    }

    if (!existing) {
      await this.saveStore(userId, rawMetadata, store)
    }

    return {
      email,
      balance,
      createdAt,
      rawMetadata,
      store,
    }
  }

  private async saveStore(
    userId: string,
    rawMetadata: Record<string, unknown>,
    store: MetadataAccountStore
  ): Promise<void> {
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      user_metadata: {
        ...rawMetadata,
        kickline_account: store,
      },
    })

    // Sync to dedicated relational tables in Supabase (migration_personal_account.sql)
    try {
      await Promise.all([
        supabaseAdmin
          .from('profiles')
          .update({
            account_number: store.accountNumber,
            free_spins: store.freeSpins,
            first_name: store.firstName || null,
            last_name: store.lastName || null,
            date_of_birth: store.dateOfBirth || null,
            phone: store.phone || null,
            address_line: store.addressLine || null,
            city: store.city || null,
            state: store.state || null,
            country: store.country || 'Nigeria',
            kyc_status: store.kycStatus,
            email_verified: store.emailVerified,
            phone_verified: store.phoneVerified,
            two_factor_enabled: store.twoFactorEnabled,
            notification_prefs: store.notificationPrefs,
            daily_deposit_limit: store.responsibleGaming.dailyDepositLimit,
            weekly_deposit_limit: store.responsibleGaming.weeklyDepositLimit,
            daily_stake_limit: store.responsibleGaming.dailyStakeLimit,
            self_excluded_until: store.responsibleGaming.selfExcludedUntil,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId),
        store.transactions.length > 0
          ? supabaseAdmin.from('wallet_transactions').upsert(
              store.transactions.map((t) => ({
                id: ensureUuid(t.id),
                reference: t.reference,
                user_id: userId,
                type: t.type,
                direction: t.direction,
                amount: t.amount,
                balance_after: t.balanceAfter,
                status: t.status,
                provider: t.provider,
                description: t.description,
                metadata: t.ticketId ? { ticketId: t.ticketId } : {},
                created_at: t.createdAt,
              })),
              { onConflict: 'reference' }
            )
          : Promise.resolve(),
        (async () => {
          await supabaseAdmin
            .from('payment_methods')
            .delete()
            .eq('user_id', userId)
          if (store.paymentMethods.length > 0) {
            await supabaseAdmin.from('payment_methods').insert(
              store.paymentMethods.map((m) => ({
                id: ensureUuid(m.id),
                user_id: userId,
                method_type: m.methodType,
                provider_name: m.providerName,
                account_holder_name: m.accountHolderName,
                account_number_masked: m.accountNumberMasked,
                account_number_last4: m.accountNumberLast4,
                is_primary: m.isPrimary,
                is_verified: m.isVerified,
                created_at: m.createdAt,
              }))
            )
          }
        })(),
        store.bonuses.length > 0
          ? supabaseAdmin.from('user_bonuses').upsert(
              store.bonuses.map((b) => ({
                id: ensureUuid(b.id),
                user_id: userId,
                template_id: b.templateId,
                title: b.title,
                badge: b.badge,
                category: b.category,
                amount_label: b.amountLabel,
                bonus_amount: b.bonusAmount,
                wagering_target: b.wageringTarget,
                wagering_progress: b.wageringProgress,
                status: b.status,
                terms: b.terms,
                activated_at: b.activatedAt,
                expires_at: b.expiresAt,
              })),
              { onConflict: 'id' }
            )
          : Promise.resolve(),
        store.notifications.length > 0
          ? supabaseAdmin.from('user_notifications').upsert(
              store.notifications.map((n) => ({
                id: ensureUuid(n.id),
                user_id: userId,
                category: n.category,
                title: n.title,
                body: n.body,
                action_path: n.actionPath,
                action_label: n.actionLabel,
                is_read: n.isRead,
                created_at: n.createdAt,
              })),
              { onConflict: 'id' }
            )
          : Promise.resolve(),
        store.sessions.length > 0
          ? supabaseAdmin.from('account_sessions').upsert(
              store.sessions.map((s) => ({
                id: ensureUuid(s.id),
                user_id: userId,
                fingerprint: s.fingerprint,
                device_label: s.deviceLabel,
                ip_address: s.ipAddress,
                location_label: s.locationLabel,
                last_active_at: s.lastActiveAt,
                revoked_at: s.revokedAt ?? null,
                created_at: s.createdAt,
              })),
              { onConflict: 'id' }
            )
          : Promise.resolve(),
      ])
    } catch {
      // Non-fatal relational sync fallback
    }
  }

  private toProfileDto(
    userId: string,
    email: string,
    balance: number,
    createdAt: string,
    store: MetadataAccountStore
  ): AccountProfileDto {
    return {
      id: userId,
      accountNumber: store.accountNumber,
      email,
      balance,
      freeSpins: store.freeSpins,
      firstName: store.firstName,
      lastName: store.lastName,
      dateOfBirth: store.dateOfBirth,
      phone: store.phone,
      addressLine: store.addressLine,
      city: store.city,
      state: store.state,
      country: store.country || 'Nigeria',
      kycStatus: store.kycStatus,
      emailVerified: store.emailVerified,
      phoneVerified: store.phoneVerified,
      twoFactorEnabled: store.twoFactorEnabled,
      createdAt,
      notificationPrefs: store.notificationPrefs,
      responsibleGaming: store.responsibleGaming,
    }
  }

  /**
   * Synchronizes real rows from `public.bets` into Wallet transactions so any historical
   * bets placed via BetSlip always appear in Wallet Transaction History.
   */
  private async getMergedTransactions(
    userId: string,
    store: MetadataAccountStore
  ): Promise<WalletTransactionDto[]> {
    const txs = [...store.transactions]
    const seenStakeTickets = new Set(
      txs
        .filter((t) => t.type === 'bet_stake' && t.ticketId)
        .map((t) => t.ticketId!)
    )
    const seenPayoutTickets = new Set(
      txs
        .filter((t) => t.type === 'bet_payout' && t.ticketId)
        .map((t) => t.ticketId!)
    )

    const { data: bets } = await supabaseAdmin
      .from('bets')
      .select('id, ticket_id, stake, possible_win, status, settled_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })

    let runningBalance = 50000
    for (const b of bets ?? []) {
      const stake = Number(b.stake)
      const win = Number(b.possible_win)
      runningBalance = Math.max(0, Number((runningBalance - stake).toFixed(2)))

      if (!seenStakeTickets.has(b.ticket_id)) {
        txs.push({
          id: `tx-stake-${b.id}`,
          reference: `TXN-BET-${b.ticket_id.replace('KL-', '')}`,
          type: 'bet_stake',
          direction: 'debit',
          amount: stake,
          balanceAfter: runningBalance,
          status: 'completed',
          provider: 'Kickline Sportsbook',
          description: `Sportsbook Bet Stake (${b.ticket_id})`,
          ticketId: b.ticket_id,
          createdAt: b.created_at,
        })
      }

      if (b.status === 'won' && !seenPayoutTickets.has(b.ticket_id)) {
        runningBalance = Number((runningBalance + win).toFixed(2))
        txs.push({
          id: `tx-win-${b.id}`,
          reference: `TXN-WIN-${b.ticket_id.replace('KL-', '')}`,
          type: 'bet_payout',
          direction: 'credit',
          amount: win,
          balanceAfter: runningBalance,
          status: 'completed',
          provider: 'Kickline Sportsbook',
          description: `Winning Bet Payout (${b.ticket_id})`,
          ticketId: b.ticket_id,
          createdAt: b.settled_at ?? b.created_at,
        })
      }
    }

    return txs.sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    )
  }

  async touchSession(userId: string, req: Request): Promise<void> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const { fingerprint, deviceLabel, ipAddress } =
      computeRequestFingerprint(req)
    const nowIso = new Date().toISOString()

    const idx = store.sessions.findIndex(
      (s) => s.fingerprint === fingerprint && !s.revokedAt
    )
    if (idx >= 0) {
      const lastMs = Date.parse(store.sessions[idx].lastActiveAt)
      if (Date.now() - lastMs < 60_000) return
      store.sessions[idx].lastActiveAt = nowIso
      store.sessions[idx].deviceLabel = deviceLabel
      store.sessions[idx].ipAddress = ipAddress
    } else {
      store.sessions.unshift({
        id: crypto.randomUUID(),
        fingerprint,
        deviceLabel,
        ipAddress,
        locationLabel: 'Nigeria (WAT)',
        lastActiveAt: nowIso,
        createdAt: nowIso,
      })
      store.sessions = store.sessions.slice(0, 12)
    }

    await this.saveStore(userId, rawMetadata, store)
  }

  async getAuthMePayload(userId: string, req?: Request) {
    if (req) {
      try {
        await this.touchSession(userId, req)
      } catch {
        // Non-blocking session touch
      }
    }
    const { email, balance, createdAt, store } =
      await this.loadUserContext(userId)
    const unreadNotifications = store.notifications.filter(
      (n) => !n.isRead
    ).length

    return {
      ...this.toProfileDto(userId, email, balance, createdAt, store),
      unreadNotifications,
    }
  }

  async getOverview(userId: string, req?: Request) {
    if (req) {
      try {
        await this.touchSession(userId, req)
      } catch {
        // ignore
      }
    }
    const { email, balance, createdAt, store } =
      await this.loadUserContext(userId)

    const { data: betsRows } = await supabaseAdmin
      .from('bets')
      .select('id, ticket_id, total_odds, stake, possible_win, status, settled_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    const bets = betsRows ?? []
    const totalBets = bets.length
    const activeBets = bets.filter(
      (b) => !b.status || b.status === 'pending'
    ).length
    const wonBets = bets.filter((b) => b.status === 'won').length
    const lostBets = bets.filter((b) => b.status === 'lost').length
    const settledCount = wonBets + lostBets
    const totalStaked = bets.reduce((sum, b) => sum + Number(b.stake ?? 0), 0)
    const totalWinnings = bets
      .filter((b) => b.status === 'won')
      .reduce((sum, b) => sum + Number(b.possible_win ?? 0), 0)
    const winRate =
      settledCount > 0 ? Math.round((wonBets / settledCount) * 100) : 0

    const transactions = await this.getMergedTransactions(userId, store)
    const unreadNotifications = store.notifications.filter(
      (n) => !n.isRead
    ).length
    const activeBonusesCount = store.bonuses.filter(
      (b) => b.status === 'active'
    ).length

    return {
      profile: this.toProfileDto(userId, email, balance, createdAt, store),
      stats: {
        totalBets,
        activeBets,
        wonBets,
        lostBets,
        winRate,
        totalStaked,
        totalWinnings,
      },
      unreadNotifications,
      activeBonusesCount,
      savedAccountsCount: store.paymentMethods.length,
      recentTransactions: transactions.slice(0, 5),
      recentBets: bets.slice(0, 4).map((b) => ({
        id: b.id,
        ticketId: b.ticket_id,
        totalOdds: Number(b.total_odds),
        stake: Number(b.stake),
        possibleWin: Number(b.possible_win),
        status: (b.status ?? 'pending') as 'pending' | 'won' | 'lost' | 'void',
        settledAt: b.settled_at ?? null,
        createdAt: b.created_at,
      })),
    }
  }

  async updatePersonalInfo(
    userId: string,
    patch: {
      firstName: string
      lastName: string
      dateOfBirth: string | null
      phone: string
      addressLine: string
      city: string
      state: string
    }
  ): Promise<AccountProfileDto> {
    const { email, balance, createdAt, rawMetadata, store } =
      await this.loadUserContext(userId)

    if (patch.dateOfBirth) {
      const dob = new Date(patch.dateOfBirth)
      if (Number.isNaN(dob.getTime())) {
        throw new Error('Invalid date of birth')
      }
      const ageMs = Date.now() - dob.getTime()
      const ageYears = ageMs / (365.25 * 24 * 60 * 60 * 1000)
      if (ageYears < 18) {
        throw new Error('Players must be at least 18 years old')
      }
    }

    // Protect verified identity fields if KYC is already verified
    if (store.kycStatus !== 'verified') {
      store.firstName = patch.firstName.trim()
      store.lastName = patch.lastName.trim()
      store.dateOfBirth = patch.dateOfBirth || null
    }

    store.phone = patch.phone.trim()
    store.addressLine = patch.addressLine.trim()
    store.city = patch.city.trim()
    store.state = patch.state.trim()

    await this.saveStore(userId, rawMetadata, store)
    return this.toProfileDto(userId, email, balance, createdAt, store)
  }

  async getWalletData(userId: string) {
    const { email, balance, createdAt, store } =
      await this.loadUserContext(userId)
    const transactions = await this.getMergedTransactions(userId, store)
    const totalWagered = transactions
      .filter((t) => t.type === 'bet_stake' && t.status === 'completed')
      .reduce((acc, t) => acc + t.amount, 0)
    const totalPayouts = transactions
      .filter((t) => t.type === 'bet_payout' && t.status === 'completed')
      .reduce((acc, t) => acc + t.amount, 0)

    return {
      balance,
      currency: 'NGN',
      accountNumber: store.accountNumber,
      totalWagered,
      totalPayouts,
      paymentMethods: store.paymentMethods,
      transactions,
      profile: this.toProfileDto(userId, email, balance, createdAt, store),
    }
  }

  async getPaymentMethods(userId: string): Promise<SavedPaymentMethodDto[]> {
    const { store } = await this.loadUserContext(userId)
    return store.paymentMethods
  }

  private async verifyUserPassword(
    email: string,
    password: string
  ): Promise<void> {
    const { error } = await supabaseAuth.auth.signInWithPassword({
      email,
      password,
    })
    if (error) {
      throw new Error('Current password confirmation failed')
    }
  }

  async addPaymentMethod(
    userId: string,
    input: {
      methodType: PaymentMethodType
      providerName: string
      accountHolderName: string
      accountNumber: string
      setAsPrimary?: boolean
      currentPassword: string
    }
  ): Promise<SavedPaymentMethodDto[]> {
    const { email, rawMetadata, store } = await this.loadUserContext(userId)
    await this.verifyUserPassword(email, input.currentPassword)

    const cleanDigits = input.accountNumber.replace(/\D/g, '')
    if (cleanDigits.length !== 10) {
      throw new Error(
        'Nigerian NUBAN bank/wallet account numbers must be exactly 10 digits'
      )
    }

    const { masked, last4 } = maskAccountNumber(cleanDigits)
    const duplicate = store.paymentMethods.some(
      (m) =>
        m.providerName.toLowerCase() === input.providerName.toLowerCase() &&
        m.accountNumberLast4 === last4
    )
    if (duplicate) {
      throw new Error('This bank or wallet account is already saved')
    }

    const shouldBePrimary =
      Boolean(input.setAsPrimary) || store.paymentMethods.length === 0

    if (shouldBePrimary) {
      store.paymentMethods = store.paymentMethods.map((m) => ({
        ...m,
        isPrimary: false,
      }))
    }

    const nowIso = new Date().toISOString()
    const created: SavedPaymentMethodDto = {
      id: crypto.randomUUID(),
      methodType: input.methodType,
      providerName: input.providerName.trim(),
      accountHolderName: input.accountHolderName.trim().toUpperCase(),
      accountNumberMasked: masked,
      accountNumberLast4: last4,
      isPrimary: shouldBePrimary,
      isVerified: true,
      createdAt: nowIso,
    }

    store.paymentMethods.unshift(created)

    if (store.notificationPrefs.system) {
      store.notifications.unshift({
        id: crypto.randomUUID(),
        category: 'system',
        title: 'New Payment Account Saved',
        body: `${created.providerName} (${created.accountNumberMasked}) was added to your saved bank accounts.`,
        actionPath: '/account/bank-accounts',
        actionLabel: 'Manage Accounts',
        isRead: false,
        createdAt: nowIso,
      })
    }

    await this.saveStore(userId, rawMetadata, store)
    return store.paymentMethods
  }

  async setPrimaryPaymentMethod(
    userId: string,
    methodId: string
  ): Promise<SavedPaymentMethodDto[]> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const exists = store.paymentMethods.some((m) => m.id === methodId)
    if (!exists) {
      throw new Error('Saved bank account not found')
    }
    store.paymentMethods = store.paymentMethods.map((m) => ({
      ...m,
      isPrimary: m.id === methodId,
    }))
    await this.saveStore(userId, rawMetadata, store)
    return store.paymentMethods
  }

  async removePaymentMethod(
    userId: string,
    methodId: string,
    currentPassword: string
  ): Promise<SavedPaymentMethodDto[]> {
    const { email, rawMetadata, store } = await this.loadUserContext(userId)
    await this.verifyUserPassword(email, currentPassword)

    const target = store.paymentMethods.find((m) => m.id === methodId)
    if (!target) {
      throw new Error('Saved bank account not found')
    }

    store.paymentMethods = store.paymentMethods.filter((m) => m.id !== methodId)
    if (target.isPrimary && store.paymentMethods.length > 0) {
      store.paymentMethods[0].isPrimary = true
    }

    await this.saveStore(userId, rawMetadata, store)
    return store.paymentMethods
  }

  async getBonuses(userId: string): Promise<UserBonusDto[]> {
    const { store, rawMetadata } = await this.loadUserContext(userId)

    // Compute live wagering progress for active bonuses from actual placed bets
    const { data: bets } = await supabaseAdmin
      .from('bets')
      .select('stake, created_at')
      .eq('user_id', userId)

    let changed = false
    const updatedBonuses = store.bonuses.map((bonus) => {
      if (bonus.status !== 'active' || bonus.wageringTarget <= 0) {
        return bonus
      }
      const sinceMs = bonus.activatedAt ? Date.parse(bonus.activatedAt) : 0
      const wagered = (bets ?? [])
        .filter((b) => Date.parse(b.created_at) >= sinceMs)
        .reduce((sum, b) => sum + Number(b.stake ?? 0), 0)

      const clamped = Math.min(bonus.wageringTarget, wagered)
      if (clamped !== bonus.wageringProgress) {
        changed = true
        const completed = clamped >= bonus.wageringTarget
        return {
          ...bonus,
          wageringProgress: clamped,
          status: completed ? ('completed' as const) : ('active' as const),
        }
      }
      return bonus
    })

    if (changed) {
      store.bonuses = updatedBonuses
      await this.saveStore(userId, rawMetadata, store)
    }

    return store.bonuses
  }

  async activateBonus(
    userId: string,
    bonusId: string
  ): Promise<UserBonusDto[]> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const target = store.bonuses.find((b) => b.id === bonusId)
    if (!target) {
      throw new Error('Bonus offer not found')
    }
    if (target.status !== 'available') {
      throw new Error('This bonus cannot be activated in its current state')
    }

    const nowIso = new Date().toISOString()
    target.status = 'active'
    target.activatedAt = nowIso

    if (store.notificationPrefs.bonuses) {
      store.notifications.unshift({
        id: crypto.randomUUID(),
        category: 'bonus',
        title: `Bonus Activated: ${target.title}`,
        body: `${target.title} (${target.amountLabel}) is now active on your account. Place qualifying bets to track wagering progress.`,
        actionPath: '/account/bonuses',
        actionLabel: 'Track Progress',
        isRead: false,
        createdAt: nowIso,
      })
    }

    await this.saveStore(userId, rawMetadata, store)
    return store.bonuses
  }

  async cancelBonus(userId: string, bonusId: string): Promise<UserBonusDto[]> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const target = store.bonuses.find((b) => b.id === bonusId)
    if (!target || target.status !== 'active') {
      throw new Error('Active bonus not found')
    }
    target.status = 'cancelled'
    await this.saveStore(userId, rawMetadata, store)
    return store.bonuses
  }

  async getKycOverview(userId: string) {
    const { email, balance, createdAt, store } =
      await this.loadUserContext(userId)
    return {
      profile: this.toProfileDto(userId, email, balance, createdAt, store),
      kycStatus: store.kycStatus,
      emailVerified: store.emailVerified,
      phoneVerified: store.phoneVerified,
      history: store.kycHistory,
    }
  }

  async getNotifications(userId: string): Promise<{
    notifications: AccountNotificationDto[]
    unreadCount: number
  }> {
    const { store } = await this.loadUserContext(userId)
    const sorted = [...store.notifications].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    )
    return {
      notifications: sorted,
      unreadCount: sorted.filter((n) => !n.isRead).length,
    }
  }

  async setNotificationRead(
    userId: string,
    notificationId: string,
    isRead: boolean
  ) {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const target = store.notifications.find((n) => n.id === notificationId)
    if (!target) {
      throw new Error('Notification not found')
    }
    target.isRead = isRead
    await this.saveStore(userId, rawMetadata, store)
    return this.getNotifications(userId)
  }

  async markAllNotificationsRead(userId: string) {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    store.notifications = store.notifications.map((n) => ({
      ...n,
      isRead: true,
    }))
    await this.saveStore(userId, rawMetadata, store)
    return this.getNotifications(userId)
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const { email, rawMetadata, store } = await this.loadUserContext(userId)
    await this.verifyUserPassword(email, currentPassword)

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword,
    })
    if (error) {
      throw new Error(error.message)
    }

    const nowIso = new Date().toISOString()
    store.notifications.unshift({
      id: crypto.randomUUID(),
      category: 'system',
      title: 'Account Password Updated',
      body: 'Your Kickline account password was changed successfully. If you did not perform this action, contact support immediately.',
      actionPath: '/account/security',
      actionLabel: 'Security Settings',
      isRead: false,
      createdAt: nowIso,
    })
    await this.saveStore(userId, rawMetadata, store)
  }

  async getSessions(
    userId: string,
    req: Request
  ): Promise<AccountSessionDto[]> {
    await this.touchSession(userId, req)
    const { store } = await this.loadUserContext(userId)
    const { fingerprint } = computeRequestFingerprint(req)

    return store.sessions
      .filter((s) => !s.revokedAt)
      .map((s) => ({
        id: s.id,
        fingerprint: s.fingerprint,
        deviceLabel: s.deviceLabel,
        ipAddress: s.ipAddress,
        locationLabel: s.locationLabel,
        lastActiveAt: s.lastActiveAt,
        isCurrent: s.fingerprint === fingerprint,
        createdAt: s.createdAt,
      }))
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    req: Request
  ): Promise<AccountSessionDto[]> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const nowIso = new Date().toISOString()
    store.sessions = store.sessions.map((s) =>
      s.id === sessionId ? { ...s, revokedAt: nowIso } : s
    )
    await this.saveStore(userId, rawMetadata, store)
    return this.getSessions(userId, req)
  }

  async revokeOtherSessions(
    userId: string,
    req: Request
  ): Promise<AccountSessionDto[]> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const { fingerprint } = computeRequestFingerprint(req)
    const nowIso = new Date().toISOString()
    store.sessions = store.sessions.map((s) =>
      s.fingerprint === fingerprint ? s : { ...s, revokedAt: nowIso }
    )
    await this.saveStore(userId, rawMetadata, store)
    return this.getSessions(userId, req)
  }

  async updateNotificationPrefs(
    userId: string,
    prefs: NotificationPreferences
  ): Promise<NotificationPreferences> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    store.notificationPrefs = prefs
    await this.saveStore(userId, rawMetadata, store)
    return store.notificationPrefs
  }

  async updateResponsibleGaming(
    userId: string,
    patch: {
      dailyDepositLimit: number | null
      weeklyDepositLimit: number | null
      dailyStakeLimit: number | null
      selfExclusionDays?: number | null
      clearSelfExclusion?: boolean
    }
  ): Promise<ResponsibleGamingSettings> {
    const { rawMetadata, store } = await this.loadUserContext(userId)

    let selfExcludedUntil = store.responsibleGaming.selfExcludedUntil
    if (patch.clearSelfExclusion) {
      selfExcludedUntil = null
    } else if (patch.selfExclusionDays && patch.selfExclusionDays > 0) {
      selfExcludedUntil = new Date(
        Date.now() + patch.selfExclusionDays * 24 * 60 * 60 * 1000
      ).toISOString()
    }

    store.responsibleGaming = {
      dailyDepositLimit: patch.dailyDepositLimit,
      weeklyDepositLimit: patch.weeklyDepositLimit,
      dailyStakeLimit: patch.dailyStakeLimit,
      selfExcludedUntil,
    }

    await this.saveStore(userId, rawMetadata, store)
    return store.responsibleGaming
  }

  /**
   * Enforces Responsible Gaming Self-Exclusion & Daily Stake Limit when placing a bet.
   */
  async assertBetAllowed(userId: string, stake: number): Promise<void> {
    const { store } = await this.loadUserContext(userId)
    const rg = store.responsibleGaming

    if (
      rg.selfExcludedUntil &&
      Date.parse(rg.selfExcludedUntil) > Date.now()
    ) {
      const untilDate = new Date(rg.selfExcludedUntil).toLocaleDateString(
        'en-NG',
        { day: 'numeric', month: 'short', year: 'numeric' }
      )
      throw new Error(
        `Self-exclusion is active until ${untilDate}. Betting is temporarily disabled on your account.`
      )
    }

    if (rg.dailyStakeLimit !== null && rg.dailyStakeLimit > 0) {
      const startOfDay = new Date()
      startOfDay.setHours(0, 0, 0, 0)

      const { data: todayBets } = await supabaseAdmin
        .from('bets')
        .select('stake')
        .eq('user_id', userId)
        .gte('created_at', startOfDay.toISOString())

      const stakedToday = (todayBets ?? []).reduce(
        (sum, b) => sum + Number(b.stake ?? 0),
        0
      )

      if (stakedToday + stake > rg.dailyStakeLimit) {
        const remaining = Math.max(0, rg.dailyStakeLimit - stakedToday)
        throw new Error(
          `Daily stake limit (₦${rg.dailyStakeLimit.toLocaleString('en-US')}) reached. Remaining today: ₦${remaining.toLocaleString('en-US')}.`
        )
      }
    }
  }

  async recordBetPlaced(
    userId: string,
    info: {
      ticketId: string
      stake: number
      possibleWin: number
      balanceAfter: number
      placedAt: string
    }
  ): Promise<void> {
    try {
      const { rawMetadata, store } = await this.loadUserContext(userId)
      const tx: WalletTransactionDto = {
        id: crypto.randomUUID(),
        reference: `TXN-BET-${info.ticketId.replace('KL-', '')}`,
        type: 'bet_stake',
        direction: 'debit',
        amount: info.stake,
        balanceAfter: info.balanceAfter,
        status: 'completed',
        provider: 'Kickline Sportsbook',
        description: `Sportsbook Bet Stake (${info.ticketId})`,
        ticketId: info.ticketId,
        createdAt: info.placedAt,
      }
      store.transactions.unshift(tx)

      if (store.notificationPrefs.transactions) {
        store.notifications.unshift({
          id: crypto.randomUUID(),
          category: 'transaction',
          title: `Bet Placed — ${info.ticketId}`,
          body: `Stake ₦${info.stake.toLocaleString('en-US')} deducted. Potential win: ₦${info.possibleWin.toLocaleString('en-US')}.`,
          actionPath: '/account/bets',
          actionLabel: 'View Ticket',
          isRead: false,
          createdAt: info.placedAt,
        })
      }

      await this.saveStore(userId, rawMetadata, store)
    } catch {
      // Non-fatal ledger enrichment
    }
  }

  async recordBetSettled(
    userId: string,
    info: {
      ticketId: string
      status: 'won' | 'lost'
      payout: number
      balanceAfter?: number
      settledAt: string
    }
  ): Promise<void> {
    try {
      const { balance, rawMetadata, store } = await this.loadUserContext(userId)
      const finalBalance = info.balanceAfter ?? balance

      if (info.status === 'won') {
        store.transactions.unshift({
          id: crypto.randomUUID(),
          reference: `TXN-WIN-${info.ticketId.replace('KL-', '')}`,
          type: 'bet_payout',
          direction: 'credit',
          amount: info.payout,
          balanceAfter: finalBalance,
          status: 'completed',
          provider: 'Kickline Sportsbook',
          description: `Winning Bet Payout (${info.ticketId})`,
          ticketId: info.ticketId,
          createdAt: info.settledAt,
        })
      }

      if (store.notificationPrefs.transactions) {
        store.notifications.unshift({
          id: crypto.randomUUID(),
          category: 'transaction',
          title:
            info.status === 'won'
              ? `Ticket Won! +₦${info.payout.toLocaleString('en-US')}`
              : `Ticket Settled — ${info.ticketId}`,
          body:
            info.status === 'won'
              ? `Congratulations! Ticket ${info.ticketId} won ₦${info.payout.toLocaleString('en-US')} and has been credited to your wallet.`
              : `Ticket ${info.ticketId} has settled as lost. Review match scores in My Bets.`,
          actionPath: '/account/bets',
          actionLabel: 'View Details',
          isRead: false,
          createdAt: info.settledAt,
        })
      }

      await this.saveStore(userId, rawMetadata, store)
    } catch {
      // Non-fatal
    }
  }

  /**
   * Credits won Free Spins from the Lucky Wheel to the user's account,
   * records a "Pending First Deposit" bonus item, and pushes an inbox notification.
   */
  async creditFreeSpins(
    userId: string,
    spinsWon: number,
    codeMasked: string
  ): Promise<{ totalFreeSpins: number }> {
    const { rawMetadata, store } = await this.loadUserContext(userId)
    const nextSpins = Math.max(0, Number(store.freeSpins ?? 0) + spinsWon)
    store.freeSpins = nextSpins

    const nowIso = new Date().toISOString()
    const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString()

    store.bonuses.unshift({
      id: crypto.randomUUID(),
      templateId: 'lucky-wheel-spins',
      title: `Lucky Wheel Reward: ${spinsWon} Free Spins`,
      badge: 'Wheel Prize',
      category: 'casino',
      amountLabel: `${spinsWon} Free Spins`,
      bonusAmount: 0,
      wageringTarget: 0,
      wageringProgress: 0,
      status: 'active',
      terms: `Won via Lucky Wheel code (${codeMasked}). These ${spinsWon} Free Spins are reserved on your account and become available to play immediately after your first qualifying deposit.`,
      activatedAt: nowIso,
      expiresAt,
    })

    store.notifications.unshift({
      id: crypto.randomUUID(),
      category: 'bonus',
      title: `You Received ${spinsWon} Free Spins!`,
      body: `${spinsWon} Free Spins from the Lucky Wheel have been credited to your account. Make your first deposit to unlock and use your spins in eligible casino games.`,
      actionPath: '/account/wallet?tab=deposit',
      actionLabel: 'Make First Deposit',
      isRead: false,
      createdAt: nowIso,
    })

    await this.saveStore(userId, rawMetadata, store)

    // Best-effort direct update if `profiles.free_spins` column is migrated
    try {
      await supabaseAdmin
        .from('profiles')
        .update({ free_spins: nextSpins })
        .eq('id', userId)
    } catch {
      // Handled by hybrid store
    }

    return { totalFreeSpins: nextSpins }
  }
}

export const accountService = new AccountService()
