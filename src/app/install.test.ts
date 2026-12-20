import { describe, expect, it } from 'vitest';
import { installKind, usesSafariStorageRules, type Platform } from './install.ts';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
};
const p = (userAgent: string, maxTouchPoints = 0, standalone = false): Platform => ({ userAgent, maxTouchPoints, standalone });

describe('installKind', () => {
  it('is installed when running as an installed app', () => expect(installKind(p(UA.android, 5, true), true)).toBe('installed'));
  it('offers the browser prompt where there is one', () => expect(installKind(p(UA.android, 5), true)).toBe('prompt'));
  it('gives Share steps on iPhone and iPad (an iPad reports itself as a Mac with touch)', () => {
    expect(installKind(p(UA.iphone, 5), false)).toBe('ios');
    expect(installKind(p(UA.iphoneChrome, 5), false)).toBe('ios');
    expect(installKind(p(UA.ipad, 5), false)).toBe('ios');
  });
  it('gives Add to Dock steps in Safari on a Mac only', () => {
    expect(installKind(p(UA.macSafari), false)).toBe('mac-safari');
    expect(installKind(p(UA.macChrome), false)).toBe('none');
  });
  it('offers nothing where the browser has no install', () => expect(installKind(p(UA.firefox), false)).toBe('none'));
});

describe('usesSafariStorageRules', () => {
  it('is true for Safari and every iPhone browser, false for others', () => {
    expect(usesSafariStorageRules(p(UA.iphoneChrome, 5))).toBe(true);
    expect(usesSafariStorageRules(p(UA.macSafari))).toBe(true);
    expect(usesSafariStorageRules(p(UA.macChrome))).toBe(false);
    expect(usesSafariStorageRules(p(UA.android, 5))).toBe(false);
    expect(usesSafariStorageRules(p(UA.firefox))).toBe(false);
  });
});
