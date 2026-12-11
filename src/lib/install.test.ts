import { describe, expect, it } from 'vitest';
import { installHint } from './install';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const base = { standalone: false, canPrompt: false, dismissed: false };

describe('installHint', () => {
  it('uses the real prompt when the browser offers one', () => {
    expect(installHint({ ...base, userAgent: ANDROID, canPrompt: true })).toBe('prompt');
  });
  it('shows the Share steps on iPhone and iPad', () => {
    expect(installHint({ ...base, userAgent: IPHONE })).toBe('ios');
    expect(installHint({ ...base, userAgent: IPAD, maxTouchPoints: 5 })).toBe('ios');
  });
  it('falls back to menu steps on Android without a prompt', () => {
    expect(installHint({ ...base, userAgent: ANDROID })).toBe('manual');
  });
  it('hides when installed, dismissed or on a desktop without a prompt', () => {
    expect(installHint({ ...base, userAgent: IPHONE, standalone: true })).toBe('none');
    expect(installHint({ ...base, userAgent: IPHONE, dismissed: true })).toBe('none');
    expect(installHint({ ...base, userAgent: IPAD, maxTouchPoints: 0 })).toBe('none');
  });
});
