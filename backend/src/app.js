const express = require('express');
const { notFoundHandler, errorHandler } = require('./errors');
const webhookRoutes = require('./routes/webhooks');
const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customer');

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Mounted before express.json(): the HMAC check needs the raw request bytes.
  app.use('/api/webhooks', webhookRoutes);

  app.use(express.json({ type: () => true, limit: '100kb' }));

  app.use('/api/auth', authRoutes);
  app.use('/api', customerRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
