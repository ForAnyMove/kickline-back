import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { supabaseAdmin } from '../config/supabase.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CATALOG_PATH = path.resolve(__dirname, '../data/casinoGamesCatalog.json')

async function seedCasinoGames() {
  const raw = await fs.readFile(CATALOG_PATH, 'utf8')
  const catalog = JSON.parse(raw) as Record<string, unknown>[]

  console.log(`Loading ${catalog.length} multi-genre casino games into Supabase...`)

  // Remove old casino games (leave virtuals-* intact)
  const { error: delErr } = await supabaseAdmin
    .from('lobby_games')
    .delete()
    .like('category_id', 'casino-%')

  if (delErr) {
    throw new Error(`Failed clearing old casino games: ${delErr.message}`)
  }

  // Upsert in chunks of 100
  for (let i = 0; i < catalog.length; i += 100) {
    const chunk = catalog.slice(i, i + 100)
    const { error } = await supabaseAdmin
      .from('lobby_games')
      .upsert(chunk, { onConflict: 'id' })

    if (error) {
      if (error.message.includes('category_ids')) {
        throw new Error(
          'Column "category_ids" not found on lobby_games. Run supabase/migration_multigenre_games.sql in Supabase SQL Editor first!'
        )
      }
      throw new Error(`Failed upserting lobby_games: ${error.message}`)
    }
  }

  console.log(`Successfully seeded ${catalog.length} multi-genre casino games!`)
}

seedCasinoGames().catch((err) => {
  console.error('seed:games failed:', err.message ?? err)
  process.exit(1)
})
