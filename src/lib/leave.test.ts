import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearExitOnRestore, leaveTo } from './leave';

const assign = vi.fn();
const classList = { add: vi.fn(), remove: vi.fn() };

function setup(matches = false) {
  const events = new EventTarget();
  vi.stubGlobal('window', Object.assign(events, {
    location: { assign },
    matchMedia: () => ({ matches }),
    setTimeout,
  }));
  vi.stubGlobal('document', { body: { classList }, documentElement: { classList: { add: vi.fn(), remove: vi.fn() } } });
  const clear = clearExitOnRestore();
  const restore = (persisted: boolean) =>
    events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
  return { restore, clear };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Projects navigation', () => {
  it('schedules a single navigation and unlocks only when the document is restored', () => {
    const { restore, clear } = setup();
    leaveTo('/csOS/tools/', false);
    leaveTo('/csOS/tools/', false);
    expect(classList.add).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(assign).toHaveBeenCalledExactlyOnceWith('/csOS/tools/');

    restore(false);
    expect(classList.remove).not.toHaveBeenCalled();
    leaveTo('/csOS/tools/', false);
    vi.runAllTimers();
    expect(assign).toHaveBeenCalledTimes(1);

    restore(true);
    expect(classList.remove).toHaveBeenCalledExactlyOnceWith('page-is-exiting');
    leaveTo('/csOS/tools/', false);
    vi.runAllTimers();
    expect(assign).toHaveBeenCalledTimes(2);
    restore(true);
    clear();
  });

  it('navigates immediately if system motion is reduced after the page was opened', () => {
    const { restore, clear } = setup(true);
    leaveTo('/csOS/tools/', false);
    leaveTo('/csOS/tools/', false);
    expect(assign).toHaveBeenCalledExactlyOnceWith('/csOS/tools/');
    expect(classList.add).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    restore(true);
    clear();
  });
});
