import { logger } from '../db/connection';

const timers = new Map<string, { timer: NodeJS.Timeout, executeFn: () => Promise<void> }>();

export function scheduleDebounce(poleId: string, delayMs: number, executeFn: () => Promise<void>) {
  // Cancel any existing timer
  cancelDebounce(poleId);

  const timer = setTimeout(async () => {
    try {
      await executeFn();
    } catch (err) {
      logger.error({ err, poleId }, 'Error executing debounced transition');
    } finally {
      timers.delete(poleId);
    }
  }, delayMs);

  timers.set(poleId, { timer, executeFn });
}

export function cancelDebounce(poleId: string) {
  const existing = timers.get(poleId);
  if (existing) {
    clearTimeout(existing.timer);
    timers.delete(poleId);
  }
}

// For testing
export function clearAllDebounces() {
  for (const timer of timers.values()) {
    clearTimeout(timer.timer);
  }
  timers.clear();
}

export async function triggerAllDebounces() {
  const promises = [];
  for (const [poleId, info] of timers.entries()) {
    clearTimeout(info.timer);
    promises.push(info.executeFn());
  }
  timers.clear();
  await Promise.all(promises);
}

