import { Router } from 'express'
import v1Routes from './v1'

const merchantRouter: Router = Router()

// Mount versioned routes
merchantRouter.use('/v1', v1Routes)

// Root merchant module endpoint
merchantRouter.get('/', (req, res) => {
  res.json({
    module: 'merchant',
    description: 'Merchant management module',
    availableVersions: ['v1'],
    currentVersion: 'v1',
    endpoints: {
      root: '/',
      v1: '/v1'
    }
  })
})

export default merchantRouter