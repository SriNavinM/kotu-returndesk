// "1299.99" -> 129999. Parses the text instead of using floats (1299.99 * 100 = 129998.99999999999).
function rupeesToPaise(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = /^(\d{1,12})(?:\.(\d+))?$/.exec(String(value).trim());
  if (!match) return null;

  const [, rupees, fraction = ''] = match;
  if (fraction.length > 2 && !/^0+$/.test(fraction.slice(2))) return null;

  const paise = fraction.slice(0, 2).padEnd(2, '0');
  return Number(rupees) * 100 + Number(paise);
}

module.exports = { rupeesToPaise };
