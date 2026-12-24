import crypto from 'node:crypto'
import http from 'node:http'
import https from 'node:https'
import { env } from '../config/env.js'
import { supabaseAdmin } from '../config/supabase.js'
import { accountService } from './account.service.js'

export interface ServerWheelSector {
  index: number
  spins: number
  label: string
}

/**
 * Authoritative 10 wheel sectors (5 to 100 Free Spins) clockwise from 12 o'clock.
 * Partner codes award 10, 30, or 75 spins (indices 7, 3, and 4 respectively).
 */
export const SERVER_WHEEL_SECTORS: ServerWheelSector[] = [
  { index: 0, spins: 15, label: '15 SPINS' },
  { index: 1, spins: 25, label: '25 SPINS' },
  { index: 2, spins: 50, label: '50 SPINS' },
  { index: 3, spins: 30, label: '30 SPINS' },
  { index: 4, spins: 75, label: '75 SPINS' },
  { index: 5, spins: 20, label: '20 SPINS' },
  { index: 6, spins: 5, label: '5 SPINS' },
  { index: 7, spins: 10, label: '10 SPINS' },
  { index: 8, spins: 100, label: '100 SPINS' },
  { index: 9, spins: 100, label: '100 SPINS' },
]

const CLAIM_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours
const PARTNER_REQUEST_TIMEOUT_MS = 10_000

// Dedicated HTTPS agent scoped strictly to Partner API test stand (self-signed TLS when PARTNER_API_INSECURE_TLS=true)
const partnerHttpsAgent = new https.Agent({
  keepAlive: true,
  rejectUnauthorized: !env.partnerApiInsecureTls,
})

interface PendingClaimRecord {
  id: string
  codeHash: string
  codeMasked: string
  sectorIndex: number
  spinsWon: number
  claimTokenHash: string
  status: 'pending_claim' | 'claimed'
  claimedByUserId?: string
  expiresAtMs: number
}

interface PartnerRedeemSuccessBody {
  code: string
  spins: number
  playerId?: string
  issuedMs?: number
  status: 'issued' | 'redeemed' | 'voided'
  redeemedMs?: number
  partnerUserId?: string
}

interface PartnerErrorBody {
  error?: {
    code?: string
    message?: string
  }
  redeemedMs?: number
}

type PartnerRedeemResult =
  | {
      ok: true
      code: string
      spins: number
    }
  | {
      ok: false
      errorMessage: string
    }

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex')
}

function maskPromoCode(code: string): string {
  if (code.length <= 4) return '****'
  return `${code.slice(0, 3)}***${code.slice(-2)}`
}

function mapPartnerErrorToUserMessage(
  statusCode: number,
  errorCode?: string
): string {
  switch (errorCode) {
    case 'not_found':
      return 'Code not found. Check your code and try again.'
    case 'already_redeemed':
      return 'This code has already been used.'
    case 'code_voided':
      return 'This code is no longer valid.'
    case 'rate_limited':
      return 'Too many attempts. Please try again later.'
    case 'unauthorized':
    case 'validation_failed':
      console.error(
        `[SpinService] Partner API integration error (${statusCode} ${errorCode})`
      )
      return 'Code service unavailable. Please try again later.'
    default:
      if (statusCode === 404) {
        return 'Code not found. Check your code and try again.'
      }
      if (statusCode === 429) {
        return 'Too many attempts. Please try again later.'
      }
      return 'Verification service temporarily busy. Please try again.'
  }
}

/**
 * Atomically redeems a Naija Table code (`NT-XXXXXX`) on the Partner API server:
 * `POST /api/partner/v1/codes/{code}/redeem`
 *
 * Per partner spec:
 * - Never expose `PARTNER_KEY` to the browser.
 * - If sending `partnerUserId`, set `Content-Type: application/json` and non-empty JSON body.
 * - If no body (guest spin), do NOT set `Content-Type: application/json`.
 */
