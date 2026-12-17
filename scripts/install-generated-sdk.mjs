import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const appRoot = process.cwd();
const workspaceRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appRequire = createRequire(path.join(appRoot, 'package.json'));
const { loadEnv } = await import(pathToFileURL(appRequire.resolve('vite')).href);
const service = process.argv[2] || 'bff_bbs_admin';
const mode = process.argv[3] || 'development';
const env = loadEnv(mode, appRoot, '');
const configuredBassRepo = process.env.BASS_REPO || env.BASS_REPO;
const bassRepo = path.resolve(workspaceRoot, configuredBassRepo || '../Bass');
const sdkSource = path.join(bassRepo, 'common/proto/gen-sdk/typescript-fetch', service, 'src');

if (!existsSync(path.join(sdkSource, 'index.ts'))) {
  throw new Error(`Generated SDK source not found for ${service}. Set BASS_REPO to its Bass checkout.`);
}

const packageName = service === 'bff_bbs'
  ? 'bbs-sdk-fetch'
  : service === 'bff_bbs_admin'
    ? 'bff_bbs_admin-sdk-fetch'
    : undefined;

if (!packageName) {
  throw new Error(`Unsupported BFF SDK: ${service}`);
}

const packageRoot = path.join(appRoot, 'node_modules/@bass', packageName);
mkdirSync(path.dirname(packageRoot), { recursive: true });

if (existsSync(packageRoot)) {
  const info = lstatSync(packageRoot);
  if (!info.isSymbolicLink()) {
    const currentPackage = JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
    if (currentPackage.name !== `@bass/${packageName}`) {
      throw new Error(`Refusing to replace unrelated package at ${packageRoot}.`);
    }
  }
  rmSync(packageRoot, { recursive: true, force: true });
}

cpSync(sdkSource, path.join(packageRoot, 'src'), { recursive: true });
writeFileSync(path.join(packageRoot, 'package.json'), `${JSON.stringify({
  name: `@bass/${packageName}`,
  private: true,
  type: 'module',
  types: './src/index.ts',
  exports: {
    '.': './src/index.ts',
    './apis': './src/apis/index.ts',
    './apis/*': './src/apis/*.ts',
    './models': './src/models/index.ts',
    './models/*': './src/models/*.ts',
    './runtime': './src/runtime.ts',
    './*': './src/*.ts',
  },
}, null, 2)}\n`);

console.log(`Installed generated SDK @bass/${packageName}`);
