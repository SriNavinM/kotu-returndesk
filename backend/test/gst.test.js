const test = require('node:test');
const assert = require('node:assert/strict');
const { refundForLine, calculateRefund } = require('../src/lib/gst');

const line = (overrides = {}) => ({
  id: 1111,
  quantity: 1,
  pricePaise: 129900,
  totalDiscountPaise: 0,
  productType: 'SHIRT',
  ...overrides,
});

test('contract worked example: ₹1,299 shirt to HR splits CGST/SGST', () => {
  assert.deepEqual(refundForLine(line({ quantity: 2 }), 1, 'HR'), {
    line_item_id: 1111,
    quantity: 1,
    amount_paise: 129900,
    gst_rate: 5,
    taxable_paise: 123714,
    cgst_paise: 3093,
    sgst_paise: 3093,
    igst_paise: 0,
  });
});

test('outside Haryana the whole tax is IGST', () => {
  const r = refundForLine(line({ quantity: 2 }), 1, 'DL');
  assert.equal(r.igst_paise, 6186);
  assert.equal(r.cgst_paise, 0);
  assert.equal(r.sgst_paise, 0);
});

test('odd tax in HR: CGST rounds down, SGST takes the extra paisa', () => {
  const r = refundForLine(line({ pricePaise: 100 }), 1, 'HR'); // ₹1 at 5%: taxable 95, tax 5
  assert.equal(r.taxable_paise, 95);
  assert.equal(r.cgst_paise, 2);
  assert.equal(r.sgst_paise, 3);
});

test('discounted unit price of exactly ₹2,500 stays at 5%', () => {
  const r = refundForLine(line({ pricePaise: 270000, totalDiscountPaise: 20000 }), 1, 'DL');
  assert.equal(r.gst_rate, 5);
});

test('discounted unit price above ₹2,500 is 18%', () => {
  assert.equal(refundForLine(line({ pricePaise: 250001 }), 1, 'DL').gst_rate, 18);
  // ₹2,600 x 2 with ₹150 off the line: ₹2,525 per unit
  assert.equal(refundForLine(line({ pricePaise: 260000, quantity: 2, totalDiscountPaise: 15000 }), 1, 'DL').gst_rate, 18);
  // ₹2,600 x 2 with ₹300 off the line: ₹2,450 per unit, so the discount brings it down to 5%
  assert.equal(refundForLine(line({ pricePaise: 260000, quantity: 2, totalDiscountPaise: 30000 }), 1, 'DL').gst_rate, 5);
});

test('a belt is 18% even when cheap', () => {
  const r = refundForLine(line({ pricePaise: 49900, productType: 'BELT' }), 1, 'HR');
  assert.equal(r.gst_rate, 18);
  assert.equal(r.taxable_paise, 42288); // round(49900 * 100 / 118) = round(42288.13)
  assert.equal(r.cgst_paise + r.sgst_paise, 49900 - 42288);
});

test('line discount is spread across units and rounded half up', () => {
  // line paid = 2 x ₹5.00 - ₹0.01 = 999 paise; one unit = 499.5 -> 500
  assert.equal(refundForLine(line({ pricePaise: 500, quantity: 2, totalDiscountPaise: 1 }), 1, 'DL').amount_paise, 500);
  // three units sharing 1000 paise: one unit = 333.33 -> 333
  assert.equal(refundForLine(line({ pricePaise: 400, quantity: 3, totalDiscountPaise: 200 }), 1, 'DL').amount_paise, 333);
});

test('returning every unit refunds exactly what was paid', () => {
  const r = refundForLine(line({ pricePaise: 149900, quantity: 1, totalDiscountPaise: 15000 }), 1, 'DL');
  assert.equal(r.amount_paise, 134900);
});

test('refund total is the sum of its lines', () => {
  const refund = calculateRefund(
    [
      { line: line({ quantity: 2 }), units: 2 },
      { line: line({ id: 2222, pricePaise: 49900, productType: 'BELT' }), units: 1 },
    ],
    'HR'
  );
  assert.equal(refund.lines.length, 2);
  assert.equal(refund.amount_paise, 259800 + 49900);
});
