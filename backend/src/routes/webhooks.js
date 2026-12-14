const express = require('express');
const config = require('../config');
const { withTransaction } = require('../db');
const { ApiError } = require('../errors');
const { isValidShopifySignature } = require('../lib/shopifyHmac');
const { parseShopifyOrder, upsertOrder } = require('../services/orders');

const router = express.Router();

// express.raw keeps the exact bytes received, which the HMAC check needs.
router.post('/shopify/orders', express.raw({ type: () => true, limit: '1mb' }), async (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

  if (!isValidShopifySignature(rawBody, req.get('X-Shopify-Hmac-Sha256'), config.shopifyWebhookSecret)) {
    throw new ApiError(401, 'INVALID_SIGNATURE', 'Missing or invalid webhook signature');
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new ApiError(400, 'INVALID_PAYLOAD', 'Body is not valid JSON');
  }
  const order = parseShopifyOrder(payload);

  const webhookId = (req.get('X-Shopify-Webhook-Id') || '').trim() || null;
  if (webhookId && webhookId.length > 255) {
    throw new ApiError(400, 'INVALID_PAYLOAD', 'X-Shopify-Webhook-Id is too long');
  }

  const result = await withTransaction(async (client) => {
    if (webhookId) {
      // No row returned means this webhook id was already processed.
      const inserted = await client.query(
        `INSERT INTO webhook_deliveries (webhook_id, order_id) VALUES ($1, $2)
         ON CONFLICT (webhook_id) DO NOTHING
         RETURNING webhook_id`,
        [webhookId, order.id]
      );
      if (inserted.rowCount === 0) {
        const previous = await client.query(
          'SELECT order_id FROM webhook_deliveries WHERE webhook_id = $1',
          [webhookId]
        );
        return { order_id: previous.rows[0].order_id, duplicate: true };
      }
    }
    await upsertOrder(client, order);
    return { order_id: order.id, duplicate: false };
  });

  res.status(200).json(result);
});

module.exports = router;
