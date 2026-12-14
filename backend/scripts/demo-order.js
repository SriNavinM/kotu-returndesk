// Sends two signed demo orders for 9876543210, like Shopify would. Usage: npm run demo-order
const crypto = require('crypto');

const API_URL = process.env.API_URL || 'http://localhost:8000';
const SECRET = process.env.SHOPIFY_WEBHOOK_SECRET;
if (!SECRET) {
  console.error('SHOPIFY_WEBHOOK_SECRET is not set (copy backend/.env.example to backend/.env)');
  process.exit(1);
}

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

const orders = [
  {
    id: 900000000001,
    name: '#KOTU-DEMO-1',
    phone: '+91 98765 43210',
    email: 'parent@example.com',
    created_at: daysAgo(7),
    delivered_at: daysAgo(3),
    razorpay_payment_id: 'pay_DEMO000000001',
    shipping_address: { province_code: 'HR', city: 'Faridabad', zip: '121002' },
    line_items: [
      { id: 900000000011, sku: 'SNS-SHIRT-WHT-32', title: 'SNS Shirt White - 32', product_type: 'SHIRT', quantity: 2, price: '1299.00', total_discount: '0.00' },
      { id: 900000000012, sku: 'SNS-BLAZER-NVY-38', title: 'SNS Blazer Navy - 38', product_type: 'BLAZER', quantity: 1, price: '3299.00', total_discount: '200.00' },
      { id: 900000000013, sku: 'SNS-BELT-BLK-M', title: 'SNS Belt Black - M', product_type: 'BELT', quantity: 1, price: '499.00', total_discount: '0.00' },
    ],
  },
  {
    id: 900000000002,
    name: '#KOTU-DEMO-2',
    phone: '9876543210',
    email: 'parent@example.com',
    created_at: daysAgo(1),
    delivered_at: null,
    razorpay_payment_id: 'pay_DEMO000000002',
    shipping_address: { province_code: 'DL', city: 'New Delhi', zip: '110017' },
    line_items: [
      { id: 900000000021, sku: 'SNS-TROUSER-GRY-28', title: 'SNS Trouser Grey - 28', product_type: 'TROUSER', quantity: 1, price: '1499.00', total_discount: '150.00' },
    ],
  },
];

async function main() {
  for (const order of orders) {
    const body = JSON.stringify(order);
    const res = await fetch(`${API_URL}/api/webhooks/shopify/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Hmac-Sha256': crypto.createHmac('sha256', SECRET).update(body).digest('base64'),
        'X-Shopify-Webhook-Id': crypto.randomUUID(),
      },
      body,
    });
    console.log(order.name, res.status, await res.text());
  }
  console.log('Log in to the portal with 9876543210 (OTP 123456 when APP_ENV=test).');
}

main().catch((err) => {
  console.error('Could not reach the API:', err.message);
  process.exit(1);
});
