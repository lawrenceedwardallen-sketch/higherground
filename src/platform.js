export function vibrate(milliseconds = 6) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(milliseconds);
  } catch {
    // Browser and app wrappers can decline haptics.
  }
}
