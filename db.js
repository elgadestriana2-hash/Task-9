const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

function parseBoolean(value, fallback = false) {
  if (value === undefined) return fallback;
  return ['true', '1', 'yes'].includes(String(value).toLowerCase());
}

function createPool(database = process.env.DB_NAME) {
  const sslEnabled = parseBoolean(process.env.DB_SSL, false);
  const rejectUnauthorized = parseBoolean(
    process.env.DB_SSL_REJECT_UNAUTHORIZED,
    true
  );

  return mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database,
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
    queueLimit: 0,
    decimalNumbers: true,
    timezone: 'Z',
    ssl: sslEnabled
      ? {
          rejectUnauthorized
        }
      : undefined
  });
}

const pool = createPool();

module.exports = {
  pool,
  createPool
};
