/** Bump when the privacy policy or terms change in a way members must accept again. */
export const LEGAL_VERSION = '2026-12-02';

/** Unfilled placeholders like [KBO NUMBER] mean the text is still a draft. */
export const hasPlaceholders = (text: string) => /\[[A-Z][A-Z ]+\]/.test(text);
