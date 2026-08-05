import { logger } from '../db/connection';

const timers = new Map<string, NodeJS.Timeout>();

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

  timers.set(poleId, timer);
}

export function cancelDebounce(poleId: string) {
  const existingTimer = timers.get(poleId);
  if (existingTimer) {
    clearTimeout(existingTimer);
    timers.delete(poleId);
  }
}

// For testing
export function clearAllDebounces() {
  for (const timer of timers.values()) {
    clearTimeout(timer);
  }
  timers.clear();
}
