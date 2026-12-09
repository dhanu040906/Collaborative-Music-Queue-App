/**
 * cache.js — tiny key/value + hash store backed by Redis.
 *
 * If REDIS_URL is empty or Redis is unreachable, it falls back to an in-memory
 * store so the app still works in development. The in-memory store is per
 * process: it's lost on restart and not shared between servers.
 */
const Redis = require('ioredis');
const config = require('../config');

let redis = null;
let redisReady = false;

if (config.redisUrl) {
  redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, lazyConnect: false });
  redis.on('ready', () => { redisReady = true; console.log('🟥 Redis connected'); });
  redis.on('end', () => { redisReady = false; });
  redis.on('error', (err) => {
    if (redisReady) console.warn('⚠️  Redis error, using in-memory fallback:', err.message);
    redisReady = false;
  });
} else {
  console.warn('⚠️  REDIS_URL not set: using in-memory cache/presence (fine for one dev server).');
}

// ─── In-memory fallback ──────────────────────────────────────────────────────
const mem = new Map(); // key -> { value, expiresAt }
function memGet(key) {
  const e = mem.get(key);
  if (!e) return undefined;
  if (e.expiresAt && e.expiresAt < Date.now()) { mem.delete(key); return undefined; }
  return e.value;
}
function memSet(key, value, ttlSec) {
  mem.set(key, { value, expiresAt: ttlSec ? Date.now() + ttlSec * 1000 : null });
}
function memHash(key) {
  let h = memGet(key);
  if (!h) { h = {}; memSet(key, h); }
  return h;
}

const useRedis = () => redis && redisReady;

// ─── Public API ──────────────────────────────────────────────────────────────

/** Get a JSON value (or null). */
async function cacheGet(key) {
  if (useRedis()) {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  }
  return memGet(key) ?? null;
}

/** Store a JSON value with a TTL in seconds. */
async function cacheSet(key, value, ttlSec) {
  if (useRedis()) return redis.set(key, JSON.stringify(value), 'EX', ttlSec);
  memSet(key, value, ttlSec);
}

async function hincrby(key, field, by) {
  if (useRedis()) return redis.hincrby(key, field, by);
  const h = memHash(key);
  h[field] = (Number(h[field]) || 0) + by;
  return h[field];
}

async function hset(key, field, value) {
  if (useRedis()) return redis.hset(key, field, value);
  memHash(key)[field] = value;
}

async function hdel(key, field) {
  if (useRedis()) return redis.hdel(key, field);
  delete memHash(key)[field];
}

async function hgetall(key) {
  if (useRedis()) return redis.hgetall(key);
  return { ...(memGet(key) || {}) };
}

async function expire(key, ttlSec) {
  if (useRedis()) return redis.expire(key, ttlSec);
  const e = mem.get(key);
  if (e) e.expiresAt = Date.now() + ttlSec * 1000;
}

async function del(...keys) {
  if (useRedis()) return redis.del(...keys);
  keys.forEach((k) => mem.delete(k));
}

/** Delete every key matching a glob pattern (Redis only; memory starts empty anyway). */
async function delPattern(pattern) {
  if (!useRedis()) return;
  let cursor = '0';
  do {
    const [next, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
    if (keys.length) await redis.del(...keys);
    cursor = next;
  } while (cursor !== '0');
}

/** Resolves once Redis is ready (or immediately if it isn't configured / fails to connect in 3s). */
function ready() {
  if (!redis || redisReady) return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(resolve, 3000);
    redis.once('ready', () => { clearTimeout(t); resolve(); });
  });
}

module.exports = { cacheGet, cacheSet, hincrby, hset, hdel, hgetall, expire, del, delPattern, ready };
