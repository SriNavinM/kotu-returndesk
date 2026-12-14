const { ApiError } = require('../errors');
const { calculateRefund } = require('../lib/gst');
const { isPlainObject, toId } = require('../lib/validate');

const REASONS = ['WRONG_SIZE', 'DEFECTIVE', 'QUALITY_ISSUE', 'OTHER'];
const RETURN_WINDOW_MS = 15 * 24 * 60 * 60 * 1000;

const WINDOW_MESSAGES = {
  NOT_DELIVERED: 'This order has not been delivered yet',
  OUTSIDE_RETURN_WINDOW: 'The 15-day return window for this order has ended',
};

const validationError = (message) => new ApiError(422, 'VALIDATION_ERROR', message);
const iso = (date) => (date ? date.toISOString() : null);

function parseReturnRequest(body) {
  if (!isPlainObject(body)) throw validationError('Body must be a JSON object');

  const orderId = toId(body.order_id);
  if (!orderId) throw validationError('order_id must be a positive integer');
  if (body.type !== 'RETURN') throw validationError('type must be RETURN');
  if (!REASONS.includes(body.reason)) throw validationError(`reason must be one of ${REASONS.join(', ')}`);

  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
    throw validationError('items must be a non-empty array');
  }
  // Repeated lines are summed, so splitting can't bypass the returnable limit.
  const quantities = new Map();
  for (const item of body.items) {
    const lineItemId = isPlainObject(item) ? toId(item.line_item_id) : null;
    if (!lineItemId) throw validationError('each item needs a valid line_item_id');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      throw validationError('each item quantity must be a whole number of at least 1');
    }
    quantities.set(lineItemId, (quantities.get(lineItemId) || 0) + item.quantity);
  }

  const note = body.note ?? null;
  if (note !== null && (typeof note !== 'string' || note.length > 1000)) {
    throw validationError('note must be text of at most 1000 characters');
  }

  return {
    orderId,
    reason: body.reason,
    note: note && note.trim() ? note.trim() : null,
    items: [...quantities].map(([lineItemId, quantity]) => ({ lineItemId, quantity })),
  };
}

function returnWindowProblem(deliveredAt, now = new Date()) {
  if (!deliveredAt) return 'NOT_DELIVERED';
  if (now.getTime() - deliveredAt.getTime() > RETURN_WINDOW_MS) return 'OUTSIDE_RETURN_WINDOW';
  return null;
}

function returnWindowEndsAt(deliveredAt) {
  return deliveredAt ? new Date(deliveredAt.getTime() + RETURN_WINDOW_MS) : null;
}

async function loadOrderLines(db, orderIds) {
  if (orderIds.length === 0) return [];
  const { rows } = await db.query(
    `SELECT ol.*,
            COALESCE(SUM(ti.quantity) FILTER (WHERE t.status <> 'REJECTED'), 0) AS units_in_tickets
     FROM order_lines ol
     LEFT JOIN ticket_items ti ON ti.line_item_id = ol.id
     LEFT JOIN tickets t ON t.id = ti.ticket_id
     WHERE ol.order_id = ANY($1::bigint[])
     GROUP BY ol.id
     ORDER BY ol.order_id, ol.id`,
    [orderIds]
  );
  return rows.map((row) => ({
    ...row,
    returnable_quantity: Math.max(0, row.quantity - row.units_in_tickets),
  }));
}

async function prepareReturn(db, phone, request) {
  const { rows } = await db.query('SELECT * FROM orders WHERE id = $1 AND phone = $2', [
    request.orderId,
    phone,
  ]);
  const order = rows[0];
  // Someone else's order gets the same 404, so its existence isn't revealed.
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');

  const lines = new Map((await loadOrderLines(db, [order.id])).map((line) => [line.id, line]));
  for (const item of request.items) {
    if (!lines.has(item.lineItemId)) {
      throw validationError(`line_item_id ${item.lineItemId} is not part of this order`);
    }
  }

  const problem = returnWindowProblem(order.delivered_at);
  if (problem) throw new ApiError(422, problem, WINDOW_MESSAGES[problem]);

  for (const item of request.items) {
    const line = lines.get(item.lineItemId);
    if (item.quantity > line.returnable_quantity) {
      throw new ApiError(
        422,
        'QUANTITY_EXCEEDS_RETURNABLE',
        `Only ${line.returnable_quantity} unit(s) of ${line.title || line.sku || 'this item'} can be returned`
      );
    }
  }

  const refund = calculateRefund(
    request.items.map((item) => {
      const line = lines.get(item.lineItemId);
      return {
        line: {
          id: line.id,
          quantity: line.quantity,
          pricePaise: line.price_paise,
          totalDiscountPaise: line.total_discount_paise,
          productType: line.product_type,
        },
        units: item.quantity,
      };
    }),
    order.province_code
  );

  return { order, refund };
}

function serializeTicket(ticket, items, events) {
  return {
    id: ticket.id,
    order_id: ticket.order_id,
    order_name: ticket.order_name,
    customer_phone: ticket.customer_phone,
    type: ticket.type,
    reason: ticket.reason,
    note: ticket.note,
    status: ticket.status,
    items: items.map((i) => ({
      line_item_id: i.line_item_id,
      quantity: i.quantity,
      sku: i.sku,
      title: i.title,
    })),
    refund: {
      amount_paise: ticket.refund_amount_paise,
      lines: items.map((i) => ({
        line_item_id: i.line_item_id,
        quantity: i.quantity,
        amount_paise: i.amount_paise,
        gst_rate: i.gst_rate,
        taxable_paise: i.taxable_paise,
        cgst_paise: i.cgst_paise,
        sgst_paise: i.sgst_paise,
        igst_paise: i.igst_paise,
      })),
    },
    refund_id: ticket.refund_id,
    created_at: iso(ticket.created_at),
    updated_at: iso(ticket.updated_at),
    history: events.map((e) => ({
      from_status: e.from_status,
      to_status: e.to_status,
      note: e.note,
      at: iso(e.created_at),
    })),
  };
}

async function loadTickets(db, ids) {
  if (ids.length === 0) return [];
  const [tickets, items, events] = await Promise.all([
    db.query(
      `SELECT t.*, o.name AS order_name FROM tickets t
       JOIN orders o ON o.id = t.order_id
       WHERE t.id = ANY($1::bigint[])`,
      [ids]
    ),
    db.query(
      `SELECT ti.*, ol.sku, ol.title FROM ticket_items ti
       JOIN order_lines ol ON ol.id = ti.line_item_id
       WHERE ti.ticket_id = ANY($1::bigint[])
       ORDER BY ti.line_item_id`,
      [ids]
    ),
    db.query('SELECT * FROM ticket_events WHERE ticket_id = ANY($1::bigint[]) ORDER BY id', [ids]),
  ]);

  const byTicket = (rows) => {
    const map = new Map();
    for (const row of rows) {
      if (!map.has(row.ticket_id)) map.set(row.ticket_id, []);
      map.get(row.ticket_id).push(row);
    }
    return map;
  };
  const itemsByTicket = byTicket(items.rows);
  const eventsByTicket = byTicket(events.rows);
  const ticketsById = new Map(tickets.rows.map((t) => [t.id, t]));

  return ids
    .filter((id) => ticketsById.has(id))
    .map((id) =>
      serializeTicket(ticketsById.get(id), itemsByTicket.get(id) || [], eventsByTicket.get(id) || [])
    );
}

module.exports = {
  parseReturnRequest,
  prepareReturn,
  loadOrderLines,
  loadTickets,
  returnWindowProblem,
  returnWindowEndsAt,
  iso,
};
