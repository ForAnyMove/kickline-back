import cors from 'cors'
import express from 'express'
import { env } from './config/env.js'
import { authRouter } from './routes/auth.routes.js'
import { accountRouter } from './routes/account.routes.js'
import { betsRouter } from './routes/bets.routes.js'
import { contentRouter, warmupContentCache } from './routes/content.routes.js'
import { spinRouter } from './routes/spin.routes.js'
import { oddsSyncService } from './services/oddsSync.service.js'

const app = express()

const allowedOrigins = env.corsOrigin
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)
  .map((o) => {
    try {
      return new URL(o).origin.toLowerCase()
    } catch {
      return o.replace(/\/+$/, '').toLowerCase()
    }
  })

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true)
        return
      }
      const normalized = origin.replace(/\/+$/, '').toLowerCase()
      if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
        callback(null, true)
        return
      }
      callback(null, false)
    },
    credentials: true,
  })
)
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'kickline-casino-server' })
})

app.use('/api/v1/auth', authRouter)
app.use('/api/v1/account', accountRouter)
app.use('/api/v1/bets', betsRouter)
app.use('/api/v1/spin', spinRouter)
app.use('/api/v1', contentRouter)

app.listen(env.port, () => {
  console.log(`Kickline server listening on http://localhost:${env.port}`)
  void warmupContentCache()
  void oddsSyncService.init()
})
