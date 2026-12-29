// Keeps the screen on while somebody cooks. Where the phone cannot, nothing happens.
let wanted = false;
let lock = null;
let asking = false;

async function acquire() {
  if (!wanted || lock || asking || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  asking = true;
  try {
    const held = await navigator.wakeLock.request('screen');
    held.addEventListener('release', () => { if (lock === held) lock = null; });
    lock = held;
    if (!wanted) release();
  } catch {
    // Refused, for example with a low battery: the screen may go off then.
  }
  asking = false;
}

function release() {
  lock?.release().catch(() => {});
  lock = null;
}

// The phone takes the lock away when the app is left.
document.addEventListener('visibilitychange', acquire);

export function keepAwake(on) {
  wanted = on;
  if (on) acquire();
  else release();
}
