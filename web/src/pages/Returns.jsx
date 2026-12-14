import { api } from '../api';
import { ErrorBox, Header, Loading, StatusBadge, useLoad } from '../components';
import { formatDate, rupees } from '../format';
import { navigate } from '../router';

export default function Returns() {
  const { loading, error, data, reload } = useLoad(() => api('/me/tickets'));

  return (
    <>
      <Header title="My returns" back="/orders" />
      <main className="page">
        {loading && <Loading text="Loading your returns…" />}
        <ErrorBox error={error} onRetry={reload} />
        {data && data.items.length === 0 && <p className="empty">You haven’t requested any returns yet.</p>}

        {data?.items.map((ticket) => (
          <button className="card card-link" key={ticket.id} onClick={() => navigate(`/returns/${ticket.id}`)}>
            <div className="row">
              <strong>{ticket.order_name}</strong>
              <StatusBadge status={ticket.status} />
            </div>
            <div className="row muted small">
              <span>
                Return #{ticket.id} · {formatDate(ticket.created_at)}
              </span>
              <span>{rupees(ticket.refund.amount_paise)}</span>
            </div>
          </button>
        ))}
      </main>
    </>
  );
}
