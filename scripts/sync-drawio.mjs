import { cpSync, copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const drawioRoot = join(root, 'vendor', 'drawio');
const sourceDir = join(drawioRoot, 'src', 'main', 'webapp');
const targetDir = join(root, 'public', 'drawio');

if (!existsSync(join(sourceDir, 'index.html'))) {
  console.error('未找到 draw.io 子模块内容：vendor/drawio/src/main/webapp');
  console.error('请先运行 make deps，或执行 git submodule update --init --recursive。');
  process.exit(1);
}

const excludedDirs = new Set(['WEB-INF', 'META-INF']);
const excludedFiles = new Set(['monday-app-association.json', 'service-worker.js']);

rmSync(targetDir, { recursive: true, force: true });
mkdirSync(targetDir, { recursive: true });

cpSync(sourceDir, targetDir, {
  recursive: true,
  filter(source) {
    const rel = relative(sourceDir, source);
    if (!rel) return true;
    const parts = rel.split(sep);
    if (parts.some((part) => excludedDirs.has(part))) return false;
    const name = parts[parts.length - 1];
    return !excludedFiles.has(name) && !name.endsWith('.map');
  },
});

const licenseSource = join(drawioRoot, 'LICENSE');
if (existsSync(licenseSource)) {
  copyFileSync(licenseSource, join(targetDir, 'LICENSE'));
}

console.log('已从 vendor/drawio 同步 draw.io 静态资源到 public/drawio');
