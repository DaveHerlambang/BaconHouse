import { useCallback, useEffect, useRef, useState } from 'react';

export interface StepTimer {
  totalSec: number;
  remainingSec: number;
  /** Wall-clock finish time while running, null when paused or finished. */
  endsAt: number | null;
}

export type StepTimers = Record<number, StepTimer>;

/**
 * Recomputes running timers from the wall clock, so a throttled tab or a phone
 * that slept for a while still shows the right time.
 */
export function advanceTimers(
  timers: StepTimers,
  now: number,
): { next: StepTimers; finished: number[] } {
  let next = timers;
  const finished: number[] = [];
  for (const key of Object.keys(timers)) {
    const idx = Number(key);
    const timer = timers[idx];
    if (timer.endsAt === null) continue;
    const remainingSec = Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
    const done = remainingSec === 0;
    if (!done && remainingSec === timer.remainingSec) continue;
    if (next === timers) next = { ...timers };
    next[idx] = { ...timer, remainingSec, endsAt: done ? null : timer.endsAt };
    if (done) finished.push(idx);
  }
  return { next, finished };
}

/** Independent countdown per cooking step; timers keep running while other steps are open. */
export function useStepTimers(onFinish: (stepIdx: number) => void) {
  const [timers, setTimers] = useState<StepTimers>({});
  const timersRef = useRef(timers);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const commit = useCallback((next: StepTimers) => {
    timersRef.current = next;
    setTimers(next);
  }, []);

  const anyRunning = Object.values(timers).some((timer) => timer.endsAt !== null);

  useEffect(() => {
    if (!anyRunning) return;
    const id = setInterval(() => {
      const { next, finished } = advanceTimers(timersRef.current, Date.now());
      if (next !== timersRef.current) commit(next);
      finished.forEach((idx) => onFinishRef.current(idx));
    }, 250);
    return () => clearInterval(id);
  }, [anyRunning, commit]);

  const toggle = useCallback(
    (idx: number, minutes: number) => {
      const now = Date.now();
      // Settle to the wall clock first so pausing keeps the exact time shown
      const current = advanceTimers(timersRef.current, now).next[idx];
      const totalSec = minutes * 60;
      if (current?.endsAt) {
        commit({ ...timersRef.current, [idx]: { ...current, endsAt: null } });
        return;
      }
      const remainingSec = current?.remainingSec || totalSec;
      commit({
        ...timersRef.current,
        [idx]: { totalSec, remainingSec, endsAt: now + remainingSec * 1000 },
      });
    },
    [commit],
  );

  /** Puts one step back to its full, not-started time. */
  const clear = useCallback(
    (idx: number) => {
      if (!timersRef.current[idx]) return;
      const next = { ...timersRef.current };
      delete next[idx];
      commit(next);
    },
    [commit],
  );

  const clearAll = useCallback(() => commit({}), [commit]);

  return { timers, anyRunning, toggle, clear, clearAll };
}
