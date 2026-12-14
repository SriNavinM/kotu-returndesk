const HIGH_RATE_THRESHOLD_PAISE = 250000n; // ₹2,500 per unit
const WAREHOUSE_STATE = 'HR';

// a / b, rounded half up
const roundHalfUp = (a, b) => (2n * a + b) / (2n * b);

function refundForLine(line, units, provinceCode) {
  const quantity = BigInt(line.quantity);
  const linePaid = BigInt(line.pricePaise) * quantity - BigInt(line.totalDiscountPaise);
  const amount = roundHalfUp(linePaid * BigInt(units), quantity);

  const isBelt = String(line.productType || '').toUpperCase() === 'BELT';
  const rate = isBelt || linePaid > HIGH_RATE_THRESHOLD_PAISE * quantity ? 18 : 5;

  const taxable = roundHalfUp(amount * 100n, BigInt(100 + rate));
  const tax = amount - taxable;

  const intraState = String(provinceCode || '').toUpperCase() === WAREHOUSE_STATE;
  const cgst = intraState ? tax / 2n : 0n; // BigInt division rounds down
  const sgst = intraState ? tax - cgst : 0n;
  const igst = intraState ? 0n : tax;

  return {
    line_item_id: line.id,
    quantity: units,
    amount_paise: Number(amount),
    gst_rate: rate,
    taxable_paise: Number(taxable),
    cgst_paise: Number(cgst),
    sgst_paise: Number(sgst),
    igst_paise: Number(igst),
  };
}

function calculateRefund(items, provinceCode) {
  const lines = items.map(({ line, units }) => refundForLine(line, units, provinceCode));
  const amount = lines.reduce((sum, l) => sum + l.amount_paise, 0);
  return { amount_paise: amount, lines };
}

module.exports = { calculateRefund, refundForLine };
