-- Money is integer paise (BIGINT). Shopify ids exceed INT, so order and line ids are BIGINT.

CREATE TABLE staff_users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('SUPPORT', 'WAREHOUSE', 'ADMIN')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id                  BIGINT PRIMARY KEY,
  name                TEXT NOT NULL,
  phone               TEXT NOT NULL,
  email               TEXT,
  shopify_created_at  TIMESTAMPTZ,
  delivered_at        TIMESTAMPTZ,
  razorpay_payment_id TEXT,
  province_code       TEXT NOT NULL,
  city                TEXT,
  zip                 TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX orders_phone_idx ON orders (phone);

CREATE TABLE order_lines (
  id                   BIGINT PRIMARY KEY,
  order_id             BIGINT NOT NULL REFERENCES orders (id),
  sku                  TEXT,
  title                TEXT,
  product_type         TEXT,
  quantity             INT NOT NULL CHECK (quantity > 0),
  price_paise          BIGINT NOT NULL CHECK (price_paise >= 0),
  total_discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (total_discount_paise >= 0)
);
CREATE INDEX order_lines_order_idx ON order_lines (order_id);

CREATE TABLE webhook_deliveries (
  webhook_id  TEXT PRIMARY KEY,
  order_id    BIGINT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE otp_codes (
  id          BIGSERIAL PRIMARY KEY,
  phone       TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  attempts    INT NOT NULL DEFAULT 0,
  consumed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX otp_codes_phone_idx ON otp_codes (phone, created_at DESC);

CREATE TABLE tickets (
  id                  BIGSERIAL PRIMARY KEY,
  order_id            BIGINT NOT NULL REFERENCES orders (id),
  customer_phone      TEXT NOT NULL,
  type                TEXT NOT NULL CHECK (type IN ('RETURN')),
  reason              TEXT NOT NULL CHECK (reason IN ('WRONG_SIZE', 'DEFECTIVE', 'QUALITY_ISSUE', 'OTHER')),
  note                TEXT,
  status              TEXT NOT NULL DEFAULT 'LODGED'
                      CHECK (status IN ('LODGED', 'WAREHOUSE_PENDING', 'TO_BE_REFUNDED', 'CLOSED', 'REJECTED')),
  refund_amount_paise BIGINT NOT NULL CHECK (refund_amount_paise >= 0),
  refund_id           TEXT,
  refund_lock_key     TEXT, -- set while a Razorpay call is in flight, so only one refund can run
  refunded_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tickets_order_idx ON tickets (order_id);
CREATE INDEX tickets_phone_idx ON tickets (customer_phone);
CREATE INDEX tickets_newest_idx ON tickets (created_at DESC, id DESC);

CREATE TABLE ticket_items (
  ticket_id     BIGINT NOT NULL REFERENCES tickets (id),
  line_item_id  BIGINT NOT NULL REFERENCES order_lines (id),
  quantity      INT NOT NULL CHECK (quantity > 0),
  amount_paise  BIGINT NOT NULL,
  gst_rate      INT NOT NULL CHECK (gst_rate IN (5, 18)),
  taxable_paise BIGINT NOT NULL,
  cgst_paise    BIGINT NOT NULL,
  sgst_paise    BIGINT NOT NULL,
  igst_paise    BIGINT NOT NULL,
  PRIMARY KEY (ticket_id, line_item_id)
);
CREATE INDEX ticket_items_line_idx ON ticket_items (line_item_id);

CREATE TABLE ticket_events (
  id          BIGSERIAL PRIMARY KEY,
  ticket_id   BIGINT NOT NULL REFERENCES tickets (id),
  from_status TEXT,
  to_status   TEXT NOT NULL,
  actor       TEXT NOT NULL,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ticket_events_ticket_idx ON ticket_events (ticket_id, id);

CREATE TABLE ticket_idempotency (
  customer_phone TEXT NOT NULL,
  idem_key       TEXT NOT NULL,
  ticket_id      BIGINT NOT NULL REFERENCES tickets (id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_phone, idem_key)
);

CREATE TABLE refund_idempotency (
  ticket_id   BIGINT NOT NULL REFERENCES tickets (id),
  idem_key    TEXT NOT NULL,
  status_code INT NOT NULL,
  response    JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (ticket_id, idem_key)
);
