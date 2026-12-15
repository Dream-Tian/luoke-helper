// 兑换码奖励图标：按奖励名称从 RoCom wiki 图鉴查图标，并缓存到应用文档目录。
// 找不到对应图标的奖励（例如活动专属名片）保持纯文字，不显示占位图。

import { readDocument, writeDocument } from './document-write';
import { resolveGoodIcons } from './merchant-good-icons';
import privateConfig from './private-config.json';

const FILE_NAME = 'redeem-reward-icons-v2.json';
const URL_PATTERN = /^https?:\/\//i;
/** 兑换码接口里的奖励名与 wiki 图鉴名的对应。 */
const REWARD_ALIASES: Record<string, string> = {
  许愿星: '许愿星兑换',
};

let memory: Record<string, string> | null = null;
let loading: Promise<Record<string, string>> | null = null;
let saving: Promise<void> = Promise.resolve();
/** 本次运行里已经查过的名字，避免反复请求 wiki；重启应用后会重新检查。 */
const attempted = new Set<string>();

function parseIcons(text: string | null): Record<string, string> {
  if (!text) return {};
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const icons: Record<string, string> = {};
    for (const [name, icon] of Object.entries(raw)) {
      if (name.trim() && typeof icon === 'string' && URL_PATTERN.test(icon)) icons[name] = icon;
    }
    return icons;
  } catch {
    return {};
  }
}

async function readIcons(): Promise<Record<string, string>> {
  if (memory) return memory;
  if (loading) return loading;
  loading = readDocument(FILE_NAME)
    .then((text) => {
      const parsed = parseIcons(text);
      memory = parsed;
      return parsed;
    })
    .finally(() => { loading = null; });
  return loading;
}

/** 返回本次请求名称中能查到图标的那些；没有图标的不会出现在结果里。 */
export async function loadRewardIcons(names: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  if (!unique.length) return {};
  const cache = await readIcons();
  const icons: Record<string, string> = {};
  const missing: string[] = [];
  unique.forEach((name) => {
    if (cache[name]) icons[name] = cache[name];
    else if (!attempted.has(name)) missing.push(name);
  });
  if (!missing.length) return icons;
  missing.forEach((name) => attempted.add(name));

  const targets = [...new Set(missing.map((name) => REWARD_ALIASES[name] ?? name))];
  const fresh = await resolveGoodIcons(targets, privateConfig.apiKey?.trim() ?? '');
  const resolved: Record<string, string> = {};
  missing.forEach((name) => {
    const icon = fresh[REWARD_ALIASES[name] ?? name];
    if (icon) resolved[name] = icon;
  });
  if (!Object.keys(resolved).length) return icons;
  const latest = await readIcons();
  const merged = { ...latest, ...resolved };
  memory = merged;
  Object.assign(icons, resolved);
  saving = saving.then(async () => {
    try {
      await writeDocument(FILE_NAME, JSON.stringify(merged));
    } catch {
      // 图标缓存写失败不影响本次展示，下次启动再补。
    }
  });
  await saving;
  return icons;
}
