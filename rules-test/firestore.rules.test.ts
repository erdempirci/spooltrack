// Firestore security rules tests. They run against the local Firestore emulator only
// (project id "demo-spooltrack": the "demo-" prefix makes the emulator refuse any real project).
//
//   npx firebase emulators:exec --only firestore --project demo-spooltrack "npx vitest run --config rules-test/vitest.config.ts"

import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = 'projects/p1';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-spooltrack',
    firestore: { rules: readFileSync(path.resolve(import.meta.dirname, '..', 'firestore.rules'), 'utf8') },
  });
});
afterAll(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { email: 'admin@demo.test', name: 'Admin', role: 'admin', createdAt: 'x' });
    await setDoc(doc(db, 'users/eng1'), { email: 'eng@demo.test', name: 'Mühendis', role: 'engineer', createdAt: 'x' });
    await setDoc(doc(db, 'users/pend1'), { email: 'pend@demo.test', name: 'Yeni', role: 'pending', createdAt: 'x' });
    await setDoc(doc(db, P), { name: 'DEMO', nameKey: 'demo', createdAt: 'x' });
    await setDoc(doc(db, `${P}/spools/s1`), { spoolNo: 'FO-201-001-SP01', isoId: 'i1', status: 'baslamadi', updatedAt: 'x', updatedBy: 'admin1' });
    await setDoc(doc(db, `${P}/isometrics/i1`), { isoNo: 'FO-201-001', revision: 'A' });
    await setDoc(doc(db, `${P}/materials/m1`), { code: 'PIPE', totalQty: 10, stockQty: 5 });
    await setDoc(doc(db, `${P}/spoolMaterials/sm1`), { spoolId: 's1', materialId: 'm1', qty: 2 });
  });
});

const as = (uid: string | null, token: Record<string, unknown> = {}) =>
  (uid ? env.authenticatedContext(uid, token) : env.unauthenticatedContext()).firestore();

describe('oturum açmamış kullanıcı', () => {
  it('hiçbir şey okuyamaz/yazamaz', async () => {
    const db = as(null);
    await assertFails(getDoc(doc(db, P)));
    await assertFails(getDocs(collection(db, `${P}/spools`)));
    await assertFails(getDoc(doc(db, 'users/admin1')));
    await assertFails(setDoc(doc(db, 'projects/p2'), { name: 'X' }));
  });
});

describe('kayıt (users)', () => {
  it('yeni kullanıcı kendine yalnızca pending profil açabilir', async () => {
    const db = as('new1', { email: 'new1@demo.test' });
    await assertSucceeds(setDoc(doc(db, 'users/new1'), { email: 'new1@demo.test', name: 'Yeni', role: 'pending', createdAt: 'x' }));
  });
  it('kendini admin veya engineer olarak açamaz', async () => {
    const db = as('new2');
    await assertFails(setDoc(doc(db, 'users/new2'), { email: 'a', name: 'b', role: 'admin', createdAt: 'x' }));
    await assertFails(setDoc(doc(db, 'users/new2'), { email: 'a', name: 'b', role: 'engineer', createdAt: 'x' }));
  });
  it('fazladan alan ekleyemez', async () => {
    const db = as('new3');
    await assertFails(setDoc(doc(db, 'users/new3'), { email: 'a', name: 'b', role: 'pending', createdAt: 'x', isAdmin: true }));
  });
  it('başkası adına profil açamaz', async () => {
    await assertFails(setDoc(doc(as('new4'), 'users/other'), { email: 'a', name: 'b', role: 'pending', createdAt: 'x' }));
  });
  it('kendi rolünü yükseltemez, yalnızca adını değiştirebilir', async () => {
    const db = as('eng1');
    await assertFails(updateDoc(doc(db, 'users/eng1'), { role: 'admin' }));
    await assertFails(updateDoc(doc(as('pend1'), 'users/pend1'), { role: 'engineer' }));
    await assertSucceeds(updateDoc(doc(db, 'users/eng1'), { name: 'Yeni Ad' }));
  });
  it('başka kullanıcıların profilini yalnızca admin okur ve değiştirir', async () => {
    await assertFails(getDoc(doc(as('eng1'), 'users/admin1')));
    await assertFails(getDocs(collection(as('eng1'), 'users')));
    await assertSucceeds(getDocs(collection(as('admin1'), 'users')));
    await assertSucceeds(updateDoc(doc(as('admin1'), 'users/pend1'), { role: 'engineer' }));
  });
  it('kayıtta yazılan e-posta oturumdaki e-postayla aynı olmalı', async () => {
    // Without this, a new account can show a trusted colleague's address in the admin's user list.
    const db = as('new5', { email: 'real@demo.test' });
    await assertFails(setDoc(doc(db, 'users/new5'), { email: 'boss@demo.test', name: 'x', role: 'pending', createdAt: 'x' }));
  });
});

