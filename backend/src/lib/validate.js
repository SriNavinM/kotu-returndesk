const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const isOptionalString = (v) => v === undefined || v === null || typeof v === 'string';

function toId(value) {
  if (Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d{1,15}$/.test(value) && Number(value) > 0) return Number(value);
  return null;
}

module.exports = { isPlainObject, isOptionalString, toId };
