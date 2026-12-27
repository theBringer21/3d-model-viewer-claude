// Small things kept between visits. Storage can be full or blocked, so losing them is fine.
export function recall(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
export function remember(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not worth interrupting for */ }
}
