import { useCallback, useEffect, useState } from 'react';
import { clearToken } from './api';
import { navigate } from './router';
import { STATUS, rupees } from './format';

export function useLoad(load) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const run = useCallback(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    load()
      .then((data) => active && setState({ loading: false, error: null, data }))
      .catch((error) => active && setState({ loading: false, error, data: null }));
    return () => {
      active = false;
    };
  }, []);
  useEffect(run, [run]);
  return { ...state, reload: run };
}

export function Header({ title, back }) {
  return (
    <header className="topbar">
      {back ? (
        <button className="icon-btn" onClick={() => navigate(back)} aria-label="Back">
          ←
        </button>
      ) : (
        <span className="brand">KOTU</span>
      )}
      <h1>{title}</h1>
      <button
        className="link-btn"
        onClick={() => {
          clearToken();
          navigate('/');
        }}
      >
        Log out
      </button>
    </header>
  );
}

export function Loading({ text = 'Loading…' }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
      {text}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="alert" role="alert">
      <p>{error.message}</p>
      {onRetry && (
        <button className="btn btn-small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function StatusBadge({ status }) {
  const s = STATUS[status] ?? { label: status, tone: 'info' };
  return <span className={`badge badge-${s.tone}`}>{s.label}</span>;
}

export function RefundBreakdown({ refund, titles }) {
  return (
    <section className="card">
      <h2>Refund breakdown</h2>
      {refund.lines.map((line) => (
        <div className="refund-line" key={line.line_item_id}>
          <div className="row strong">
            <span>
              {titles[line.line_item_id] ?? `Item ${line.line_item_id}`} × {line.quantity}
            </span>
            <span>{rupees(line.amount_paise)}</span>
          </div>
          <dl className="tax">
            <div>
              <dt>Taxable value</dt>
              <dd>{rupees(line.taxable_paise)}</dd>
            </div>
            {line.igst_paise > 0 ? (
              <div>
                <dt>IGST ({line.gst_rate}%)</dt>
                <dd>{rupees(line.igst_paise)}</dd>
              </div>
            ) : (
              <>
                <div>
                  <dt>CGST ({line.gst_rate / 2}%)</dt>
                  <dd>{rupees(line.cgst_paise)}</dd>
                </div>
                <div>
                  <dt>SGST ({line.gst_rate / 2}%)</dt>
                  <dd>{rupees(line.sgst_paise)}</dd>
                </div>
              </>
            )}
          </dl>
        </div>
      ))}
      <div className="row total">
        <span>Total refund</span>
        <span>{rupees(refund.amount_paise)}</span>
      </div>
      <p className="muted small">Prices include GST. Shipping charges are not refunded.</p>
    </section>
  );
}
