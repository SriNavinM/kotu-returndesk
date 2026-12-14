import { useRef, useState } from 'react';
import { api, newIdempotencyKey } from '../api';
import { ErrorBox, Header, Loading, RefundBreakdown, useLoad } from '../components';
import { REASONS, rupees } from '../format';
import { navigate } from '../router';

export default function NewReturn({ orderId }) {
  const { loading, error, data, reload } = useLoad(() => api('/me/orders'));
  const order = data?.orders.find((o) => o.order_id === orderId);

  const [quantities, setQuantities] = useState({});
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  // Same key on every retry, so the server never creates a second ticket.
  const idempotencyKey = useRef(null);

  if (loading) return <Shell><Loading /></Shell>;
  if (error) return <Shell><ErrorBox error={error} onRetry={reload} /></Shell>;
  if (!order) return <Shell><p className="empty">Order not found.</p></Shell>;

  const eligibleLines = order.lines.filter((line) => line.eligible);
  const titles = Object.fromEntries(order.lines.map((l) => [l.line_item_id, l.title || l.sku]));
  const items = Object.entries(quantities)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ line_item_id: Number(id), quantity: qty }));
  const body = { order_id: order.order_id, type: 'RETURN', reason, items, note: note.trim() || undefined };

  function setQty(line, qty) {
    setQuantities((q) => ({ ...q, [line.line_item_id]: Math.max(0, Math.min(line.returnable_quantity, qty)) }));
  }

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setSubmitError(null);
    try {
      await action();
    } catch (err) {
      setSubmitError(err);
    } finally {
      setBusy(false);
    }
  }

  const review = () =>
    run(async () => {
      const result = await api('/tickets/quote', { method: 'POST', body });
      idempotencyKey.current = newIdempotencyKey();
      setQuote(result.refund);
    });

  const confirm = () =>
    run(async () => {
      const ticket = await api('/tickets', {
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': idempotencyKey.current },
      });
      navigate(`/returns/${ticket.id}`);
    });

  if (quote) {
    return (
      <Shell title="Review your return">
        <RefundBreakdown refund={quote} titles={titles} />
        <section className="card">
          <div className="row">
            <span className="muted">Reason</span>
            <span>{REASONS.find((r) => r.code === reason)?.label}</span>
          </div>
          {note.trim() && <p className="small">“{note.trim()}”</p>}
        </section>
        <ErrorBox error={submitError} />
        <button className="btn" onClick={confirm} disabled={busy}>
          {busy ? 'Submitting…' : `Confirm return · ${rupees(quote.amount_paise)}`}
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => {
            setQuote(null);
            setSubmitError(null);
            idempotencyKey.current = null;
          }}
          disabled={busy}
        >
          Edit
        </button>
      </Shell>
    );
  }

  return (
    <Shell title={`Return from ${order.name}`}>
      <section className="card">
        <h2>Which items?</h2>
        {eligibleLines.length === 0 && <p className="muted">No items in this order can be returned.</p>}
        <ul className="lines">
          {eligibleLines.map((line) => {
            const qty = quantities[line.line_item_id] ?? 0;
            return (
              <li key={line.line_item_id}>
                <div>
                  <div>{line.title || line.sku}</div>
                  <div className="muted small">Up to {line.returnable_quantity} can be returned</div>
                </div>
                <div className="stepper">
                  <button onClick={() => setQty(line, qty - 1)} disabled={qty === 0} aria-label={`Fewer ${line.title}`}>
                    −
                  </button>
                  <span aria-live="polite">{qty}</span>
                  <button
                    onClick={() => setQty(line, qty + 1)}
                    disabled={qty >= line.returnable_quantity}
                    aria-label={`More ${line.title}`}
                  >
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card">
        <label htmlFor="reason">Reason</label>
        <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose a reason</option>
          {REASONS.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
        <label htmlFor="note">Anything else? (optional)</label>
        <textarea id="note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </section>

      <ErrorBox error={submitError} />
      <button className="btn" onClick={review} disabled={busy || items.length === 0 || !reason}>
        {busy ? 'Calculating…' : 'Review refund'}
      </button>
    </Shell>
  );
}

function Shell({ title = 'Request a return', children }) {
  return (
    <>
      <Header title={title} back="/orders" />
      <main className="page">{children}</main>
    </>
  );
}
