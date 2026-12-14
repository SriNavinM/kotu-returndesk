const crypto = require('crypto');

const env = process.env;

const withoutTrailingSlash = (url) => (url || '').replace(/\/+$/, '');

const config = {
  port: Number(env.PORT || 8000),
  appEnv: env.APP_ENV || 'development',
  shopifyWebhookSecret: env.SHOPIFY_WEBHOOK_SECRET || '',
  // Without JWT_SECRET a random one is used, so tokens stop working after a restart.
  jwtSecret: env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  tokenTtl: env.TOKEN_TTL || '12h',
  courierIthinkUrl: withoutTrailingSlash(env.COURIER_ITHINK_URL),
  courierShipdelightUrl: withoutTrailingSlash(env.COURIER_SHIPDELIGHT_URL),
  razorpayApiUrl: withoutTrailingSlash(env.RAZORPAY_API_URL),
};

config.isTest = config.appEnv === 'test';

module.exports = config;
