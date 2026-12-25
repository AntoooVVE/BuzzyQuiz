// Vérification du code admin, toujours côté serveur.
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

const hash = (v) => createHash('sha256').update(String(v)).digest();

export function createAuth(code) {
  const generated = !code;
  const secret = code || String(randomInt(100000, 999999));
  const failures = new Map(); // adresse -> { n, until }
  return {
    generated, secret,
    /** Bloque une adresse 30 s après 8 erreurs de suite. */
    check(value, address = '') {
      const f = failures.get(address);
      if (f && f.until > Date.now()) return { ok: false, error: 'Trop d\'essais. Réessayez dans 30 secondes.' };
      if (typeof value === 'string' && timingSafeEqual(hash(value), hash(secret))) {
        failures.delete(address);
        return { ok: true };
      }
      const n = (f?.n ?? 0) + 1;
      failures.set(address, { n: n >= 8 ? 0 : n, until: n >= 8 ? Date.now() + 30000 : 0 });
      return { ok: false, error: 'Code incorrect.' };
    },
  };
}
