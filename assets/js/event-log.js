/** Consola acotada con redacción de datos sensibles. */

import { LIMITS } from './config.js';

const SENSITIVE_KEYS = /^(token|access_token|refresh_token|id_ejecucion|device_token|password|authorization|jwt|secret|api[_-]?key)/i;
const BEARER = /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi;
const TOKEN_QUERY = /([?&](?:token|device_token)=)[^&\s]+/gi;

export function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function redact(value) {
  let text = typeof value === 'string' ? value : JSON.stringify(value);
  if (typeof text !== 'string') return '[no serializable]';
  text = text.replace(BEARER, 'Bearer [REDACTADO]');
  text = text.replace(TOKEN_QUERY, '$1[REDACTADO]');
  return text;
}

export function sanitizeObject(value, depth = 0) {
  if (depth > 6) return '[profundidad máxima]';
  if (value === null || typeof value !== 'object') return redact(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitizeObject(v, depth + 1));
  const output = {};
  for (const [key, item] of Object.entries(value)) {
    output[key] = SENSITIVE_KEYS.test(key) ? '[REDACTADO]' : sanitizeObject(item, depth + 1);
  }
  return output;
}

export class EventLog {
  constructor({ size = LIMITS.eventLogSize, clock = () => Date.now() } = {}) {
    this.size = size;
    this.clock = clock;
    this.entries = [];
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  add(level, message, details = undefined, origin = 'local') {
    const entry = Object.freeze({
      at: this.clock(),
      level: String(level),
      message: redact(message),
      details: details === undefined ? null : sanitizeObject(details),
      origin: String(origin),
    });
    this.entries.push(entry);
    while (this.entries.length > this.size) this.entries.shift();
    for (const listener of this.listeners) listener(entry);
    return entry;
  }

  clear() {
    this.entries = [];
    for (const listener of this.listeners) listener(null);
  }

  list() {
    return [...this.entries];
  }
}
