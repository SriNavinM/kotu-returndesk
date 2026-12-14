import { api } from '../api';
import { ErrorBox, Header, Loading, useLoad } from '../components';
import { INELIGIBLE, formatDate, rupees } from '../format';
import { navigate } from '../router';

export default function Orders() {
  const { loading, error, data, reload } = useLoad(() => api('/me/orders'));

  return (
    <>
      <Header title="My orders" />
      <main className="page">
        <button className="btn btn-secondary" onClick={() => navigate('/returns')}>
          View my returns
        </button>

        {loading && <Loading text="Loading your orders…" />}
        <ErrorBox error={error} onRetry={reload} />

        {data && data.orders.length === 0 && (
          <p className="empty">We couldn’t find any orders for this mobile number.</p>
        )}

        {data?.orders.map((order) => {
          const canReturn = order.lines.some((line) => line.eligible);
          return (
            <section className="card" key={order.order_id}>
              <div className="row">
                <h2>{order.name}</h2>
                <span className="muted small">{formatDate(order.created_at)}</span>
              </div>
              <p className="muted small">
                {order.delivered_at
                  ? `Delivered ${formatDate(order.delivered_at)}`
                  : 'Not delivered yet'}
                {canReturn && ` · Return by ${formatDate(order.return_window_ends_at)}`}
              </p>

              <ul className="lines">
                {order.lines.map((line) => (
                  <li key={line.line_item_id}>
                    <div>
                      <div>{line.title || line.sku}</div>
                      <div className="muted small">
                        Qty {line.quantity} · {rupees(line.unit_price_paise)} each
                      </div>
                    </div>
                    {!line.eligible && (
                      <span className="badge badge-muted">{INELIGIBLE[line.ineligible_reason]}</span>
                    )}
                  </li>
                ))}
              </ul>

              {canReturn && (
                <button className="btn" onClick={() => navigate(`/orders/${order.order_id}/return`)}>
                  Request a return
                </button>
              )}
            </section>
          );
        })}
      </main>
    </>
  );
}
