import { readDocument, writeDocument } from './document-write';
import {
  addShinyEggTimelineEntry,
  parseShinyEggTimeline,
  serializeShinyEggTimeline,
  ShinyEggTimelineEntry,
  ShinyEggTimelineInput,
} from './shiny-egg-timeline';

// 时间线落在应用文档目录，和收集数量（SecureStore）分开保存。
export const timelineFile = (scope: string) => `shiny-egg-timeline-v1${scope ? '-' + scope : ''}.json`;

// 串行读写：收集 +1 后立刻打开时间线时，不能读到写入前的旧文件。
let timelineQueue: Promise<void> = Promise.resolve();

function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const result = timelineQueue.then(job, job);
  timelineQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readTimeline(scope: string) {
  return parseShinyEggTimeline(await readDocument(timelineFile(scope)));
}

function writeTimeline(scope: string, entries: ShinyEggTimelineEntry[]) {
  return writeDocument(timelineFile(scope), serializeShinyEggTimeline(entries));
}

export function loadShinyEggTimeline(scope: string): Promise<ShinyEggTimelineEntry[]> {
  return exclusive(() => readTimeline(scope));
}

export function appendShinyEggTimelineEntry(scope: string, input: ShinyEggTimelineInput): Promise<ShinyEggTimelineEntry[]> {
  return exclusive(async () => {
    const next = addShinyEggTimelineEntry(await readTimeline(scope), input);
    await writeTimeline(scope, next);
    return next;
  });
}

export function clearShinyEggTimeline(scope: string): Promise<void> {
  return exclusive(() => writeTimeline(scope, []));
}

/** 用一份完整列表整体覆盖时间线（快照的「覆盖」或「差异更新」都走这里）。 */
export function replaceShinyEggTimeline(scope: string, entries: ShinyEggTimelineEntry[]): Promise<void> {
  return exclusive(() => writeTimeline(scope, entries));
}
