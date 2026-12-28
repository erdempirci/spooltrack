// The real FirebaseRepo (the code the app uses in Firebase mode) against the local Auth + Firestore
// emulators, with the invented demo data in demo-data/. Nothing here touches a real Firebase project.
//
//   npx firebase emulators:exec --only auth,firestore --project demo-spooltrack "npx vitest run --config rules-test/vitest.config.ts"

import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FirebaseRepo } from '../src/data/firebaseRepo';
import type { AppUser } from '../src/data/repo';
import { readSheet } from '../src/domain/excel';
import { previewIsometrics, previewMaterials, previewSpoolMaterials, previewSpools } from '../src/domain/importers';
import { computeMaterialRows } from '../src/domain/materials';
import { isoProgress } from '../src/domain/progress';
import type { ProjectData } from '../src/domain/types';

const PROJECT = 'demo-spooltrack';
const ROOT = path.resolve(import.meta.dirname, '..');
const config = { apiKey: 'demo-key', authDomain: `${PROJECT}.firebaseapp.com`, projectId: PROJECT, appId: 'demo-app' };
let n = 0;
const newRepo = () => new FirebaseRepo(config, { host: '127.0.0.1', appName: `u${++n}` });

const sheet = (file: string) => {
  const buf = readFileSync(path.join(ROOT, 'demo-data', file));
  return readSheet(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, file);
};

function nextUser(repo: FirebaseRepo, want?: (u: AppUser) => boolean): Promise<AppUser> {
  return new Promise((resolve) => {
    const un = repo.onAuth((u) => {
      if (u && (!want || want(u))) { setTimeout(un); resolve(u); }
    });
  });
}
/** Keeps one live subscription, like the app does, and waits until its data passes `ready`. */
function live(repo: FirebaseRepo, pid: string) {
  let latest: ProjectData | null = null;
  let error: Error | null = null;
  const waiters: (() => void)[] = [];
  const stop = repo.subscribeProjectData(pid, (d) => { latest = d; waiters.splice(0).forEach((w) => w()); }, (e) => { error = e; waiters.splice(0).forEach((w) => w()); });
  const until = (ready: (d: ProjectData) => boolean = () => true, ms = 10_000): Promise<ProjectData> =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout; last data: ' + JSON.stringify(latest && { s: latest.spools.length, sm: latest.spoolMaterials.length }))), ms);
      const check = () => {
        if (error) { clearTimeout(t); reject(error); return; }
        if (latest && ready(latest)) { clearTimeout(t); resolve(latest); return; }
        waiters.push(check);
      };
      check();
    });
  return { until, stop };
}
const status = (d: ProjectData, no: string) => d.spools.find((s) => s.spoolNo === no)?.status;
const full = (d: ProjectData) => d.isometrics.length === 14 && d.spools.length === 36 && d.materials.length === 12 && d.spoolMaterials.length === 108;

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8') },
  });
  await env.clearFirestore();
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
});
afterAll(async () => env?.cleanup());

