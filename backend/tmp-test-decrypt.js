const CryptoJS = require('crypto-js');
const SECRET_KEY = 'test-secret';

function base64UrlEncode(value) {
  const base64 = typeof value === 'string' ? value : Buffer.from(value).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value) {
  const padding = '==='.slice((value.length + 3) % 4);
  const decoded = value.replace(/-/g, '+').replace(/_/g, '/') + padding;
  return Buffer.from(decoded, 'base64').toString('utf-8');
}

function encryptPayload(payload) {
  const text = JSON.stringify(payload);
  const encrypted = CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
  return base64UrlEncode(encrypted);
}

function decryptPayload(cipherBase) {
  const encrypted = base64UrlDecode(cipherBase);
  const bytes = CryptoJS.AES.decrypt(encrypted, SECRET_KEY);
  const decrypted = bytes.toString(CryptoJS.enc.Utf8);
  return decrypted;
}

const payload = { a: 1 };
const token = encryptPayload(payload);
console.log('token', token);
try {
  const decrypted = decryptPayload(token);
  console.log('decrypted', decrypted);
} catch (error) {
  console.error('error', error.message);
}
