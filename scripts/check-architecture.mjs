import { readdir, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspaceRoot = fileURLToPath(new URL('../', import.meta.url));
const moduleRoots = ['apps/api/src/modules', 'apps/mobile/src/features'];
const importPattern =
  /\b(?:from\s*|import\s+|import\s*\(\s*|require\s*\()\s*["']([^"']+)["']/g;
const forbiddenPackages =
  /^(?:@nestjs\/|@prisma\/|prisma(?:\/|$)|react-native(?:\/|$)|expo(?:\/|$)|redis(?:\/|$)|ioredis(?:\/|$)|socket\.io(?:\/|$)|axios(?:\/|$)|got(?:\/|$)|node-fetch(?:\/|$)|undici(?:\/|$)|ky(?:\/|$)|superagent(?:\/|$)|node:(?:http|https)(?:\/|$)|(?:http|https)(?:\/|$))/;

export function findForbiddenImports(source, layer = 'domain') {
  const violations = [];
  const forbiddenLayers =
    layer === 'domain'
      ? /(?:^|\/)(?:application|infrastructure|presentation)(?:\/|$)/
      : /(?:^|\/)(?:infrastructure|presentation)(?:\/|$)/;

  for (const match of source.matchAll(importPattern)) {
    const moduleName = match[1];
    if (
      forbiddenPackages.test(moduleName) ||
      forbiddenLayers.test(moduleName)
    ) {
      violations.push(moduleName);
    }
  }

  return violations;
}

async function collectLayerFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'domain' || entry.name === 'application') {
        files.push(...(await collectFilesBelow(entryPath)));
      } else {
        files.push(...(await collectLayerFiles(entryPath)));
      }
    }
  }

  return files;
}

async function collectFilesBelow(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFilesBelow(entryPath)));
    } else if (/\.(?:ts|tsx)$/.test(entry.name)) {
      files.push(entryPath);
    }
  }
  return files;
}

export async function checkArchitectureBoundaries() {
  const violations = [];

  for (const relativeRoot of moduleRoots) {
    const root = resolve(workspaceRoot, relativeRoot);
    const files = await collectLayerFiles(root);
    for (const file of files) {
      const source = await readFile(file, 'utf8');
      const pathParts = file.slice(root.length + 1).split(sep);
      const layer = pathParts.includes('domain') ? 'domain' : 'application';
      for (const moduleName of findForbiddenImports(source, layer)) {
        violations.push({
          file: file
            .slice(workspaceRoot.length + 1)
            .split(sep)
            .join('/'),
          moduleName,
        });
      }
    }
  }

  return violations;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const violations = await checkArchitectureBoundaries();
  if (violations.length > 0) {
    for (const violation of violations) {
      console.error(
        `${violation.file}: domain layer cannot import "${violation.moduleName}"`,
      );
    }
    process.exitCode = 1;
  } else {
    console.log('Architecture boundaries passed.');
  }
}
