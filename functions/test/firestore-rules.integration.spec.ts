import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

// The app never accesses Firestore directly; every client read and write is denied
// (docs/adr/0008-api-and-security.md).
let env: RulesTestEnvironment;

beforeAll(async () => {
  const [host, port] = (process.env['FIRESTORE_EMULATOR_HOST'] ?? '127.0.0.1:8080').split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-binday',
    firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: host ?? '127.0.0.1', port: Number(port) },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

describe('firestore rules', () => {
  for (const [who, context] of [
    ['an unauthenticated client', () => env.unauthenticatedContext()],
    ['a signed-in installation, even on its own document', () => env.authenticatedContext('device-1')],
  ] as const) {
    it(`deny ${who}`, async () => {
      const db = context().firestore();
      await assertFails(getDoc(doc(db, 'installations/device-1')));
      await assertFails(setDoc(doc(db, 'installations/device-1'), { zone: 'B' }));
      await assertFails(getDoc(doc(db, 'zones/basel_B')));
    });
  }
});
