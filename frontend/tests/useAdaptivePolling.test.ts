import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAdaptivePolling } from '../src/hooks/useAdaptivePolling';

describe('useAdaptivePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(window, 'setTimeout');
    vi.spyOn(window, 'clearTimeout');
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('polls at the interval initially', async () => {
    const callback = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAdaptivePolling(callback, 5000));

    expect(result.current.status).toBe('connected');
    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('handles exponential backoff on error', async () => {
    const callback = vi.fn().mockRejectedValue(new Error('Network Error'));
    const { result } = renderHook(() => useAdaptivePolling(callback, 2000));

    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.status).toBe('reconnecting');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000); // 2000 * 1.5
    });

    expect(callback).toHaveBeenCalledTimes(2);

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4500); // 3000 * 1.5
    });

    expect(callback).toHaveBeenCalledTimes(3);
  });

  it('forces fetch and resets timer when triggered manually', async () => {
    const callback = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAdaptivePolling(callback, 5000));

    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
      result.current.forceFetch();
    });

    expect(callback).toHaveBeenCalledTimes(2);
    
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(callback).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(callback).toHaveBeenCalledTimes(3);
  });
});