describe('onay bekleyen kullanıcı (pending)', () => {
  it('proje verisini göremez', async () => {
    const db = as('pend1');
    await assertFails(getDoc(doc(db, P)));
    await assertFails(getDocs(collection(db, `${P}/spools`)));
    await assertFails(updateDoc(doc(db, `${P}/spools/s1`), { status: 'bitti', updatedAt: 'y', updatedBy: 'pend1' }));
  });
  it('profili olmayan oturum da göremez', async () => {
    await assertFails(getDoc(doc(as('ghost'), P)));
  });
});

describe('üretim mühendisi (engineer)', () => {
  it('projeyi ve alt verileri okuyabilir', async () => {
    const db = as('eng1');
    await assertSucceeds(getDoc(doc(db, P)));
    for (const c of ['spools', 'isometrics', 'materials', 'spoolMaterials']) await assertSucceeds(getDocs(collection(db, `${P}/${c}`)));
  });
  it('spool durumunu değiştirebilir', async () => {
    await assertSucceeds(updateDoc(doc(as('eng1'), `${P}/spools/s1`), { status: 'bitti', updatedAt: 'y', updatedBy: 'eng1' }));
  });
  it('geçersiz durum yazamaz', async () => {
    await assertFails(updateDoc(doc(as('eng1'), `${P}/spools/s1`), { status: 'iptal', updatedAt: 'y', updatedBy: 'eng1' }));
  });
  it('updatedBy alanına başkasını yazamaz', async () => {
    await assertFails(updateDoc(doc(as('eng1'), `${P}/spools/s1`), { status: 'bitti', updatedAt: 'y', updatedBy: 'admin1' }));
  });
  it('spoolun başka alanlarını değiştiremez', async () => {
    await assertFails(updateDoc(doc(as('eng1'), `${P}/spools/s1`), { status: 'bitti', updatedAt: 'y', updatedBy: 'eng1', isoId: 'i9' }));
    await assertFails(updateDoc(doc(as('eng1'), `${P}/spools/s1`), { spoolNo: 'X' }));
  });
  it('spool ekleyemez/silemez, yeni spool belgesi açamaz', async () => {
    const db = as('eng1');
    await assertFails(setDoc(doc(db, `${P}/spools/s2`), { status: 'bitti', updatedAt: 'y', updatedBy: 'eng1' }));
    await assertFails(deleteDoc(doc(db, `${P}/spools/s1`)));
  });
  it('proje, izometri ve malzeme yazamaz', async () => {
    const db = as('eng1');
    await assertFails(setDoc(doc(db, 'projects/p2'), { name: 'X' }));
    await assertFails(updateDoc(doc(db, P), { name: 'Y' }));
    await assertFails(deleteDoc(doc(db, P)));
    await assertFails(setDoc(doc(db, `${P}/isometrics/i2`), { isoNo: 'X' }));
    await assertFails(updateDoc(doc(db, `${P}/materials/m1`), { stockQty: 999 }));
    await assertFails(updateDoc(doc(db, `${P}/spoolMaterials/sm1`), { qty: 0 }));
  });
  it('tanımsız koleksiyonlara erişemez', async () => {
    await assertFails(setDoc(doc(as('eng1'), 'logs/l1'), { a: 1 }));
    await assertFails(setDoc(doc(as('admin1'), 'logs/l1'), { a: 1 }));
  });
});

describe('admin', () => {
  it('proje ve tüm alt verileri yazabilir', async () => {
    const db = as('admin1');
    await assertSucceeds(setDoc(doc(db, 'projects/p2'), { name: 'X', nameKey: 'x', createdAt: 'x' }));
    await assertSucceeds(setDoc(doc(db, `${P}/isometrics/i2`), { isoNo: 'X' }));
    await assertSucceeds(setDoc(doc(db, `${P}/spools/s2`), { spoolNo: 'X', status: 'baslamadi' }));
    await assertSucceeds(setDoc(doc(db, `${P}/materials/m2`), { code: 'X' }, { merge: true }));
    await assertSucceeds(setDoc(doc(db, `${P}/spoolMaterials/sm2`), { qty: 1 }));
    await assertSucceeds(updateDoc(doc(db, `${P}/spools/s1`), { status: 'devam', updatedAt: 'y', updatedBy: 'admin1' }));
  });
});
