/**
 * Count a number up or down in place. The text only ever passes through values
 * between two real data points; it settles on the real value.
 */
const running = new WeakMap();

export function tweenNumber(el, from, to, format, ms = 600) {
  cancelAnimationFrame(running.get(el));
  if (from === null || from === undefined || !Number.isFinite(from) || from === to) {
    el.textContent = format(to);
    return;
  }
  const start = performance.now();
  const frame = (now) => {
    const t = Math.min(1, (now - start) / ms);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = format(from + (to - from) * eased);
    if (t < 1) running.set(el, requestAnimationFrame(frame));
  };
  running.set(el, requestAnimationFrame(frame));
}

/**
 * Tween every element under `root` that carries data-key / data-value, starting from
 * the values recorded on the previous render. Returns the new record.
 * @param formats Map<key, (n)=>string>
 */
export function tweenAll(root, previous, formats) {
  const next = new Map();
  for (const el of root.querySelectorAll('[data-key][data-value]')) {
    const key = el.dataset.key;
    const value = Number(el.dataset.value);
    next.set(key, value);
    tweenNumber(el, previous.get(key), value, formats.get(key));
  }
  return next;
}
