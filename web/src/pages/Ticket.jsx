import { api } from '../api';
import { ErrorBox, Header, Loading, RefundBreakdown, StatusBadge, useLoad } from '../components';
import { STATUS_STEPS, formatDate, reasonLabel } from '../format';

export default function Ticket({ id }) {
  const { loading, error, data: ticket, reload } = useLoad(() => api(`/tickets/${id}`));

  return (
    <>
      <Header title={`Return #${id}`} back="/returns" />
      <main className="page">
        {loading && !ticket && <Loading />}
        <ErrorBox error={error} onRetry={reload} />
        {ticket && <TicketDetails ticket={ticket} onRefresh={reload} refreshing={loading} />}
      </main>
    </>
  );
}

function TicketDetails({ ticket, onRefresh, refreshing }) {
  const reachedAt = Object.fromEntries(ticket.history.map((h) => [h.to_status, h.at]));
  const rejection = ticket.history.find((h) => h.to_status === 'REJECTED');
  const currentIndex = STATUS_STEPS.findIndex((s) => s.status === ticket.status);
  const titles = Object.fromEntries(ticket.items.map((i) => [i.line_item_id, i.title || i.sku]));

  return (
    <>
      <section className="card">
        <div className="row">
          <h2>{ticket.order_name}</h2>
          <StatusBadge status={ticket.status} />
        </div>
        <p className="muted small">
          {reasonLabel(ticket.reason)} · requested {formatDate(ticket.created_at)}
        </p>

        {rejection ? (
          <div className="alert">
            <p>
              <strong>Your return was not accepted.</strong>
            </p>
            {rejection.note && <p>{rejection.note}</p>}
            <p className="small">The items can be included in a new return request.</p>
          </div>
        ) : (
          <ol className="timeline">
            {STATUS_STEPS.map((step, i) => (
              <li key={step.status} className={i <= currentIndex ? 'done' : ''} aria-current={i === currentIndex ? 'step' : undefined}>
                <div className="row">
                  <strong>{step.title}</strong>
                  <span className="muted small">{formatDate(reachedAt[step.status])}</span>
                </div>
                {i === currentIndex && <p className="small">{step.detail}</p>}
              </li>
            ))}
          </ol>
        )}

        {ticket.refund_id && <p className="small">Refund reference: {ticket.refund_id}</p>}
        <button className="btn btn-secondary btn-small" onClick={onRefresh} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : 'Refresh status'}
        </button>
      </section>

      <RefundBreakdown refund={ticket.refund} titles={titles} />
    </>
  );
}