async function redeemCodeWithPartnerServer(
  normalizedCode: string,
  authenticatedUserId?: string | null
): Promise<PartnerRedeemResult> {
  if (!env.partnerKey || !env.partnerApiBaseUrl) {
    console.error(
      '[SpinService] Missing PARTNER_KEY or PARTNER_API_BASE_URL in server .env'
    )
    return {
      ok: false,
      errorMessage: 'Code verification is not configured on the server.',
    }
  }

  const targetUrl = new URL(
    `/api/partner/v1/codes/${encodeURIComponent(normalizedCode)}/redeem`,
    `${env.partnerApiBaseUrl}/`
  )

  const jsonBody = authenticatedUserId
    ? JSON.stringify({ partnerUserId: authenticatedUserId.slice(0, 128) })
    : null

  const headers: Record<string, string> = {
    'X-Partner-Key': env.partnerKey,
    Accept: 'application/json',
  }

  if (jsonBody !== null) {
    headers['Content-Type'] = 'application/json'
    headers['Content-Length'] = String(Buffer.byteLength(jsonBody, 'utf8'))
  }

  const isHttps = targetUrl.protocol === 'https:'
  const transport = isHttps ? https : http

  return new Promise<PartnerRedeemResult>((resolve) => {
    const req = transport.request(
      targetUrl,
      {
        method: 'POST',
        headers,
        agent: isHttps ? partnerHttpsAgent : undefined,
        timeout: PARTNER_REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('end', () => {
          const rawText = Buffer.concat(chunks).toString('utf8')
          const statusCode = res.statusCode ?? 500
          let parsed: unknown = null
          try {
            parsed = rawText ? JSON.parse(rawText) : null
          } catch {
            parsed = null
          }

          if (statusCode >= 200 && statusCode < 300 && parsed) {
            const body = parsed as PartnerRedeemSuccessBody
            const spins = Number(body.spins)
            if (!Number.isFinite(spins) || spins <= 0) {
              console.error(
                '[SpinService] Partner API returned invalid spins value:',
                body
              )
              resolve({
                ok: false,
                errorMessage:
                  'Invalid reward received from code service. Please try again.',
              })
              return
            }
            resolve({
              ok: true,
              code: typeof body.code === 'string' ? body.code : normalizedCode,
              spins: Math.round(spins),
            })
            return
          }

          const errBody = (parsed ?? {}) as PartnerErrorBody
          const errorCode = errBody.error?.code
          resolve({
            ok: false,
            errorMessage: mapPartnerErrorToUserMessage(statusCode, errorCode),
          })
        })
      }
    )

    req.on('timeout', () => {
      req.destroy(new Error('Partner API request timed out'))
    })

    req.on('error', (err) => {
      console.error('[SpinService] Partner API network error:', err.message)
      resolve({
        ok: false,
        errorMessage:
          'Unable to reach verification service. Please try again later.',
      })
    })

    if (jsonBody !== null) {
      req.write(jsonBody)
    }
    req.end()
  })
}

function selectWheelSectorForSpins(spins: number): {
  sectorIndex: number
  spinsWon: number
  prizeLabel: string
} {
  const matching = SERVER_WHEEL_SECTORS.filter((s) => s.spins === spins)
  if (matching.length > 0) {
    const picked =
      matching.length === 1
        ? matching[0]
        : matching[crypto.randomInt(0, matching.length)]
    return {
      sectorIndex: picked.index,
      spinsWon: spins,
      prizeLabel: picked.label,
    }
  }

  // Defensive fallback if partner ever introduces a new spin denomination in the future
  const fallbackIndex = crypto.randomInt(0, SERVER_WHEEL_SECTORS.length)
  return {
    sectorIndex: fallbackIndex,
    spinsWon: spins,
    prizeLabel: `${spins} SPINS`,
  }
}

class SpinService {
  // In-process atomic lock & fallback store for guest claim tokens (also backed by `spin_redemptions` table)
  private memoryClaimsByHash = new Map<string, PendingClaimRecord>()
  private activeClaimLocks = new Set<string>()

