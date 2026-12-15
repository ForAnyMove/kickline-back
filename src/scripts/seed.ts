import { supabaseAdmin } from '../config/supabase.js'

const SAMPLE_GAMES = [
  { id: 'g-anubis', title: 'Hand of Anubis', provider: 'Hacksaw', gradient: 'from-emerald-950 via-emerald-800 to-emerald-950' },
  { id: 'g-skyward', title: 'Skyward', provider: 'BetGames', gradient: 'from-blue-900 via-blue-500 to-text-primary' },
  { id: 'g-mines', title: 'MINES', provider: 'Spribe', gradient: 'from-sky-600 via-sky-500 to-sky-700' },
  { id: 'g-clover', title: 'CLOVER SMASH!', provider: 'Kickline', gradient: 'from-red-900 via-status-danger to-red-950' },
  { id: 'g-gates', title: 'Gates of Olympus', provider: 'Pragmatic', gradient: 'from-purple-900 via-purple-600 to-purple-950' },
  { id: 'g-aviator', title: 'Aviator', provider: 'Spribe', gradient: 'from-rose-900 via-rose-600 to-rose-950' },
  { id: 'g-bonanza', title: 'Sweet Bonanza', provider: 'Pragmatic', gradient: 'from-pink-900 via-pink-600 to-rose-950' },
  { id: 'g-bass', title: 'Big Bass Splash', provider: 'Pragmatic', gradient: 'from-cyan-900 via-cyan-600 to-blue-950' },
  { id: 'g-book', title: 'Book of Dead', provider: "Play'n GO", gradient: 'from-amber-900 via-amber-600 to-stone-950' },
  { id: 'g-sugar', title: 'Sugar Rush', provider: 'Pragmatic', gradient: 'from-fuchsia-900 via-fuchsia-600 to-purple-950' },
]

async function upsert(table: string, rows: Record<string, unknown>[]) {
  const { error } = await supabaseAdmin.from(table).upsert(rows, { onConflict: 'id' })
  if (error) {
    throw new Error(`Failed seeding ${table}: ${error.message}`)
  }
  console.log(`Seeded ${table}: ${rows.length} rows`)
}

