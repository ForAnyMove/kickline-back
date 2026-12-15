import { oddsSyncService } from '../services/oddsSync.service.js'

async function main() {
  await oddsSyncService.init({ skipAutoSync: true })
  if (!oddsSyncService.hasApiKey) {
    console.error(
      'ERROR: ODDS_API_KEY is empty in Casino-server/.env. Add your key from https://the-odds-api.com and re-run.'
    )
    process.exit(1)
  }

  console.log('Forcing manual Odds API sync...')
  const status = await oddsSyncService.syncAllOdds({ force: true })
  console.log('Sync complete:', {
    planTier: status.planTier,
    syncedLeaguesCount: status.syncedLeaguesCount,
    syncedMatchesCount: status.syncedMatchesCount,
    creditsRemaining: status.creditsRemaining,
    creditsUsed: status.creditsUsed,
    lastError: status.lastError,
  })
}

main().catch((err) => {
  console.error('Manual sync failed:', err)
  process.exit(1)
})
