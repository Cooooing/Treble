import { existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRoot = path.resolve(appRoot, '../..');
const mode = process.argv[2] || 'development';
const env = loadEnv(mode, appRoot, '');
const configuredBassRepo = process.env.BASS_REPO || env.BASS_REPO;
const bassRepos = configuredBassRepo
  ? [path.resolve(appRoot, configuredBassRepo)]
  : [path.resolve(workspaceRoot, '..', 'Bass'), '/Bass'];
const sdkRoot = bassRepos
  .map((repo) => path.join(repo, 'common/proto/gen-sdk/typescript-fetch/bff_bbs_admin/src'))
  .find((candidate) => existsSync(path.join(candidate, 'index.ts')));

if (!sdkRoot) {
  throw new Error(`Bass generated SDK not found. Set BASS_REPO to a Bass repository containing common/proto/gen-sdk/typescript-fetch/bff_bbs_admin.`);
}

const link = path.join(appRoot, 'node_modules/@bass/bff_bbs_admin-sdk-fetch');
mkdirSync(path.dirname(link), { recursive: true });
let linkInfo;
try {
  linkInfo = lstatSync(link);
} catch {
  linkInfo = undefined;
}
if (linkInfo) {
  if (!linkInfo.isSymbolicLink()) {
    throw new Error(`Refusing to replace a non-link at ${link}.`);
  }
  rmSync(link, { recursive: true, force: true });
}
symlinkSync(sdkRoot, link, process.platform === 'win32' ? 'junction' : 'dir');
