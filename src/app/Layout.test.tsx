import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreScroll, scrollKey } from './Layout.tsx';

// Frames run by hand, on a page whose height the test sets.
let frames: FrameRequestCallback[] = [];
const frame = () => frames.splice(0).forEach((f) => f(0));
const pageHeight = (h: number) => Object.defineProperty(document.documentElement, 'scrollHeight', { value: h, configurable: true });

beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  pageHeight(window.innerHeight);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('coming back to a screen', () => {
  it('leaves the scroll position to the app, not the browser', () => {
    if ('scrollRestoration' in window.history) expect(window.history.scrollRestoration).toBe('manual');
  });

  it('keeps the place of a first screen by its address, as its router key is always the same', () => {
    expect(scrollKey({ key: 'default', pathname: '/nutrition', search: '?date=2026-12-25' })).toBe('default:/nutrition?date=2026-12-25');
    expect(scrollKey({ key: 'abc', pathname: '/', search: '' })).toBe('abc');
  });

  it('waits for the page to be tall enough, then scrolls once', () => {
    restoreScroll(400);
    frame();
    expect(window.scrollTo).not.toHaveBeenCalled();
    pageHeight(window.innerHeight + 900);
    frame();
    frame();
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(0, 400);
  });

  it.each(['pointerdown', 'wheel', 'keydown', 'input'])('never moves the page once the person has started: %s', (type) => {
    restoreScroll(400);
    frame();
    window.dispatchEvent(new Event(type));
    pageHeight(window.innerHeight + 900);
    frame();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
