const { ApiError } = require('../errors');
const { normalizeIndianMobile } = require('../lib/phone');
const { rupeesToPaise } = require('../lib/money');
const { isPlainObject, isOptionalString, toId } = require('../lib/validate');

const invalid = (message) => new ApiError(400, 'INVALID_PAYLOAD', message);

function toTimestamp(value, field, { nullable }) {
  if (value === undefined || value === null) {
    if (nullable) return null;
    throw invalid(`${field} is required`);
  }
  const date = typeof value === 'string' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) throw invalid(`${field} must be an ISO-8601 timestamp`);
  return date;
}

function parseShopifyOrder(body) {
  if (!isPlainObject(body)) throw invalid('Body must be a JSON object');

  const id = toId(body.id);
  if (!id) throw invalid('id must be a positive integer');

  if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100) {
    throw invalid('name is required');
  }

  const phone = normalizeIndianMobile(body.phone);
  if (!phone) throw invalid('phone is not a valid Indian mobile number');

  if (!isOptionalString(body.email)) throw invalid('email must be a string');

  // Goes into the Razorpay URL path, so only safe characters are allowed.
  const paymentId = body.razorpay_payment_id ?? null;
  if (paymentId !== null && (typeof paymentId !== 'string' || !/^[A-Za-z0-9_]{1,64}$/.test(paymentId))) {
    throw invalid('razorpay_payment_id is invalid');
  }

  const address = body.shipping_address;
  if (!isPlainObject(address)) throw invalid('shipping_address is required');
  if (typeof address.province_code !== 'string' || !address.province_code.trim()) {
    throw invalid('shipping_address.province_code is required');
  }
  const zip = typeof address.zip === 'number' ? String(address.zip) : address.zip;
  if (typeof zip !== 'string' || !/^\d{6}$/.test(zip.trim())) {
    throw invalid('shipping_address.zip must be a 6-digit pincode');
  }
  if (!isOptionalString(address.city)) throw invalid('shipping_address.city must be a string');

  if (!Array.isArray(body.line_items) || body.line_items.length === 0 || body.line_items.length > 250) {
    throw invalid('line_items must be a non-empty array');
  }
  const seenLineIds = new Set();
  const lines = body.line_items.map((item, i) => {
    const where = `line_items[${i}]`;
    if (!isPlainObject(item)) throw invalid(`${where} must be an object`);

    const lineId = toId(item.id);
    if (!lineId) throw invalid(`${where}.id must be a positive integer`);
    if (seenLineIds.has(lineId)) throw invalid(`${where}.id is repeated`);
    seenLineIds.add(lineId);

    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      throw invalid(`${where}.quantity must be a positive integer`);
    }
    const pricePaise = rupeesToPaise(item.price);
    if (pricePaise === null) throw invalid(`${where}.price must be a rupee amount like "1299.00"`);
    const discountPaise = item.total_discount == null ? 0 : rupeesToPaise(item.total_discount);
    if (discountPaise === null) throw invalid(`${where}.total_discount must be a rupee amount`);
    if (discountPaise > pricePaise * item.quantity) {
      throw invalid(`${where}.total_discount is larger than the line total`);
    }
    for (const field of ['sku', 'title', 'product_type']) {
      if (!isOptionalString(item[field])) throw invalid(`${where}.${field} must be a string`);
    }

    return {
      id: lineId,
      sku: item.sku ?? null,
      title: item.title ?? null,
      productType: item.product_type ?? null,
      quantity: item.quantity,
      pricePaise,
      totalDiscountPaise: discountPaise,
    };
  });

  return {
    id,
    name: body.name.trim(),
    phone,
    email: body.email ?? null,
    shopifyCreatedAt: toTimestamp(body.created_at, 'created_at', { nullable: true }),
    deliveredAt: toTimestamp(body.delivered_at, 'delivered_at', { nullable: true }),
    razorpayPaymentId: paymentId,
    provinceCode: address.province_code.trim().toUpperCase(),
    city: address.city ?? null,
    zip: zip.trim(),
    lines,
  };
}

async function upsertOrder(client, order) {
  await client.query(
    `INSERT INTO orders (id, name, phone, email, shopify_created_at, delivered_at,
                         razorpay_payment_id, province_code, city, zip)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       phone = EXCLUDED.phone,
       email = EXCLUDED.email,
       shopify_created_at = EXCLUDED.shopify_created_at,
       delivered_at = EXCLUDED.delivered_at,
       razorpay_payment_id = EXCLUDED.razorpay_payment_id,
       province_code = EXCLUDED.province_code,
       city = EXCLUDED.city,
       zip = EXCLUDED.zip,
       updated_at = now()`,
    [order.id, order.name, order.phone, order.email, order.shopifyCreatedAt, order.deliveredAt,
      order.razorpayPaymentId, order.provinceCode, order.city, order.zip]
  );

  for (const line of order.lines) {
    // The WHERE refuses to update a line that belongs to a different order.
    const result = await client.query(
      `INSERT INTO order_lines (id, order_id, sku, title, product_type, quantity,
                                price_paise, total_discount_paise)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         sku = EXCLUDED.sku,
         title = EXCLUDED.title,
         product_type = EXCLUDED.product_type,
         quantity = EXCLUDED.quantity,
         price_paise = EXCLUDED.price_paise,
         total_discount_paise = EXCLUDED.total_discount_paise
       WHERE order_lines.order_id = EXCLUDED.order_id
       RETURNING id`,
      [line.id, order.id, line.sku, line.title, line.productType, line.quantity,
        line.pricePaise, line.totalDiscountPaise]
    );
    if (result.rowCount === 0) throw invalid(`line item ${line.id} belongs to another order`);
  }

  // Remove lines no longer in the order, unless a ticket refers to them.
  await client.query(
    `DELETE FROM order_lines ol
     WHERE ol.order_id = $1
       AND NOT (ol.id = ANY($2::bigint[]))
       AND NOT EXISTS (SELECT 1 FROM ticket_items ti WHERE ti.line_item_id = ol.id)`,
    [order.id, order.lines.map((line) => line.id)]
  );
}

module.exports = { parseShopifyOrder, upsertOrder };
