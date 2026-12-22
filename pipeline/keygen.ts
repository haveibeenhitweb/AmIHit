import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { generateKeys, type PublicKeySet } from '../src/shared/trust.ts';

// Usage: npm run keygen            replaces the preview key with your own current and next keys
//        npm run keygen -- rotate  promotes the next key and makes a new next key. The old key can still be
//                                  used by the pipeline to read the last feed it signed, so history survives.
//        npm run keygen -- leaked  replaces both keys and trusts neither old one
const FILE = 'trust/public-keys.json';
const PREVIOUS = 'trust/previous-key.json';
const leaked = process.argv.includes('leaked');
const rotate = process.argv.includes('rotate');
const preview = process.argv.includes('--preview');
const id = (role: string) => `${preview ? 'preview' : 'aih'}-${new Date().toISOString().slice(0, 10)}-${role}${Math.random().toString(36).slice(2, 6)}`;
mkdirSync('.keys', { recursive: true, mode: 0o700 });

const save = (label: string) => {
  const k = generateKeys(id(label));
  const path = `.keys/${k.pub.id}.json`;
  writeFileSync(path, JSON.stringify(k.secret), { mode: 0o600 });
  chmodSync(path, 0o600);
  return { path, pub: preview ? { ...k.pub, preview: true } : k.pub };
};

const old = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as PublicKeySet[]) : [];
if (rotate && old.length === 2) {
  const next = save('k');
  writeFileSync(FILE, `${JSON.stringify([old[1], next.pub], null, 2)}\n`);
  writeFileSync(PREVIOUS, `${JSON.stringify([old[0]], null, 2)}\n`);
  console.log(`Now signing with ${old[1]!.id}. New next key saved in ${next.path}.`);
} else {
  if (old.length && !old.every((k) => k.preview) && !leaked && !process.argv.includes('--force')) throw new Error('Real keys already exist. Use "rotate", or "leaked" if one may have been exposed.');
  const a = save('a');
  const b = save('b');
  writeFileSync(FILE, `${JSON.stringify([a.pub, b.pub], null, 2)}\n`);
  writeFileSync(PREVIOUS, '[]\n');
  console.log(`Current private key: ${a.path}\nNext private key:    ${b.path}`);
}
console.log('Public keys are in trust/public-keys.json. Never commit or share anything in .keys/. SETUP.md has the next step.');
