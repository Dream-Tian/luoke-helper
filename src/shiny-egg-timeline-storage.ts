import { File, Paths } from 'expo-file-system';
import {
  addShinyEggTimelineEntry,
  parseShinyEggTimeline,
  serializeShinyEggTimeline,
  ShinyEggTimelineEntry,
  ShinyEggTimelineInput,
} from './shiny-egg-timeline';

// 时间线落在应用文档目录，和收集数量（SecureStore）分开保存。
const FILE_NAME = 'shiny-egg-timeline-v1.json';

// 串行读写：收集 +1 后立刻打开时间线时，不能读到写入前的旧文件。
let timelineQueue: Promise<void> = Promise.resolve();

function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const result = timelineQueue.then(job, job);
  timelineQueue = result.then(() => undefined, () => undefined);
  return result;
}

function timelineFile() {
  return new File(Paths.document, FILE_NAME);
}

async function readTimeline(): Promise<ShinyEggTimelineEntry[]> {
  const file = timelineFile();
  return file.exists ? parseShinyEggTimeline(await file.text()) : [];
}

async function writeTimeline(entries: ShinyEggTimelineEntry[]): Promise<void> {
  const destination = timelineFile();
  const temporary = new File(`${destination.uri}.tmp`);
  try {
    temporary.write(serializeShinyEggTimeline(entries));
    await temporary.move(destination, { overwrite: true });
  } finally {
    if (temporary.exists && temporary.uri !== destination.uri) temporary.delete();
  }
}

export function loadShinyEggTimeline(): Promise<ShinyEggTimelineEntry[]> {
  return exclusive(readTimeline);
}

export function appendShinyEggTimelineEntry(input: ShinyEggTimelineInput): Promise<ShinyEggTimelineEntry[]> {
  return exclusive(async () => {
    const next = addShinyEggTimelineEntry(await readTimeline(), input);
    await writeTimeline(next);
    return next;
  });
}

export function clearShinyEggTimeline(): Promise<void> {
  return exclusive(() => writeTimeline([]));
}

/** 用一份完整列表整体覆盖时间线（快照的「覆盖」或「差异更新」都走这里）。 */
export function replaceShinyEggTimeline(entries: ShinyEggTimelineEntry[]): Promise<void> {
  return exclusive(() => writeTimeline(entries));
}
