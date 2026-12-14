const crypto = require('crypto');

function isValidShopifySignature(rawBody, signatureHeader, secret) {
  if (!secret || typeof signatureHeader !== 'string' || signatureHeader.length === 0) {
    return false;
  }
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(rawBody).digest('base64'));
  const received = Buffer.from(signatureHeader.trim());

  // Constant-time comparison, so the signature can't be guessed byte by byte from response times.
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

module.exports = { isValidShopifySignature };
