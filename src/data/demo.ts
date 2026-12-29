// Loads the invented demo data set (demo-data/, copied to public/demo/) into a project with one tap.
// Local mode only: the demo must never land in a shared Firebase database.

import { readSheet } from '../domain/excel';
import { fold } from '../domain/normalize';
import {
  previewIsometrics,
  previewMaterials,
  previewSpoolMaterials,
  previewSpools,
  type ImportKind,
  type ImportPreview,
} from '../domain/importers';
import type { Project, ProjectData } from '../domain/types';
import type { Repo } from './repo';

export const DEMO_PROJECT_NAME = 'DEMO YAT D-42';

export const DEMO_FILES: [ImportKind, string][] = [
  ['isometric', '1_demo_izometri.xlsx'],
  ['spool', '2_demo_spool.xlsx'],
  ['material', '3_demo_toplam_malzeme.xlsx'],
  ['spoolMaterial', '4_demo_spool_malzeme.xlsx'],
];

export const findDemoProject = (projects: Project[]) => projects.find((p) => fold(p.name) === fold(DEMO_PROJECT_NAME)) ?? null;

/** Resolves with the project's current data, then stops listening. */
function readOnce(repo: Repo, projectId: string): Promise<ProjectData> {
  return new Promise((resolve, reject) => {
    let done = false;
    let stop: (() => void) | undefined;
    stop = repo.subscribeProjectData(
      projectId,
      (d) => { if (done) return; done = true; stop?.(); resolve(d); },
      (e) => { if (done) return; done = true; stop?.(); reject(e); },
    );
    if (done) stop();
  });
}

type Fetcher = (file: string) => Promise<ArrayBuffer>;

const fetchDemoFile: Fetcher = async (file) => {
  const res = await fetch(`${import.meta.env.BASE_URL}demo/${file}`);
  if (!res.ok) throw new Error('Demo dosyası indirilemedi. İnternet bağlantınızı kontrol edin.');
  return res.arrayBuffer();
};

/** Creates the demo project (or returns it if it is already there) and imports the four demo files. */
export async function loadDemoProject(repo: Repo, projects: Project[], getFile: Fetcher = fetchDemoFile): Promise<Project> {
  if (repo.mode !== 'local') throw new Error('Demo proje yalnızca yerel modda yüklenebilir.');
  const existing = findDemoProject(projects);
  if (existing) return existing;
  const project = await repo.createProject(DEMO_PROJECT_NAME);
  for (const [kind, file] of DEMO_FILES) {
    const data = await readOnce(repo, project.id);
    const sheet = readSheet(await getFile(file), file);
    const now = new Date().toISOString();
    const preview =
      kind === 'isometric' ? previewIsometrics(sheet, data, now)
      : kind === 'spool' ? previewSpools(sheet, data, now)
      : kind === 'material' ? previewMaterials(sheet, data, now)
      : previewSpoolMaterials(sheet, data);
    await repo.commitImport(project.id, kind, preview as ImportPreview<{ id: string }>);
  }
  return project;
}
