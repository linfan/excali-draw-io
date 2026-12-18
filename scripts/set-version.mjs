import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const version = process.argv[2];
const semver = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

if (!version || !semver.test(version)) {
  console.error(`无效版本号：${version ?? '(空)'}。请使用 x.y.z 格式，例如：make set-version 0.1.0`);
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function read(relativePath) {
  return readFileSync(join(root, relativePath), 'utf8');
}

function write(relativePath, content) {
  writeFileSync(join(root, relativePath), content);
}

function updateTopLevelVersion(relativePath) {
  const content = read(relativePath);
  const parsed = JSON.parse(content);
  if (typeof parsed.version !== 'string') {
    console.error(`${relativePath} 中缺少字符串类型的 version 字段。`);
    process.exit(1);
  }
  const updated = content.replace(
    /("version"\s*:\s*")[^"]*(")/,
    (_match, before, after) => `${before}${version}${after}`
  );
  if (updated === content && parsed.version !== version) {
    console.error(`无法更新 ${relativePath} 的 version 字段。`);
    process.exit(1);
  }
  write(relativePath, updated);
}

updateTopLevelVersion('package.json');

{
  const relativePath = 'package-lock.json';
  const lock = JSON.parse(read(relativePath));
  lock.version = version;
  if (lock.packages && lock.packages['']) {
    lock.packages[''].version = version;
  }
  write(relativePath, `${JSON.stringify(lock, null, 2)}\n`);
}

updateTopLevelVersion('src-tauri/tauri.conf.json');

function updateToml(relativePath, sectionName, mutate) {
  const path = join(root, relativePath);
  const lines = readFileSync(path, 'utf8').split('\n');
  let section = '';
  let updated = false;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^\[([^\]]+)\]\s*$/);
    if (match) {
      section = match[1];
      continue;
    }
    if (section === sectionName && /^version\s*=/.test(lines[i])) {
      lines[i] = mutate(lines[i]);
      updated = true;
      break;
    }
  }

  if (!updated) {
    console.error(`未在 ${relativePath} 的 [${sectionName}] 中找到 version 字段。`);
    process.exit(1);
  }
  writeFileSync(path, lines.join('\n'));
}

updateToml('src-tauri/Cargo.toml', 'package', () => `version = "${version}"`);

{
  const path = join(root, 'src-tauri/Cargo.lock');
  const lines = readFileSync(path, 'utf8').split('\n');
  let inTarget = false;
  let updated = false;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i] === '[[package]]') {
      inTarget = false;
      continue;
    }
    if (lines[i] === 'name = "excali-drawio"') {
      inTarget = true;
      continue;
    }
    if (inTarget && /^version\s*=/.test(lines[i])) {
      lines[i] = `version = "${version}"`;
      updated = true;
      break;
    }
  }

  if (!updated) {
    console.error('未在 src-tauri/Cargo.lock 中找到 excali-drawio 包的 version 字段。');
    process.exit(1);
  }
  writeFileSync(path, lines.join('\n'));
}

console.log(`应用版本已更新为 ${version}`);