describe('FirebaseRepo + emülatör: kayıt → onay → Excel yükleme → saha durumu → malzeme', () => {
  it('uçtan uca akış ve yetkiler', async () => {
    // 1. First admin: signs up (pending), then is promoted in the console (README step 6).
    const admin = newRepo();
    await admin.signUp('admin@demo.test', 'demo-sifre-1', 'Demo Admin');
    const pendingAdmin = await nextUser(admin);
    expect(pendingAdmin.role).toBe('pending');
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'users', pendingAdmin.uid), { role: 'admin' }));
    const adminUser = await nextUser(admin, (u) => u.role === 'admin');

    // 2. Project + the four demo Excel files.
    const project = await admin.createProject('DEMO YAT D-42');
    await expect(admin.createProject('demo yat  d-42')).rejects.toThrow('zaten var');
    const pid = project.id;
    const now = new Date().toISOString();
    const A = live(admin, pid);
    let d = await A.until();
    const isoP = previewIsometrics(sheet('1_demo_izometri.xlsx'), d, now);
    expect(isoP.create).toHaveLength(14);
    await admin.commitImport(pid, 'isometric', isoP);
    d = await A.until((x) => x.isometrics.length === 14);
    const spP = previewSpools(sheet('2_demo_spool.xlsx'), d, now);
    expect(spP.create).toHaveLength(36);
    expect(spP.issues.filter((i) => i.kind !== 'warning')).toHaveLength(2);
    await admin.commitImport(pid, 'spool', spP);
    d = await A.until((x) => x.spools.length === 36);
    await admin.commitImport(pid, 'material', previewMaterials(sheet('3_demo_toplam_malzeme.xlsx'), d, now));
    d = await A.until((x) => x.materials.length === 12);
    const smP = previewSpoolMaterials(sheet('4_demo_spool_malzeme.xlsx'), d);
    expect(smP.create).toHaveLength(108);
    await admin.commitImport(pid, 'spoolMaterial', smP);
    d = await A.until(full);

    // 3. Engineer signs up → cannot see anything until approved.
    const eng = newRepo();
    await eng.signUp('muhendis@demo.test', 'demo-sifre-2', 'Demo Mühendis');
    const engPending = await nextUser(eng);
    expect(engPending.role).toBe('pending');
    const denied = live(eng, pid);
    await expect(denied.until()).rejects.toMatchObject({ code: 'permission-denied' });
    denied.stop();
    await admin.setUserRole(engPending.uid, 'engineer');
    const engUser = await nextUser(eng, (u) => u.role === 'engineer');

    // 4. Engineer taps statuses in the field.
    const E = live(eng, pid);
    let e = await E.until(full);
    const sp = (no: string) => e.spools.find((s) => s.spoolNo === no)!;
    await eng.setSpoolStatus(pid, sp('FO-201-001-SP02').id, 'bitti', engUser);
    await eng.setSpoolStatus(pid, sp('FO-201-001-SP03').id, 'bitti', engUser);
    e = await E.until((x) => full(x) && status(x, 'FO-201-001-SP03') === 'bitti');
    const iso = isoProgress(e.isometrics, e.spools).find((x) => x.iso.isoNo === 'FO-201-001' && x.iso.revision === 'A')!;
    expect(iso).toMatchObject({ pct: 100, status: 'bitti' });
    expect(sp('FO-201-001-SP02').updatedBy).toBe(engUser.uid);

    // The admin's screen sees the field update in real time.
    d = await A.until((x) => status(x, 'FO-201-001-SP03') === 'bitti');

    // Materials follow the statuses and come back when a spool is reverted.
    const pipe = () => computeMaterialRows(e).find((r) => r.material.code === 'PIPE-DN50-CS')!;
    const usedWhenDone = pipe().usedDone;
    expect(usedWhenDone).toBeGreaterThan(0);
    await eng.setSpoolStatus(pid, sp('FO-201-001-SP03').id, 'baslamadi', engUser);
    e = await E.until((x) => status(x, 'FO-201-001-SP03') === 'baslamadi');
    expect(pipe().usedDone).toBeLessThan(usedWhenDone);

    // 5. Engineer cannot import, create projects or change roles.
    await expect(eng.commitImport(pid, 'material', previewMaterials(sheet('3_demo_toplam_malzeme.xlsx'), { ...e, materials: [] }, now)))
      .rejects.toMatchObject({ code: 'permission-denied' });
    await expect(eng.createProject('BAŞKA PROJE')).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(eng.setUserRole(engUser.uid, 'admin')).rejects.toMatchObject({ code: 'permission-denied' });

    // 6. Admin re-uploads the spool file: field statuses are kept.
    d = await A.until((x) => status(x, 'FO-201-001-SP03') === 'baslamadi');
    const again = previewSpools(sheet('2_demo_spool.xlsx'), d, now);
    expect(again.create).toHaveLength(0);
    await admin.commitImport(pid, 'spool', again);

    // 7. A stale preview (made before the field update, or from a still-empty cache) that lists
    //    existing spools as "new" must not reset their field status.
    const stale = previewSpools(sheet('2_demo_spool.xlsx'), { ...d, spools: [] }, now);
    expect(stale.create).toHaveLength(36);
    await admin.commitImport(pid, 'spool', stale);
    // Check the server's copy directly, not the admin's local view.
    const sp02 = d.spools.find((s) => s.spoolNo === 'FO-201-001-SP02')!;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'projects', pid, 'spools', sp02.id));
      expect(snap.data()).toMatchObject({ status: 'bitti', updatedBy: engUser.uid });
    });
    A.stop();
    E.stop();
    void adminUser;

    await Promise.all([admin.signOut(), eng.signOut()]);
  });
});
