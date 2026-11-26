'use strict';

const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const { verifyWhoopSignature } = require('./server');

const secret = 'whoop-guide-client-secret';
const timestamp = '1761480000000';
const body =
  '{"user_id":456,"id":"550e8400-e29b-41d4-a716-446655440000","type":"sleep.updated","trace_id":"e369c784-5100-49e8-8098-75d35c47b31b"}';
const expectedSignature = 'hI25LQ0r3G/BllwL0dsAszj9VL02H9ZLQ63FMGqs7y0=';

const computed = crypto
  .createHmac('sha256', secret)
  .update(timestamp)
  .update(body)
  .digest('base64');

assert.strictEqual(computed, expectedSignature, 'local HMAC should match published test vector');
assert.strictEqual(
  verifyWhoopSignature(Buffer.from(body), expectedSignature, timestamp, secret),
  true,
  'valid signature should verify'
);
assert.strictEqual(
  verifyWhoopSignature(Buffer.from(body), 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', timestamp, secret),
  false,
  'wrong signature should fail'
);
assert.strictEqual(
  verifyWhoopSignature(Buffer.from(body), expectedSignature, '0', secret),
  false,
  'wrong timestamp should fail'
);
assert.strictEqual(
  verifyWhoopSignature(Buffer.from('{}'), expectedSignature, timestamp, secret),
  false,
  'wrong body should fail'
);
assert.strictEqual(
  verifyWhoopSignature(Buffer.from(body), expectedSignature, timestamp, ''),
  false,
  'missing secret should fail'
);

console.log('signature tests passed');
