const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Short random id. Collisions are astronomically unlikely at project scale. */
export function newId(prefix = ''): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return prefix ? `${prefix}_${s}` : s;
}