async function seed() {
  console.log('Starting Supabase seed...')

  await upsert('hero_offers', [
    {
      id: 'welcome-offer',
      tag: 'Welcome offer',
      title_highlight: '100% BONUS UP',
      title: 'to ₦50,000',
      subtitle: 'Register, deposit from ₦100 and start on your first match.',
      cta_label: 'Join now',
      cta_path: '/promotions',
      image_key: 'hero.welcome',
      sort_order: 1,
    },
    {
      id: 'premier-league',
      tag: 'Football',
      title_highlight: 'Premier League',
      title: 'weekend',
      subtitle: 'Boosted odds on the biggest fixtures.',
      cta_label: 'See matches',
      cta_path: '/sport',
      image_key: 'hero.premierLeague',
      sort_order: 2,
    },
    {
      id: 'aviator',
      tag: 'Aviator',
      title_highlight: 'Cash out before',
      title: 'it flies away',
      subtitle: 'Play crash games with instant rounds.',
      cta_label: 'Play now',
      cta_path: '/aviator',
      image_key: 'hero.aviator',
      sort_order: 3,
    },
    {
      id: 'daily-spins',
      tag: 'Slots',
      title_highlight: 'Free spins',
      title: 'every day',
      subtitle: 'Spin popular slots and keep what you win.',
      cta_label: 'Play slots',
      cta_path: '/slots',
      image_key: 'hero.slots',
      sort_order: 4,
    },
  ])

  await upsert('sport_categories', [
    { id: 'soccer', label: 'Soccer', icon: 'sport-soccer', live_count: 40, sort_order: 1 },
    { id: 'codes', label: 'Codes', icon: 'sport-codes', live_count: null, sort_order: 2 },
    { id: 'tennis', label: 'Tennis', icon: 'sport-tennis', live_count: 17, sort_order: 3 },
    { id: 'swipe-bet', label: 'Swipe Bet', icon: 'sport-swipe-bet', live_count: null, sort_order: 4 },
    { id: 'cricket', label: 'Cricket', icon: 'sport-cricket', live_count: 7, sort_order: 5 },
    { id: 'basketball', label: 'Basketball', icon: 'sport-basketball', live_count: 21, sort_order: 6 },
    { id: 'rugby', label: 'Rugby', icon: 'sport-rugby', live_count: null, sort_order: 7 },
    { id: 'ufc-mma', label: 'UFC/MMA', icon: 'sport-ufc-mma', live_count: null, sort_order: 8 },
    { id: 'table-tennis', label: 'Table Tennis', icon: 'sport-table-tennis', live_count: 13, sort_order: 9 },
    { id: 'boxing', label: 'Boxing', icon: 'sport-boxing', live_count: null, sort_order: 10 },
    { id: 'stream', label: 'Stream', icon: 'sport-stream', live_count: null, sort_order: 11 },
    { id: 'baseball', label: 'Baseball', icon: 'sport-baseball', live_count: 1, sort_order: 12 },
  ])

  await upsert('sport_leagues', [
    { id: 'premier-league', name: 'Premier League', country: 'England', sport_id: 'soccer', odds_api_key: 'soccer_epl', has_draw: true, is_top: true, sort_order: 1 },
    { id: 'ucl', name: 'UEFA Champions League', country: 'Europe', sport_id: 'soccer', odds_api_key: 'soccer_uefa_champions_league', has_draw: true, is_top: true, sort_order: 2 },
    { id: 'la-liga', name: 'La Liga', country: 'Spain', sport_id: 'soccer', odds_api_key: 'soccer_spain_la_liga', has_draw: true, is_top: true, sort_order: 3 },
    { id: 'liga-portugal', name: 'Liga Portugal', country: 'Portugal', sport_id: 'soccer', odds_api_key: 'soccer_portugal_primeira_liga', has_draw: true, is_top: true, sort_order: 4 },
    { id: 'eredivisie', name: 'Eredivisie', country: 'Netherlands', sport_id: 'soccer', odds_api_key: 'soccer_netherlands_eredivisie', has_draw: true, is_top: false, sort_order: 5 },
    { id: 'nba', name: 'NBA', country: 'USA', sport_id: 'basketball', odds_api_key: 'basketball_nba', has_draw: false, is_top: true, sort_order: 6 },
    { id: 'atp-tour', name: 'ATP Tour', country: 'International', sport_id: 'tennis', odds_api_key: null, has_draw: false, is_top: false, sort_order: 7 },
    { id: 'ufc-mma-main', name: 'UFC / MMA', country: 'International', sport_id: 'ufc-mma', odds_api_key: 'mma_mixed_martial_arts', has_draw: false, is_top: true, sort_order: 8 },
    { id: 'cricket-t20', name: 'International T20', country: 'International', sport_id: 'cricket', odds_api_key: 'cricket_international_t20', has_draw: false, is_top: false, sort_order: 9 },
    { id: 'rugby-nrl', name: 'NRL', country: 'Australia', sport_id: 'rugby', odds_api_key: 'rugbyleague_nrl', has_draw: true, is_top: false, sort_order: 10 },
    { id: 'world-boxing', name: 'World Boxing', country: 'International', sport_id: 'boxing', odds_api_key: 'boxing_boxing', has_draw: false, is_top: false, sort_order: 11 },
    { id: 'mlb', name: 'MLB', country: 'USA', sport_id: 'baseball', odds_api_key: 'baseball_mlb', has_draw: false, is_top: false, sort_order: 12 },
  ])

  await upsert('sport_matches', [
    // Soccer (3-way + totals)
    { id: 'sp-ars-che', league_id: 'premier-league', home_team: 'Arsenal', away_team: 'Chelsea', kickoff_label: 'Live', is_live: true, live_minute: '1–0 · Live', score_or_time: '1–0 · Live', odds_1: 1.95, odds_x: 3.40, odds_2: 3.90, total_line: 2.5, odds_over: 1.85, odds_under: 1.95, more_markets_count: 24, status: 'live', is_featured_home: true, sort_order: 1 },
    { id: 'sp-mci-liv', league_id: 'premier-league', home_team: 'Man City', away_team: 'Liverpool', kickoff_label: 'Sat 17:30', is_live: false, live_minute: null, score_or_time: 'Sat 17:30', odds_1: 2.15, odds_x: 3.60, odds_2: 3.20, total_line: 2.5, odds_over: 1.72, odds_under: 2.10, more_markets_count: 26, status: 'highlights', is_featured_home: true, sort_order: 2 },
    { id: 'sp-spu-new', league_id: 'premier-league', home_team: 'Tottenham', away_team: 'Newcastle', kickoff_label: 'Sun 16:00', is_live: false, live_minute: null, score_or_time: 'Sun 16:00', odds_1: 2.50, odds_x: 3.40, odds_2: 2.70, total_line: 3.5, odds_over: 2.20, odds_under: 1.68, more_markets_count: 24, status: 'upcoming', is_featured_home: false, sort_order: 3 },
    { id: 'sp-int-bay', league_id: 'ucl', home_team: 'Inter Milan', away_team: 'Bayern Munich', kickoff_label: 'Today 21:00', is_live: false, live_minute: null, score_or_time: 'Today 21:00', odds_1: 3.10, odds_x: 3.45, odds_2: 2.25, total_line: 2.5, odds_over: 1.80, odds_under: 2.02, more_markets_count: 28, status: 'highlights', is_featured_home: true, sort_order: 4 },
    { id: 'sp-nap-psg', league_id: 'ucl', home_team: 'Napoli', away_team: 'Paris Saint-Germain', kickoff_label: 'Today 21:00', is_live: false, live_minute: null, score_or_time: 'Today 21:00', odds_1: 3.40, odds_x: 3.60, odds_2: 2.05, total_line: 2.5, odds_over: 1.78, odds_under: 2.05, more_markets_count: 25, status: 'highlights', is_featured_home: false, sort_order: 5 },
    { id: 'sp-rma-bar', league_id: 'la-liga', home_team: 'Real Madrid', away_team: 'Barcelona', kickoff_label: 'Sun 20:00', is_live: false, live_minute: null, score_or_time: 'Sun 20:00', odds_1: 2.25, odds_x: 3.50, odds_2: 3.10, total_line: 3.5, odds_over: 2.15, odds_under: 1.70, more_markets_count: 30, status: 'highlights', is_featured_home: true, sort_order: 6 },
    { id: 'sp-ben-spo', league_id: 'liga-portugal', home_team: 'Benfica', away_team: 'Sporting CP', kickoff_label: 'Live', is_live: true, live_minute: '1–1 · Live', score_or_time: '1–1 · Live', odds_1: 2.45, odds_x: 3.10, odds_2: 2.90, total_line: 2.5, odds_over: 1.65, odds_under: 2.22, more_markets_count: 18, status: 'live', is_featured_home: true, sort_order: 7 },
    { id: 'sp-aja-psv', league_id: 'eredivisie', home_team: 'Ajax', away_team: 'PSV Eindhoven', kickoff_label: 'Sun 14:30', is_live: false, live_minute: null, score_or_time: 'Sun 14:30', odds_1: 2.40, odds_x: 3.55, odds_2: 2.75, total_line: 3.5, odds_over: 2.05, odds_under: 1.78, more_markets_count: 22, status: 'upcoming', is_featured_home: false, sort_order: 8 },
    // Basketball NBA (2-way + totals)
    { id: 'sp-lal-gsw', league_id: 'nba', home_team: 'LA Lakers', away_team: 'Golden State Warriors', kickoff_label: 'Live', is_live: true, live_minute: '88–84 · Live', score_or_time: '88–84 · Live', odds_1: 1.74, odds_x: null, odds_2: 2.12, total_line: 228.5, odds_over: 1.91, odds_under: 1.91, more_markets_count: 32, status: 'live', is_featured_home: false, sort_order: 9 },
    { id: 'sp-bos-mil', league_id: 'nba', home_team: 'Boston Celtics', away_team: 'Milwaukee Bucks', kickoff_label: 'Tomorrow 01:30', is_live: false, live_minute: null, score_or_time: 'Tomorrow 01:30', odds_1: 1.58, odds_x: null, odds_2: 2.42, total_line: 231.5, odds_over: 1.90, odds_under: 1.92, more_markets_count: 30, status: 'highlights', is_featured_home: false, sort_order: 10 },
    // Tennis (2-way)
    { id: 'sp-alc-sin', league_id: 'atp-tour', home_team: 'Carlos Alcaraz', away_team: 'Jannik Sinner', kickoff_label: 'Today 18:00', is_live: false, live_minute: null, score_or_time: 'Today 18:00', odds_1: 1.95, odds_x: null, odds_2: 1.87, total_line: 22.5, odds_over: 1.88, odds_under: 1.92, more_markets_count: 16, status: 'highlights', is_featured_home: false, sort_order: 11 },
    // UFC / MMA (2-way)
    { id: 'sp-ufc-1', league_id: 'ufc-mma-main', home_team: 'Islam Makhachev', away_team: 'Arman Tsarukyan', kickoff_label: 'Sat 23:00', is_live: false, live_minute: null, score_or_time: 'Sat 23:00', odds_1: 1.44, odds_x: null, odds_2: 2.85, total_line: 2.5, odds_over: 1.75, odds_under: 2.05, more_markets_count: 14, status: 'highlights', is_featured_home: false, sort_order: 12 },
    // Cricket (2-way)
    { id: 'sp-ind-aus', league_id: 'cricket-t20', home_team: 'India', away_team: 'Australia', kickoff_label: 'Tomorrow 14:30', is_live: false, live_minute: null, score_or_time: 'Tomorrow 14:30', odds_1: 1.68, odds_x: null, odds_2: 2.20, total_line: null, odds_over: null, odds_under: null, more_markets_count: 15, status: 'upcoming', is_featured_home: false, sort_order: 13 },
    // Rugby (3-way)
    { id: 'sp-rug-1', league_id: 'rugby-nrl', home_team: 'Penrith Panthers', away_team: 'Melbourne Storm', kickoff_label: 'Sat 11:00', is_live: false, live_minute: null, score_or_time: 'Sat 11:00', odds_1: 1.82, odds_x: 19.00, odds_2: 2.05, total_line: 42.5, odds_over: 1.90, odds_under: 1.90, more_markets_count: 18, status: 'upcoming', is_featured_home: false, sort_order: 14 },
    // Boxing (2-way)
    { id: 'sp-box-1', league_id: 'world-boxing', home_team: 'Oleksandr Usyk', away_team: 'Tyson Fury', kickoff_label: 'Sat 22:30', is_live: false, live_minute: null, score_or_time: 'Sat 22:30', odds_1: 1.62, odds_x: null, odds_2: 2.35, total_line: 10.5, odds_over: 1.72, odds_under: 2.10, more_markets_count: 14, status: 'highlights', is_featured_home: false, sort_order: 15 },
    // Baseball (2-way)
    { id: 'sp-mlb-1', league_id: 'mlb', home_team: 'LA Dodgers', away_team: 'NY Yankees', kickoff_label: 'Tomorrow 02:10', is_live: false, live_minute: null, score_or_time: 'Tomorrow 02:10', odds_1: 1.76, odds_x: null, odds_2: 2.08, total_line: 8.5, odds_over: 1.87, odds_under: 1.95, more_markets_count: 20, status: 'upcoming', is_featured_home: false, sort_order: 16 },
  ])

  await upsert('recommended_bets', [
    { id: 'rec-1', total_odds: 4.32, boost_label: 'Win boost 3%', code: 'KL1ARSINT', sort_order: 1 },
    { id: 'rec-2', total_odds: 4.98, boost_label: 'Win boost 3%', code: 'KL2MCIRMA', sort_order: 2 },
    { id: 'rec-3', total_odds: 2.83, boost_label: 'Win boost 3%', code: 'KL3NBAMMA', sort_order: 3 },
  ])

  await upsert('recommended_bet_legs', [
    { id: 'leg-1-1', bet_id: 'rec-1', match_id: 'sp-ars-che', pick_label: 'Arsenal to win', match_label: 'Arsenal vs Chelsea', outcome: '1', odds: 1.95, sort_order: 1 },
    { id: 'leg-1-2', bet_id: 'rec-1', match_id: 'sp-int-bay', pick_label: 'Bayern Munich to win', match_label: 'Inter Milan vs Bayern Munich', outcome: '2', odds: 2.25, sort_order: 2 },
    { id: 'leg-2-1', bet_id: 'rec-2', match_id: 'sp-mci-liv', pick_label: 'Man City to win', match_label: 'Man City vs Liverpool', outcome: '1', odds: 2.15, sort_order: 1 },
    { id: 'leg-2-2', bet_id: 'rec-2', match_id: 'sp-rma-bar', pick_label: 'Real Madrid to win', match_label: 'Real Madrid vs Barcelona', outcome: '1', odds: 2.25, sort_order: 2 },
    { id: 'leg-3-1', bet_id: 'rec-3', match_id: 'sp-lal-gsw', pick_label: 'LA Lakers to win', match_label: 'LA Lakers vs Golden State Warriors', outcome: '1', odds: 1.74, sort_order: 1 },
    { id: 'leg-3-2', bet_id: 'rec-3', match_id: 'sp-box-1', pick_label: 'Oleksandr Usyk to win', match_label: 'Oleksandr Usyk vs Tyson Fury', outcome: '1', odds: 1.62, sort_order: 2 },
  ])

  // Home Game Categories + Casino + Virtuals Categories
  const homeCategories = [
    { id: 'home-slot-games', scope: 'home_game', slug: 'slot-games', title: 'Slot Games', header_title: 'Slot Games', count_label: '1,800+ games', path: '/slots', image_key: 'games.slots', icon: null, sort_order: 1 },
    { id: 'home-crash-games', scope: 'home_game', slug: 'crash-games', title: 'Crash Games', header_title: 'Crash Games', count_label: '1,800+ games', path: '/crash', image_key: 'games.crash', icon: null, sort_order: 2 },
    { id: 'home-jackpots', scope: 'home_game', slug: 'jackpots', title: 'Jackpots', header_title: 'Jackpots', count_label: '1,800+ games', path: '/casino/jackpots', image_key: 'games.jackpots', icon: null, sort_order: 3 },
    { id: 'home-drops-wins', scope: 'home_game', slug: 'drops-wins', title: 'Drops & wins', header_title: 'Drops & wins', count_label: '1,800+ games', path: '/casino/drops-wins', image_key: 'games.dropsWins', icon: null, sort_order: 4 },
    { id: 'home-live-casino', scope: 'home_game', slug: 'live-casino', title: 'Live casino', header_title: 'Live casino', count_label: '1,800+ games', path: '/live-casino', image_key: 'games.liveCasino', icon: null, sort_order: 5 },
    { id: 'home-lite-games', scope: 'home_game', slug: 'lite-games', title: 'Lite Games', header_title: 'Lite Games', count_label: '1,800+ games', path: '/quick-games', image_key: 'games.lite', icon: null, sort_order: 6 },
    { id: 'home-tables', scope: 'home_game', slug: 'tables', title: 'Tables', header_title: 'Tables', count_label: '1,800+ games', path: '/casino/tables', image_key: 'games.tables', icon: null, sort_order: 7 },
    { id: 'home-instant-games', scope: 'home_game', slug: 'instant-games', title: 'Instant Games', header_title: 'Instant Games', count_label: '1,800+ games', path: '/quick-games', image_key: 'games.instant', icon: null, sort_order: 8 },
  ]

  const casinoSections = [
    { id: 'casino-slot', scope: 'casino', slug: 'slot', title: 'Slot', header_title: 'Slot Games', count_label: '1,800+ games', image_key: 'games.slots', icon: 'nav-slots', imgPrefix: 'slot-game', isNew: false, sort_order: 1 },
    { id: 'casino-new', scope: 'casino', slug: 'new', title: 'New', header_title: 'New Games', count_label: '100+ games', image_key: 'games.newGames', icon: 'section-spark', imgPrefix: 'new-game', isNew: true, sort_order: 2 },
    { id: 'casino-crash', scope: 'casino', slug: 'crash', title: 'Crash', header_title: 'Crash Games', count_label: '1,800+ games', image_key: 'games.crash', icon: 'nav-crash', imgPrefix: 'crash-game', isNew: false, sort_order: 3 },
    { id: 'casino-jackpots', scope: 'casino', slug: 'jackpots', title: 'Jackpots', header_title: 'Jackpots', count_label: '1,800+ games', image_key: 'games.jackpots', icon: 'section-jackpots', imgPrefix: 'jackpot-game', isNew: false, sort_order: 4 },
    { id: 'casino-exclusives', scope: 'casino', slug: 'exclusives', title: 'Exclusives', header_title: 'Exclusives', count_label: '1,800+ games', image_key: 'games.exclusives', icon: 'section-exclusives', imgPrefix: 'exclusive-game', isNew: false, sort_order: 5 },
    { id: 'casino-drops-wins', scope: 'casino', slug: 'drops-wins', title: 'Drops & wins', header_title: 'Drops & wins', count_label: '1,800+ games', image_key: 'games.dropsWins', icon: 'section-drop', imgPrefix: 'drop-game', isNew: false, sort_order: 6 },
    { id: 'casino-live-casino', scope: 'casino', slug: 'live-casino', title: 'Live casino', header_title: 'Live casino', count_label: '1,800+ games', image_key: 'games.liveCasino', icon: 'nav-live-casino', imgPrefix: 'live-game', isNew: false, sort_order: 7 },
    { id: 'casino-tables', scope: 'casino', slug: 'tables', title: 'Tables', header_title: 'Tables', count_label: '1,800+ games', image_key: 'games.tables', icon: 'nav-casino', imgPrefix: 'table-game', isNew: false, sort_order: 8 },
    { id: 'casino-instant-games', scope: 'casino', slug: 'instant-games', title: 'Instant games', header_title: 'Instant Games', count_label: '1,800+ games', image_key: 'games.instant', icon: 'nav-quick-games', imgPrefix: 'instant-game', isNew: false, sort_order: 9 },
    { id: 'casino-lite-games', scope: 'casino', slug: 'lite-games', title: 'Lite games', header_title: 'Lite Games', count_label: '1,800+ games', image_key: 'games.lite', icon: 'section-lite', imgPrefix: 'lite-game', isNew: false, sort_order: 10 },
  ]

  const virtualsSections = [
    { id: 'virt-popular', scope: 'virtuals', slug: 'popular', title: 'Popular', header_title: 'Popular', count_label: '120+ events', image_key: 'virtuals.popular', icon: 'section-popular', imgPrefix: 'slot-game', isNew: false, sort_order: 1 },
    { id: 'virt-basketball', scope: 'virtuals', slug: 'basketball', title: 'Basketball', header_title: 'Basketball', count_label: '40+ leagues', image_key: 'virtuals.basketball', icon: 'sport-basketball', imgPrefix: 'new-game', isNew: true, sort_order: 2 },
    { id: 'virt-golf', scope: 'virtuals', slug: 'golf', title: 'Golf', header_title: 'Golf', count_label: '25+ tours', image_key: 'virtuals.golf', icon: 'sport-golf', imgPrefix: 'crash-game', isNew: false, sort_order: 3 },
    { id: 'virt-instant-virtuals', scope: 'virtuals', slug: 'instant-virtuals', title: 'Instant Virtuals', header_title: 'Instant Virtuals', count_label: '80+ games', image_key: 'virtuals.instantVirtuals', icon: 'nav-quick-games', imgPrefix: 'jackpot-game', isNew: false, sort_order: 4 },
    { id: 'virt-motor-racing', scope: 'virtuals', slug: 'motor-racing', title: 'Motor Racing', header_title: 'Motor Racing', count_label: '30+ tracks', image_key: 'virtuals.motorRacing', icon: 'sport-motor-racing', imgPrefix: 'exclusive-game', isNew: false, sort_order: 5 },
    { id: 'virt-racing', scope: 'virtuals', slug: 'racing', title: 'Racing', header_title: 'Racing', count_label: '50+ races', image_key: 'virtuals.racing', icon: 'sport-racing', imgPrefix: 'drop-game', isNew: false, sort_order: 6 },
    { id: 'virt-scheduled', scope: 'virtuals', slug: 'scheduled', title: 'Scheduled', header_title: 'Scheduled', count_label: '24/7 events', image_key: 'virtuals.sheduling', icon: 'scheduled', imgPrefix: 'live-game', isNew: false, sort_order: 7 },
    { id: 'virt-soccer', scope: 'virtuals', slug: 'soccer', title: 'Soccer', header_title: 'Soccer', count_label: '100+ leagues', image_key: 'virtuals.soccer', icon: 'nav-sport', imgPrefix: 'table-game', isNew: false, sort_order: 8 },
    { id: 'virt-tennis', scope: 'virtuals', slug: 'tennis', title: 'Tennis', header_title: 'Tennis', count_label: '35+ courts', image_key: 'virtuals.tennis', icon: 'sport-tennis', imgPrefix: 'instant-game', isNew: false, sort_order: 9 },
    { id: 'virt-lite', scope: 'virtuals', slug: 'virtual-lite', title: 'Virtual-lite', header_title: 'Virtual-lite', count_label: '60+ games', image_key: 'virtuals.lite', icon: 'section-lite', imgPrefix: 'lite-game', isNew: false, sort_order: 10 },
  ]

  await upsert('lobby_categories', [
    ...homeCategories,
    ...[...casinoSections, ...virtualsSections].map(({ imgPrefix: _i, isNew: _n, ...rest }) => ({
      ...rest,
      path: null,
    })),
  ])

  const allGames: Record<string, unknown>[] = []
  for (const sec of [...casinoSections, ...virtualsSections]) {
    SAMPLE_GAMES.forEach((g, idx) => {
      allGames.push({
        id: `${sec.id}-${g.id}-${idx}`,
        category_id: sec.id,
        title: g.title,
        provider: g.provider,
        gradient: g.gradient,
        image_key: `${sec.imgPrefix}:${idx + 1}`,
        is_new: sec.isNew,
        sort_order: idx + 1,
      })
    })
  }
  await upsert('lobby_games', allGames)

  await upsert('promotions', [
    // Home promos
    { id: 'home-welcome-bonus', scope: 'home', tags: [], badge: null, title_highlight: 'Welcome bonus', title_rest: null, description: 'Double your first deposit. Terms and wagering apply.', cta_label: 'Claim', cta_path: '/promotions', image_key: 'promos.welcome', sort_order: 1 },
    { id: 'home-accumulator-boost', scope: 'home', tags: [], badge: null, title_highlight: 'Accumulator boost', title_rest: null, description: 'Extra winnings on slips with 5 or more picks.', cta_label: 'Details', cta_path: '/promotions', image_key: 'promos.accumulator', sort_order: 2 },
    { id: 'home-weekend-cashback', scope: 'home', tags: [], badge: null, title_highlight: 'Weekend cashback', title_rest: null, description: 'Get part of your net losses back every Monday.', cta_label: 'Details', cta_path: '/promotions', image_key: 'promos.cashback', sort_order: 3 },
    // Sport carousel
    { id: 'sport-promo-spins', scope: 'sport_carousel', tags: [], badge: null, title_highlight: '5 FREE SPINS', title_rest: 'daily', description: 'Bet a total of ₦3,000 on sport.', cta_label: 'Enter', cta_path: '/promotions', image_key: 'promos.welcome', sort_order: 1 },
    { id: 'sport-promo-hourly', scope: 'sport_carousel', tags: [], badge: null, title_highlight: '₦ 50,000 EVERY HOUR', title_rest: 'for 1 winner', description: '₦50 stake = 1 ticket', cta_label: 'Play now', cta_path: '/promotions', image_key: 'promos.accumulator', sort_order: 2 },
    { id: 'sport-promo-stream', scope: 'sport_carousel', tags: [], badge: null, title_highlight: 'STREAM TABLE', title_rest: 'tennis live', description: 'Watch and bet in one place.', cta_label: 'Bet now', cta_path: '/live', image_key: 'streamTable', sort_order: 3 },
    { id: 'sport-promo-cashback', scope: 'sport_carousel', tags: [], badge: null, title_highlight: 'Cashback', title_rest: 'saver', description: 'Get part of a losing accumulator back.', cta_label: 'Learn more', cta_path: '/promotions', image_key: 'promos.cashback', sort_order: 4 },
    // Promotions page - Sport
    { id: 'sp-welcome', scope: 'sport', tags: ['all', 'new', 'sport'], badge: 'Welcome offer', title_highlight: '100% UP TO', title_rest: '₦250,000', description: 'Deposit and double your first casino balance.', cta_label: 'Sign up', cta_path: '/sport', image_key: 'promos.sport1', sort_order: 1 },
    { id: 'sp-free-bet', scope: 'sport', tags: ['all', 'new', 'sport'], badge: 'Weekly offer', title_highlight: 'FREE BET ON YOUR', title_rest: 'first match', description: 'Register, deposit and get a free bet for any football match.', cta_label: 'Sign up', cta_path: '/sport', image_key: 'promos.sport2', sort_order: 2 },
    { id: 'sp-acc-boost', scope: 'sport', tags: ['all', 'sport', 'features'], badge: 'Accumulator boost', title_highlight: 'UP TO 100%', title_rest: 'extra winnings', description: 'Add 5 or more picks to your slip and get a win boost.', cta_label: 'Bet now', cta_path: '/sport', image_key: 'promos.sport3', sort_order: 3 },
    { id: 'sp-cashback', scope: 'sport', tags: ['all', 'sport'], badge: 'Weekend cashback', title_highlight: '₦ 50,000 EVERY HOUR', title_rest: 'for 1 winner', description: 'Get part of your weekend net losses back as a bonus.', cta_label: 'Learn more', cta_path: '/sport', image_key: 'promos.sport4', sort_order: 4 },
    { id: 'sp-free-spins', scope: 'sport', tags: ['all', 'sport'], badge: 'Free spins', title_highlight: '5 FREE SPINS', title_rest: 'daily', description: 'Play selected slots and collect free spins every day.', cta_label: 'Play slots', cta_path: '/slots', image_key: 'promos.sport5', sort_order: 5 },
    { id: 'sp-crash-boost', scope: 'sport', tags: ['all', 'sport', 'features'], badge: 'Crash boost', title_highlight: 'MULTIPLIER BOOST', title_rest: 'weekends', description: 'Cash out in crash games and get a boost on big multipliers.', cta_label: 'Play crash', cta_path: '/crash', image_key: 'promos.sport6', sort_order: 6 },
    // Promotions page - Casino
    { id: 'cas-welcome', scope: 'casino', tags: ['all', 'new', 'casino'], badge: 'Welcome offer', title_highlight: '100% UP TO', title_rest: '₦250,000', description: 'Deposit and double your first casino balance.', cta_label: 'Sign up', cta_path: '/casino', image_key: 'promos.casino1', sort_order: 1 },
    { id: 'cas-spin-win', scope: 'casino', tags: ['all', 'new', 'casino'], badge: 'Crash boost', title_highlight: 'SPIN & WIN', title_rest: 'everyday', description: 'Register, deposit and get a free bet for any football match.', cta_label: 'Sign up', cta_path: '/casino', image_key: 'promos.casino2', sort_order: 2 },
    { id: 'cas-acc-boost', scope: 'casino', tags: ['all', 'casino', 'features'], badge: 'Accumulator boost', title_highlight: 'UP TO 100%', title_rest: 'extra winnings', description: 'Add 5 or more picks to your slip and get a win boost.', cta_label: 'Bet now', cta_path: '/casino', image_key: 'promos.casino3', sort_order: 3 },
    { id: 'cas-daily-cashback', scope: 'casino', tags: ['all', 'casino'], badge: 'Cashback', title_highlight: 'DAILY', title_rest: 'Cashback', description: 'Get part of your weekend net losses back as a bonus.', cta_label: 'Learn more', cta_path: '/casino', image_key: 'promos.casino4', sort_order: 4 },
    { id: 'cas-jackpot-slot', scope: 'casino', tags: ['all', 'casino', 'features'], badge: 'Free spins', title_highlight: 'DAILY JACKPOT', title_rest: 'slot', description: 'Play selected slots and collect free spins every day.', cta_label: 'Play slots', cta_path: '/slots', image_key: 'promos.casino5', sort_order: 5 },
    { id: 'cas-jackpot-crash', scope: 'casino', tags: ['all', 'casino', 'features'], badge: 'Crash boost', title_highlight: 'DAILY JACKPOT', title_rest: 'crash', description: 'Cash out in crash games and get a boost on big multipliers.', cta_label: 'Play crash', cta_path: '/crash', image_key: 'promos.casino6', sort_order: 6 },
  ])

  await upsert('recent_winners', [
    // Sport
    { id: 'sw1', scope: 'sport', amount: '₦1,000,000.00', user_mask: '***600', bet_type: 'Single bet', accent_color: null, sort_order: 1 },
    { id: 'sw2', scope: 'sport', amount: '₦400,838.63', user_mask: '***974', bet_type: 'Multibet (6)', accent_color: null, sort_order: 2 },
    { id: 'sw3', scope: 'sport', amount: '₦137,362.50', user_mask: '***493', bet_type: 'Multibet (4)', accent_color: null, sort_order: 3 },
    { id: 'sw4', scope: 'sport', amount: '₦115,005.00', user_mask: '***222', bet_type: 'Multibet (3)', accent_color: null, sort_order: 4 },
    { id: 'sw5', scope: 'sport', amount: '₦77,627.54', user_mask: '***015', bet_type: 'Multibet (6)', accent_color: null, sort_order: 5 },
    { id: 'sw6', scope: 'sport', amount: '₦72,850.00', user_mask: '***279', bet_type: 'Multibet (2)', accent_color: null, sort_order: 6 },
    { id: 'sw7', scope: 'sport', amount: '₦63,911.13', user_mask: '***114', bet_type: 'Multibet (8)', accent_color: null, sort_order: 7 },
    { id: 'sw8', scope: 'sport', amount: '₦34,200.00', user_mask: '***217', bet_type: 'Single bet', accent_color: null, sort_order: 8 },
    { id: 'sw9', scope: 'sport', amount: '₦19,144.76', user_mask: '***173', bet_type: 'Multibet (5)', accent_color: null, sort_order: 9 },
    { id: 'sw10', scope: 'sport', amount: '₦15,907.65', user_mask: '***348', bet_type: 'Multibet (8)', accent_color: null, sort_order: 10 },
    // Lobby
    { id: 'lw1', scope: 'lobby', amount: '₦840,000', user_mask: '2***9', bet_type: null, accent_color: 'bg-blue-700', sort_order: 1 },
    { id: 'lw2', scope: 'lobby', amount: '₦652,500', user_mask: '2***5', bet_type: null, accent_color: 'bg-red-900', sort_order: 2 },
    { id: 'lw3', scope: 'lobby', amount: '₦1.6M', user_mask: '3***9', bet_type: null, accent_color: 'bg-violet-900', sort_order: 3 },
    { id: 'lw4', scope: 'lobby', amount: '₦2.1M', user_mask: '2***9', bet_type: null, accent_color: 'bg-blue-900', sort_order: 4 },
    { id: 'lw5', scope: 'lobby', amount: '₦1.8M', user_mask: '2***9', bet_type: null, accent_color: 'bg-amber-800', sort_order: 5 },
  ])

  console.log('Seed completed successfully!')
}

seed().catch((err) => {
  console.error(err)
  process.exit(1)
})
