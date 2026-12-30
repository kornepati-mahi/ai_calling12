/**
 * MySQL Database Client (mysql2/promise)
 * Connects to the configured MySQL / MariaDB database (e.g. XAMPP ai_calling_platform).
 */
const mysql = require('mysql2/promise');
const config = require('./env');

let pool;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.user,
      password: config.mysql.password,
      database: config.mysql.database,
      waitForConnections: true,
      connectionLimit: 20,
      queueLimit: 0,
      charset: 'utf8mb4',
      timezone: 'local',
      connectTimeout: 10000,
    });
  }
  return pool;
}

function sanitizeParams(params = []) {
  if (!Array.isArray(params)) return [];
  return params.map((p) => (p === undefined ? null : p));
}

function isDuplicateKeyError(err) {
  return err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062;
}

function isConnectionError(err) {
  const codes = [
    'ECONNREFUSED',
    'PROTOCOL_CONNECTION_LOST',
    'ETIMEDOUT',
    'ENOTFOUND',
    'EHOSTUNREACH',
    'ECONNRESET',
    'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  ];
  if (codes.includes(err?.code)) return true;
  if (Array.isArray(err?.errors)) return err.errors.some((e) => codes.includes(e?.code));
  return false;
}

function asConflictError(err) {
  if (!isDuplicateKeyError(err)) return err;
  const conflict = new Error(
    'This record already exists. Duplicate values are not allowed for this field.'
  );
  conflict.code = 'DUPLICATE_ENTRY';
  conflict.status = 409;
  conflict.cause = err;
  return conflict;
}

function handleQueryError(err) {
  if (isDuplicateKeyError(err)) throw asConflictError(err);
  if (!isConnectionError(err)) throw err;
  console.error(`[db] Cannot reach MySQL (${config.mysql.host}:${config.mysql.port}): ${err.code || err.message}`);
  const e = new Error('Database unavailable. Cannot reach MySQL.');
  e.code = 'DB_UNAVAILABLE';
  e.status = 503;
  throw e;
}

async function query(sql, params = []) {
  const sanitized = sanitizeParams(params);
  try {
    const [rows] = await getPool().query(sql, sanitized);
    return rows;
  } catch (err) {
    if (isConnectionError(err)) {
      try {
        const [rows] = await getPool().query(sql, sanitized);
        return rows;
      } catch (retryErr) {
        handleQueryError(retryErr);
      }
    }
    handleQueryError(err);
  }
}

async function queryAll(sql, params = []) {
  return query(sql, params);
}

async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return Array.isArray(rows) ? (rows[0] || null) : null;
}

async function insert(sql, params = []) {
  const sanitized = sanitizeParams(params);
  try {
    const [result] = await getPool().query(sql, sanitized);
    return {
      insertId: result?.insertId ? Number(result.insertId) : 0,
      affectedRows: result?.affectedRows ?? 0,
    };
  } catch (err) {
    if (isConnectionError(err)) {
      try {
        const [result] = await getPool().query(sql, sanitized);
        return {
          insertId: result?.insertId ? Number(result.insertId) : 0,
          affectedRows: result?.affectedRows ?? 0,
        };
      } catch (retryErr) {
        handleQueryError(retryErr);
      }
    }
    handleQueryError(err);
  }
}

async function upsert(sql, params = []) {
  const result = await insert(sql, params);
  return { ...result, created: result.affectedRows === 1 };
}

async function update(sql, params = []) {
  const sanitized = sanitizeParams(params);
  try {
    const [result] = await getPool().query(sql, sanitized);
    return {
      affectedRows: result?.affectedRows ?? 0,
      changedRows: result?.changedRows ?? result?.affectedRows ?? 0,
    };
  } catch (err) {
    if (isConnectionError(err)) {
      try {
        const [result] = await getPool().query(sql, sanitized);
        return {
          affectedRows: result?.affectedRows ?? 0,
          changedRows: result?.changedRows ?? result?.affectedRows ?? 0,
        };
      } catch (retryErr) {
        handleQueryError(retryErr);
      }
    }
    handleQueryError(err);
  }
}

async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();

    const tx = {
      query: async (sql, params = []) => {
        const [rows] = await conn.query(sql, sanitizeParams(params));
        return rows;
      },
      execute: async (sql, params = []) => {
        return conn.execute(sql, sanitizeParams(params));
      },
    };

    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function testConnection() {
  const conn = await getPool().getConnection();
  try {
    await conn.query('SELECT 1');
  } finally {
    conn.release();
  }
}

module.exports = {
  getPool,
  query,
  queryAll,
  queryOne,
  insert,
  upsert,
  update,
  withTransaction,
  testConnection,
  isDuplicateKeyError,
};
