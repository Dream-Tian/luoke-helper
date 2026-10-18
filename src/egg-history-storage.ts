import { File, Paths } from 'expo-file-system';
import { EggHistoryEntry, parseEggHistory, serializeEggHistory } from './egg-history';

// 查蛋历史落在应用文档目录：体积比 SecureStore 合适，也随应用数据一起备份/清除。
const FILE_NAME = 'egg-query-history-v1.json';

function historyFile() {
  return new File(Paths.document, FILE_NAME);
}

export async function loadEggHistory(): Promise<EggHistoryEntry[]> {
  const file = historyFile();
  if (!file.exists) return [];
  return parseEggHistory(await file.text());
}

export async function saveEggHistory(entries: EggHistoryEntry[]): Promise<void> {
  const destination = historyFile();
  const temporary = new File(`${destination.uri}.tmp`);
  try {
    temporary.write(serializeEggHistory(entries));
    await temporary.move(destination, { overwrite: true });
  } finally {
    if (temporary.exists && temporary.uri !== destination.uri) temporary.delete();
  }
}
