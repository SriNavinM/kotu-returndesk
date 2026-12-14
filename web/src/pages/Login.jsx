import { useState } from 'react';
import { api, setToken } from '../api';
import { ErrorBox } from '../components';

export default function Login({ onLogin }) {
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e, action) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const sendOtp = (e) =>
    submit(e, async () => {
      await api('/auth/otp/request', { method: 'POST', body: { phone } });
      setOtp('');
      setStep('otp');
    });

  const verifyOtp = (e) =>
    submit(e, async () => {
      const { token } = await api('/auth/otp/verify', { method: 'POST', body: { phone, otp } });
      setToken(token);
      onLogin();
    });

  return (
    <main className="page login">
      <div className="login-head">
        <span className="brand big">KOTU</span>
        <h1>Returns</h1>
        <p className="muted">Return school uniform items from your online orders.</p>
      </div>

      {step === 'phone' ? (
        <form className="card" onSubmit={sendOtp} noValidate>
          <label htmlFor="phone">Mobile number used for your order</label>
          <div className="phone-input">
            <span>+91</span>
            <input
              id="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <ErrorBox error={error} />
          <button className="btn" type="submit" disabled={busy || phone.trim().length < 10}>
            {busy ? 'Sending…' : 'Send OTP'}
          </button>
        </form>
      ) : (
        <form className="card" onSubmit={verifyOtp} noValidate>
          <label htmlFor="otp">Enter the 6-digit code sent to +91 {phone}</label>
          <input
            id="otp"
            className="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
          <ErrorBox error={error} />
          <button className="btn" type="submit" disabled={busy || otp.length !== 6}>
            {busy ? 'Verifying…' : 'Verify and continue'}
          </button>
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setStep('phone');
              setError(null);
            }}
            disabled={busy}
          >
            Change number
          </button>
        </form>
      )}
    </main>
  );
}
