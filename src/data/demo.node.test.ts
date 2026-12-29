import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Project, ProjectData } from '../domain/types';
import { DEMO_FILES, DEMO_PROJECT_NAME, loadDemoProject } from './demo';
import { LocalRepo } from './localRepo';
import type { Repo } from './repo';

const DIR = path.resolve(import.meta.dirname, '..', '..', 'public', 'demo');
const fromDisk = async (file: string) => {
  const b = readFileSync(path.join(DIR, file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

function snapshot(repo: Repo, pid: string): Promise<ProjectData> {
  return new Promise((resolve, reject) => {
    const un = repo.subscribeProjectData(pid, (d) => { un(); resolve(d); }, reject);
  });
}
function projectsOf(repo: Repo): Promise<Project[]> {
  return new Promise((resolve, reject) => {
    const un = repo.subscribeProjects((p) => { un(); resolve(p); }, reject);
  });
}

describe('demo project', () => {
  it('ships the same files as demo-data/', () => {
    for (const [, f] of DEMO_FILES) {
      expect(readFileSync(path.join(DIR, f)).equals(readFileSync(path.resolve(DIR, '..', '..', 'demo-data', f)))).toBe(true);
    }
  });

  it('loads the demo data set into a new project, once', async () => {
    const repo = new LocalRepo(`demo-${Math.random()}`);
    const p = await loadDemoProject(repo, [], fromDisk);
    expect(p.name).toBe(DEMO_PROJECT_NAME);
    const d = await snapshot(repo, p.id);
    expect(d.isometrics).toHaveLength(14);
    expect(d.spools).toHaveLength(36);
    expect(d.materials).toHaveLength(12);
    expect(d.spoolMaterials).toHaveLength(108);
    const count = (s: string) => d.spools.filter((x) => x.status === s).length;
    expect(count('bitti')).toBe(3);
    expect(count('devam')).toBe(2);

    // A second tap selects the existing demo project instead of creating another one.
    const again = await loadDemoProject(repo, await projectsOf(repo), fromDisk);
    expect(again.id).toBe(p.id);
    expect(await projectsOf(repo)).toHaveLength(1);
    expect((await snapshot(repo, p.id)).spools).toHaveLength(36);
  });

  it('refuses to put demo data into a shared Firebase database', async () => {
    const fake = { mode: 'firebase' } as unknown as Repo;
    await expect(loadDemoProject(fake, [], fromDisk)).rejects.toThrow(/yerel mod/);
  });
});
