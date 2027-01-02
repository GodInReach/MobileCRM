const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ENV_FILE_PATH = path.resolve(__dirname, '..', '.env');

const ENV_KEYS = [
  'API_BASE_URL',
  'CIPHER_SECRET_KEY',
  'APP_NAME',
  'REMEMBER_ME_DAYS',
];

function parseEnvContent(content) {
  const result = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

function loadEnv() {
  let fileEnv = {};
  if (fs.existsSync(ENV_FILE_PATH)) {
    const content = fs.readFileSync(ENV_FILE_PATH, 'utf8');
    fileEnv = parseEnvContent(content);
  }

  const merged = {};
  for (const key of ENV_KEYS) {
    if (process.env[key] !== undefined) {
      merged[key] = process.env[key];
    } else if (fileEnv[key] !== undefined) {
      merged[key] = fileEnv[key];
    } else {
      merged[key] = '';
    }
  }

  return merged;
}

function getEnvHash() {
  const values = loadEnv();
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(values))
    .digest('hex')
    .slice(0, 12);
}

module.exports = {
  ENV_KEYS,
  loadEnv,
  getEnvHash,
};
