function normalizeIndianMobile(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const text = String(input).trim();

  if (!/^\+?[\d\s\-().]+$/.test(text)) return null;

  let digits = text.replace(/\D/g, '');

  if (text.startsWith('+')) {
    if (!digits.startsWith('91')) return null;
    digits = digits.slice(2);
  } else if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 14 && digits.startsWith('0091')) {
    digits = digits.slice(4);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

module.exports = { normalizeIndianMobile };
