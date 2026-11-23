#!/usr/bin/env node
// 版本号约定：每次提交升一个小版本（minor+1），每次 git push 升一个大版本（major+1）。
// 用法：node scripts/bump-version.mjs [minor|major]
// 同时同步 package.json、app.json（expo.version / android.versionCode）和本地 android/app/build.gradle。

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] === 'major' ? 'major' : 'minor';

const read = (file) => readFileSync(path.join(root, file), 'utf8');
const write = (file, text) => writeFileSync(path.join(root, file), text);

const pkg = JSON.parse(read('package.json'));
const current = String(pkg.version ?? '');
const parts = current.split('.').map(Number);
if (parts.length !== 3 || parts.some((value) => !Number.isInteger(value) || value < 0)) {
  console.error(`无法解析当前版本号：${current}`);
  process.exit(1);
}

let [major, minor, patch] = parts;
if (mode === 'major') {
  major += 1;
  minor = 0;
  patch = 0;
} else {
  minor += 1;
  patch = 0;
}
const version = `${major}.${minor}.${patch}`;
// Android 要求 versionCode 单调递增，直接由语义版本推导。
const versionCode = major * 10000 + minor * 100 + patch;

pkg.version = version;
write('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

const app = JSON.parse(read('app.json'));
app.expo.version = version;
if (app.expo.android) app.expo.android.versionCode = versionCode;
write('app.json', `${JSON.stringify(app, null, 2)}\n`);

const gradleFile = 'android/app/build.gradle';
if (existsSync(path.join(root, gradleFile))) {
  let gradle = read(gradleFile);
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);
  write(gradleFile, gradle);
}

console.log(`${current} → ${version}（versionCode ${versionCode}，${mode} bump）`);