  async executeSpin(
    rawCode: string,
    authenticatedUserId?: string | null
  ): Promise<{
    status: 'claimed' | 'pending_claim'
    sectorIndex: number
    spinsWon: number
    prizeLabel: string
    claimToken?: string
    totalFreeSpins?: number
  }> {
    const normalized = rawCode.trim().toUpperCase()
    if (!normalized) {
      throw new Error('Please enter your code to spin the wheel.')
    }

    const partnerResult = await redeemCodeWithPartnerServer(
      normalized,
      authenticatedUserId
    )
    if (!partnerResult.ok) {
      throw new Error(partnerResult.errorMessage)
    }

    const canonicalCode = partnerResult.code.trim().toUpperCase() || normalized
    const codeHash = sha256Hex(`code:${canonicalCode}`)
    const codeMasked = maskPromoCode(canonicalCode)
    const { sectorIndex, spinsWon, prizeLabel } = selectWheelSectorForSpins(
      partnerResult.spins
    )

    // Case A: User is ALREADY logged in -> credit spins immediately on the server
    if (authenticatedUserId) {
      const { totalFreeSpins } = await accountService.creditFreeSpins(
        authenticatedUserId,
        spinsWon,
        codeMasked
      )

      try {
        const nowIso = new Date().toISOString()
        await supabaseAdmin.from('spin_redemptions').insert({
          code_hash: codeHash,
          code_masked: codeMasked,
          sector_index: sectorIndex,
          spins_won: spinsWon,
          status: 'claimed',
          claim_token_hash: null,
          claimed_by_user_id: authenticatedUserId,
          expires_at: nowIso,
          claimed_at: nowIso,
        })
      } catch {
        // Table optional if migration_free_spins.sql hasn't been executed yet
      }

      return {
        status: 'claimed',
        sectorIndex,
        spinsWon,
        prizeLabel,
        totalFreeSpins,
      }
    }

    // Case B: Guest user -> partner code is already atomically redeemed (Variant A);
    // issue high-entropy 256-bit one-time claimToken and store ONLY its SHA-256 hash
    const claimToken = crypto.randomBytes(32).toString('hex')
    const claimTokenHash = sha256Hex(`claim:${claimToken}`)
    const expiresAtMs = Date.now() + CLAIM_TTL_MS
    const expiresAtIso = new Date(expiresAtMs).toISOString()
    const recordId = crypto.randomUUID()

    this.memoryClaimsByHash.set(claimTokenHash, {
      id: recordId,
      codeHash,
      codeMasked,
      sectorIndex,
      spinsWon,
      claimTokenHash,
      status: 'pending_claim',
      expiresAtMs,
    })

    try {
      await supabaseAdmin.from('spin_redemptions').insert({
        id: recordId,
        code_hash: codeHash,
        code_masked: codeMasked,
        sector_index: sectorIndex,
        spins_won: spinsWon,
        status: 'pending_claim',
        claim_token_hash: claimTokenHash,
        expires_at: expiresAtIso,
      })
    } catch {
      // If spin_redemptions table isn't migrated yet, memoryClaimsByHash holds the authoritative record
    }

    return {
      status: 'pending_claim',
      sectorIndex,
      spinsWon,
      prizeLabel,
      claimToken,
    }
  }

  /**
   * Atomically exchanges a one-time guest `claimToken` for the server-stored `spins_won` amount.
   * Client cannot pass or alter the reward amount, and replay attempts always fail.
   */
  async claimGuestSpin(
    rawClaimToken: string,
    userId: string
  ): Promise<{
    spinsClaimed: number
    totalFreeSpins: number
  }> {
    const cleanToken = rawClaimToken.trim()
    if (!/^[a-f0-9]{64}$/i.test(cleanToken)) {
      throw new Error('Invalid spin claim token.')
    }

    const claimTokenHash = sha256Hex(`claim:${cleanToken.toLowerCase()}`)

    // Concurrency mutex against simultaneous parallel replay requests
    if (this.activeClaimLocks.has(claimTokenHash)) {
      throw new Error('This spin reward is already being claimed.')
    }
    this.activeClaimLocks.add(claimTokenHash)

    try {
      let spinsWon: number | null = null
      let codeMasked = 'WHEEL'
      let handledViaDb = false

      // 1. Try atomic conditional UPDATE in PostgreSQL `spin_redemptions`
      try {
        const nowIso = new Date().toISOString()
        const { data: updatedRow, error: dbErr } = await supabaseAdmin
          .from('spin_redemptions')
          .update({
            status: 'claimed',
            claimed_by_user_id: userId,
            claimed_at: nowIso,
            claim_token_hash: null,
          })
          .eq('claim_token_hash', claimTokenHash)
          .eq('status', 'pending_claim')
          .gt('expires_at', nowIso)
          .select('id, spins_won, code_masked')
          .maybeSingle()

        if (!dbErr) {
          handledViaDb = true
          if (updatedRow) {
            spinsWon = Number(updatedRow.spins_won)
            codeMasked = String(updatedRow.code_masked ?? 'WHEEL')
            const mem = this.memoryClaimsByHash.get(claimTokenHash)
            if (mem) mem.status = 'claimed'
          }
        }
      } catch {
        handledViaDb = false
      }

      // 2. Fallback to memory store if `spin_redemptions` SQL table hasn't been created yet
      if (!handledViaDb && spinsWon === null) {
        const mem = this.memoryClaimsByHash.get(claimTokenHash)
        if (
          mem &&
          mem.status === 'pending_claim' &&
          mem.expiresAtMs > Date.now()
        ) {
          mem.status = 'claimed'
          mem.claimedByUserId = userId
          this.memoryClaimsByHash.delete(claimTokenHash)
          spinsWon = mem.spinsWon
          codeMasked = mem.codeMasked
        }
      }

      if (spinsWon === null || spinsWon <= 0) {
        throw new Error(
          'This spin reward has already been claimed or has expired.'
        )
      }

      const { totalFreeSpins } = await accountService.creditFreeSpins(
        userId,
        spinsWon,
        codeMasked
      )

      return {
        spinsClaimed: spinsWon,
        totalFreeSpins,
      }
    } finally {
      this.activeClaimLocks.delete(claimTokenHash)
    }
  }
}

export const spinService = new SpinService()
