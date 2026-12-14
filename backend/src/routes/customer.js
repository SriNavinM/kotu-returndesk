const express = require('express');
const { pool, withTransaction } = require('../db');
const { ApiError } = require('../errors');
const { authenticate, requireRole } = require('../auth');
const {
  parseReturnRequest,
  prepareReturn,
  loadOrderLines,
  loadTickets,
  returnWindowProblem,
  returnWindowEndsAt,
  iso,
} = require('../services/tickets');

const router = express.Router();
const customerOnly = [authenticate, requireRole('CUSTOMER')];

router.get('/me/orders', customerOnly, async (req, res) => {
  const { rows: orders } = await pool.query(
    'SELECT * FROM orders WHERE phone = $1 ORDER BY shopify_created_at DESC NULLS LAST, id DESC',
    [req.user.phone]
  );
  const lines = await loadOrderLines(pool, orders.map((o) => o.id));
  const now = new Date();

  res.json({
    orders: orders.map((order) => {
      const windowProblem = returnWindowProblem(order.delivered_at, now);
      return {
        order_id: order.id,
        name: order.name,
        created_at: iso(order.shopify_created_at),
        delivered_at: iso(order.delivered_at),
        return_window_ends_at: iso(returnWindowEndsAt(order.delivered_at)),
        lines: lines
          .filter((line) => line.order_id === order.id)
          .map((line) => {
            const reason =
              windowProblem ?? (line.returnable_quantity === 0 ? 'FULLY_RETURNED' : null);
            return {
              line_item_id: line.id,
              sku: line.sku,
              title: line.title,
              quantity: line.quantity,
              unit_price_paise: line.price_paise,
              returnable_quantity: line.returnable_quantity,
              eligible: reason === null,
              ineligible_reason: reason,
            };
          }),
      };
    }),
  });
});

router.get('/me/tickets', customerOnly, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id FROM tickets WHERE customer_phone = $1
     ORDER BY created_at DESC, id DESC LIMIT 100`,
    [req.user.phone]
  );
  res.json({ items: await loadTickets(pool, rows.map((r) => r.id)) });
});

router.post('/tickets/quote', customerOnly, async (req, res) => {
  const request = parseReturnRequest(req.body);
  const { refund } = await prepareReturn(pool, req.user.phone, request);
  res.json({ refund });
});

router.post('/tickets', customerOnly, async (req, res) => {
  const idempotencyKey = (req.get('Idempotency-Key') || '').trim();
  if (!idempotencyKey) {
    throw new ApiError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'The Idempotency-Key header is required');
  }
  if (idempotencyKey.length > 255) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Idempotency-Key is too long');
  }
  const request = parseReturnRequest(req.body);
  const phone = req.user.phone;

  const { ticketId, created } = await withTransaction(async (client) => {
    // One ticket creation at a time per customer, so parallel requests can't over-return.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`tickets:${phone}`]);

    const existing = await client.query(
      'SELECT ticket_id FROM ticket_idempotency WHERE customer_phone = $1 AND idem_key = $2',
      [phone, idempotencyKey]
    );
    if (existing.rowCount > 0) return { ticketId: existing.rows[0].ticket_id, created: false };

    const { order, refund } = await prepareReturn(client, phone, request);

    const { rows } = await client.query(
      `INSERT INTO tickets (order_id, customer_phone, type, reason, note, refund_amount_paise)
       VALUES ($1, $2, 'RETURN', $3, $4, $5)
       RETURNING id`,
      [order.id, phone, request.reason, request.note, refund.amount_paise]
    );
    const id = rows[0].id;

    for (const line of refund.lines) {
      await client.query(
        `INSERT INTO ticket_items (ticket_id, line_item_id, quantity, amount_paise, gst_rate,
                                   taxable_paise, cgst_paise, sgst_paise, igst_paise)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [id, line.line_item_id, line.quantity, line.amount_paise, line.gst_rate,
          line.taxable_paise, line.cgst_paise, line.sgst_paise, line.igst_paise]
      );
    }
    await client.query(
      `INSERT INTO ticket_events (ticket_id, from_status, to_status, actor, note)
       VALUES ($1, NULL, 'LODGED', $2, $3)`,
      [id, `customer:${phone}`, request.note]
    );
    await client.query(
      'INSERT INTO ticket_idempotency (customer_phone, idem_key, ticket_id) VALUES ($1, $2, $3)',
      [phone, idempotencyKey, id]
    );
    return { ticketId: id, created: true };
  });

  const [ticket] = await loadTickets(pool, [ticketId]);
  res.status(created ? 201 : 200).json(ticket);
});

router.get('/tickets/:id', authenticate, async (req, res) => {
  const notFound = new ApiError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  const id = /^\d{1,15}$/.test(req.params.id) ? Number(req.params.id) : null;
  if (!id) throw notFound;

  const [ticket] = await loadTickets(pool, [id]);
  if (!ticket || (req.user.role === 'CUSTOMER' && ticket.customer_phone !== req.user.phone)) {
    throw notFound;
  }
  res.json(ticket);
});

module.exports = router;
