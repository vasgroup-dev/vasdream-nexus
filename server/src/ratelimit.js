// In-memory sliding-window limiter (one process; limits reset on restart).
// consume([{key, max, windowMs}]) checks every rule first and records a hit on all of them only if all pass.
// Refused requests create nothing. Expired keys are pruned every PRUNE_EVERY calls and on an unref'd timer;
// at MAX_KEYS a request that would need a new key is refused instead of letting the map grow.
const MAX_KEYS = 20000;
const PRUNE_EVERY = 500;

export function createLimiter(now = Date.now, { maxKeys = MAX_KEYS } = {}) {
  const hits = new Map(); // key -> {t: number[], windowMs}
  let calls = 0;

  function prune(t) {
    for (const [k, e] of hits) {
      while (e.t.length && e.t[0] <= t - e.windowMs) e.t.shift();
      if (!e.t.length) hits.delete(k);
    }
  }
  const timer = setInterval(() => prune(now()), 60 * 1000);
  timer.unref();

  function count(rule, t) {
    const e = hits.get(rule.key);
    if (!e) return [];
    while (e.t.length && e.t[0] <= t - rule.windowMs) e.t.shift();
    return e.t;
  }

  function consume(rules) {
    const t = now();
    calls += 1;
    if (calls % PRUNE_EVERY === 0) prune(t);
    let wait = 0;
    for (const r of rules) {
      const arr = count(r, t);
      if (arr.length >= r.max) wait = Math.max(wait, Math.ceil((arr[0] + r.windowMs - t) / 1000));
    }
    if (wait > 0) return { ok: false, retryAfter: Math.max(1, wait) };
    const fresh = rules.filter((r) => !hits.has(r.key)).length;
    if (fresh && hits.size + fresh > maxKeys) {
      prune(t);
      if (hits.size + fresh > maxKeys) return { ok: false, retryAfter: 60 };
    }
    for (const r of rules) {
      let e = hits.get(r.key);
      if (!e) { e = { t: [], windowMs: r.windowMs }; hits.set(r.key, e); }
      e.t.push(t);
    }
    return { ok: true };
  }
  return { consume, size: () => hits.size };
}
