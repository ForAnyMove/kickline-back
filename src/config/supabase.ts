import { createClient } from '@supabase/supabase-js'
import { env } from './env.js'

/**
 * Server-side admin client using Secret key (bypasses RLS for backend operations).
 * NEVER expose this client or key to the browser.
 */
export const supabaseAdmin = createClient(env.supabaseUrl, env.supabaseSecretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

/**
 * Public auth client for signUp / signInWithPassword flows.
 */
export const supabaseAuth = createClient(
  env.supabaseUrl,
  env.supabasePublishableKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)
