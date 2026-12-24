#!/usr/bin/env node
/* global __dirname, Buffer */
/**
 * 炫彩统计 · 色卡本地资源下载 + 映射表生成
 *
 * 从 aismile.dev 下载常规 39×4 张 + 隐藏 4 张（S1~S3、黑白）色卡真图到 assets/glass-cards/，
 * 并生成 src/data/glass-card-images.ts 的静态 require 映射（Metro 只认静态字符串）。
 *
 * 用法：node tools/gen-glass-assets.cjs
 * 注意：S4「月涌狂想」按客户端 HIDDEN_GLASS_CONF 的 glass_tips_pic 原图随仓库维护，
 * S5「圣龙宝藏」按 S5 赛季实机公布的样式复刻，二者（s-4.webp / s-5.webp）不在这里下载。
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets', 'glass-cards');
const MAP_PATH = path.join(ROOT, 'src', 'data', 'glass-card-images.ts');
const BASE = 'https://aismile.dev/api/roco/chroma-particles';

const DOWNLOAD_SPECIAL_IDS = [1, 2, 3, 1000];
const LOCAL_SPECIAL_IDS = [4, 5];
const SPECIAL_IDS = [...DOWNLOAD_SPECIAL_IDS, ...LOCAL_SPECIAL_IDS].sort((a, b) => a - b);

async function fetchFile(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 100) throw new Error(`异常过小 ${buffer.length}B ${url}`);
  return buffer;
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let ok = 0;
  const errors = [];

  for (let particle = 1; particle <= 4; particle += 1) {
    for (let color = 1; color <= 39; color += 1) {
      const name = `c-${particle}-${color}.webp`;
      const url = `${BASE}/images/large/${particle}/${color}?v=v1`;
      try {
        fs.writeFileSync(path.join(OUT_DIR, name), await fetchFile(url));
        ok += 1;
      } catch (error) {
        errors.push(error.message);
      }
    }
  }
  for (const id of DOWNLOAD_SPECIAL_IDS) {
    const name = `s-${id}.webp`;
    const url = `${BASE}/special-images/${id}?v=v1`;
    try {
      fs.writeFileSync(path.join(OUT_DIR, name), await fetchFile(url));
      ok += 1;
    } catch (error) {
      errors.push(error.message);
    }
  }

  const lines = [];
  lines.push('// 自动生成：炫彩色卡本地资源表（39×4 常规 + 6 款隐藏：S1–S5、黑白）。勿手改，重新生成用 tools/gen-glass-assets.cjs。');
  lines.push('import type { ImageSourcePropType } from "react-native";');
  lines.push('import type { GlassCardSelection } from "../glass-store";');
  lines.push('');
  lines.push('const COMMON: Record<string, ImageSourcePropType> = {');
  for (let particle = 1; particle <= 4; particle += 1) {
    for (let color = 1; color <= 39; color += 1) {
      lines.push(`  "${particle}_${color}": require("../../assets/glass-cards/c-${particle}-${color}.webp"),`);
    }
  }
  lines.push('};');
  lines.push('');
  lines.push('const SPECIAL: Record<string, ImageSourcePropType> = {');
  for (const id of SPECIAL_IDS) lines.push(`  "${id}": require("../../assets/glass-cards/s-${id}.webp"),`);
  lines.push('};');
  lines.push('');
  lines.push('export function glassCardSource(card: GlassCardSelection): ImageSourcePropType | undefined {');
  lines.push('  if (card.kind === "common") return COMMON[card.particleId + "_" + card.colorId];');
  lines.push('  return SPECIAL[String(card.hiddenId)];');
  lines.push('}');
  fs.writeFileSync(MAP_PATH, `${lines.join('\n')}\n`);

  console.log(`完成：成功 ${ok} 张${errors.length ? `，失败 ${errors.length} 张` : ''}`);
  errors.forEach((message) => console.error('  ✗', message));
  console.log(`映射表：${MAP_PATH}`);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
