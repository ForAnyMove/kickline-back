import dotenv from 'dotenv'

dotenv.config()

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

export type OddsPlanTier = 'free' | '20k' | '100k' | '5m' | '15m'

function parsePlanTier(raw?: string): OddsPlanTier {
  const normalized = (raw ?? 'free').trim().toLowerCase()
  if (
    normalized === 'free' ||
    normalized === '20k' ||
    normalized === '100k' ||
    normalized === '5m' ||
    normalized === '15m'
  ) {
    return normalized
  }
  return 'free'
}

export const env = {
  port: Number(process.env.PORT ?? 3001),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  supabaseUrl: requireEnv('SUPABASE_URL'),
  supabasePublishableKey: requireEnv('SUPABASE_PUBLISHABLE_KEY'),
  supabaseSecretKey: requireEnv('SUPABASE_SECRET_KEY'),
  oddsApiKey: (process.env.ODDS_API_KEY ?? '').trim(),
  oddsPlanTier: parsePlanTier(process.env.ODDS_PLAN_TIER),
  partnerApiBaseUrl: (
    process.env.PARTNER_API_BASE_URL ?? 'https://185.117.90.16:8091'
  )
    .trim()
    .replace(/\/+$/, ''),
  partnerKey: (process.env.PARTNER_KEY ?? '').trim(),
  partnerApiInsecureTls:
    (process.env.PARTNER_API_INSECURE_TLS ?? 'false').trim().toLowerCase() ===
    'true',
}
