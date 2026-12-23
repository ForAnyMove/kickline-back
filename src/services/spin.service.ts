import crypto from 'node:crypto'
import { supabaseAdmin } from '../config/supabase.js'
import { accountService } from './account.service.js'

export interface ServerWheelSector {
  index: number
  spins: number
  label: string
}

/**
 * Authoritative 10 wheel sectors (5 to 100 Free Spins) clockwise from 12 o'clock.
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

// Reusable demo QA codes for testing deterministic sectors; KL-XXXX codes are strictly single-use!
const REUSABLE_DEMO_CODES: Record<string, number> = {
  KICKLINE: 2, // 50 SPINS
  SPIN2026: 8, // 100 SPINS
  WIN500: 9, // 100 SPINS
  WIN100: 8, // 100 SPINS
  JACKPOT: 4, // 75 SPINS
  VIP777: 3, // 30 SPINS
  BONUS: 1, // 25 SPINS
  LUCKY: 0, // 15 SPINS
  MINI5: 6, // 5 SPINS
}

const CLAIM_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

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

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex')
}

function maskPromoCode(code: string): string {
  if (code.length <= 4) return '****'
  return `${code.slice(0, 2)}***${code.slice(-2)}`
}

/**
 * Adapter stub for external partner server code verification.
 * Replace the body of this function with a `fetch(...)` call to the partner API once provided.
 */
async function verifyCodeWithPartnerServer(normalizedCode: string): Promise<{
  valid: boolean
  isReusableDemo?: boolean
  forcedSectorIndex?: number
  errorMessage?: string
}> {
  if (normalizedCode in REUSABLE_DEMO_CODES) {
    return {
      valid: true,
      isReusableDemo: true,
      forcedSectorIndex: REUSABLE_DEMO_CODES[normalizedCode],
    }
  }

  // One-time partner code pattern (e.g. KL-XXXX...) until external partner endpoint is plugged in
  if (/^KL-[A-Z0-9]{4,}$/.test(normalizedCode)) {
    return {
      valid: true,
      isReusableDemo: false,
    }
  }

  return {
    valid: false,
    errorMessage: 'Invalid or expired code. Check your code and try again.',
  }
}

class SpinService {
  // In-process atomic lock & fallback store (works even if migration_free_spins.sql hasn't been run yet)
  private memoryClaimsByHash = new Map<string, PendingClaimRecord>()
  private usedOneTimeCodeHashes = new Set<string>()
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

    const partnerCheck = await verifyCodeWithPartnerServer(normalized)
    if (!partnerCheck.valid) {
      throw new Error(
        partnerCheck.errorMessage ??
          'Invalid or expired code. Check your code and try again.'
      )
    }

    const codeHash = sha256Hex(`code:${normalized}`)
    const codeMasked = maskPromoCode(normalized)

    // Prevent reusing one-time partner codes
    if (!partnerCheck.isReusableDemo) {
      if (this.usedOneTimeCodeHashes.has(codeHash)) {
        throw new Error('This spin code has already been used.')
      }

      try {
        const { data: existingRow } = await supabaseAdmin
          .from('spin_redemptions')
          .select('id')
          .eq('code_hash', codeHash)
          .limit(1)
          .maybeSingle()

        if (existingRow) {
          this.usedOneTimeCodeHashes.add(codeHash)
          throw new Error('This spin code has already been used.')
        }
      } catch (err) {
        if ((err as Error).message.includes('already been used')) {
          throw err
        }
        // Table not migrated yet -> memory set guards single-use
      }

      this.usedOneTimeCodeHashes.add(codeHash)
    }

    // Server-authoritative sector selection via CSPRNG
    const chosenIndex =
      partnerCheck.forcedSectorIndex !== undefined
        ? partnerCheck.forcedSectorIndex
        : crypto.randomInt(0, SERVER_WHEEL_SECTORS.length)
    const sector = SERVER_WHEEL_SECTORS[chosenIndex]

    // Case A: User is ALREADY logged in -> credit spins immediately on the server!
    if (authenticatedUserId) {
      const { totalFreeSpins } = await accountService.creditFreeSpins(
        authenticatedUserId,
        sector.spins,
        codeMasked
      )

      try {
        const nowIso = new Date().toISOString()
        await supabaseAdmin.from('spin_redemptions').insert({
          code_hash: codeHash,
          code_masked: codeMasked,
          sector_index: sector.index,
          spins_won: sector.spins,
          status: 'claimed',
          claim_token_hash: null,
          claimed_by_user_id: authenticatedUserId,
          expires_at: nowIso,
          claimed_at: nowIso,
        })
      } catch {
        // Table optional
      }

      return {
        status: 'claimed',
        sectorIndex: sector.index,
        spinsWon: sector.spins,
        prizeLabel: sector.label,
        totalFreeSpins,
      }
    }

    // Case B: Guest user -> issue high-entropy 256-bit one-time claimToken; store ONLY its SHA-256 hash
    const claimToken = crypto.randomBytes(32).toString('hex')
    const claimTokenHash = sha256Hex(`claim:${claimToken}`)
    const expiresAtMs = Date.now() + CLAIM_TTL_MS
    const expiresAtIso = new Date(expiresAtMs).toISOString()
    const recordId = crypto.randomUUID()

    this.memoryClaimsByHash.set(claimTokenHash, {
      id: recordId,
      codeHash,
      codeMasked,
      sectorIndex: sector.index,
      spinsWon: sector.spins,
      claimTokenHash,
      status: 'pending_claim',
      expiresAtMs,
    })

    try {
      await supabaseAdmin.from('spin_redemptions').insert({
        id: recordId,
        code_hash: codeHash,
        code_masked: codeMasked,
        sector_index: sector.index,
        spins_won: sector.spins,
        status: 'pending_claim',
        claim_token_hash: claimTokenHash,
        expires_at: expiresAtIso,
      })
    } catch {
      // If spin_redemptions table isn't migrated yet, memoryClaimsByHash holds the authoritative record
    }

    return {
      status: 'pending_claim',
      sectorIndex: sector.index,
      spinsWon: sector.spins,
      prizeLabel: sector.label,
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
