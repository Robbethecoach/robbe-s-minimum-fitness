import { describe, expect, it } from 'vitest';
import { hasPlaceholders } from './legal';

describe('hasPlaceholders', () => {
  it('spots unfilled [CAPS] placeholders but not markdown links', () => {
    expect(hasPlaceholders('KBO: [KBO NUMBER]')).toBe(true);
    expect(hasPlaceholders('see [Stripe privacy](https://stripe.com/privacy)')).toBe(false);
    expect(hasPlaceholders('[AI PROVIDER] writes feedback')).toBe(true);
  });
});
