export function rupees(paise) {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100).toLocaleString('en-IN');
  return `${sign}₹${whole}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const STATUS = {
  LODGED: { label: 'Return requested', tone: 'info' },
  WAREHOUSE_PENDING: { label: 'Approved', tone: 'info' },
  TO_BE_REFUNDED: { label: 'Refund on the way', tone: 'warn' },
  CLOSED: { label: 'Refunded', tone: 'ok' },
  REJECTED: { label: 'Rejected', tone: 'bad' },
};

export const STATUS_STEPS = [
  { status: 'LODGED', title: 'Return requested', detail: 'We have received your request.' },
  { status: 'WAREHOUSE_PENDING', title: 'Approved', detail: 'Our team approved it. The warehouse will check the items.' },
  { status: 'TO_BE_REFUNDED', title: 'Items checked', detail: 'The items passed the check. Your refund is being processed.' },
  { status: 'CLOSED', title: 'Refunded', detail: 'The money has been sent to your original payment method.' },
];

export const REASONS = [
  { code: 'WRONG_SIZE', label: 'Wrong size' },
  { code: 'DEFECTIVE', label: 'Defective' },
  { code: 'QUALITY_ISSUE', label: 'Quality issue' },
  { code: 'OTHER', label: 'Other' },
];

export const reasonLabel = (code) => REASONS.find((r) => r.code === code)?.label ?? code;

export const INELIGIBLE = {
  NOT_DELIVERED: 'Not delivered yet',
  OUTSIDE_RETURN_WINDOW: 'Return window ended',
  FULLY_RETURNED: 'Already returned',
};
