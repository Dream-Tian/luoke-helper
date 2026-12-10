import { File, Paths } from 'expo-file-system';

// On iOS move(overwrite:true) removes its destination before attempting the move.
// Keep a same-directory rollback copy until the new file is installed and committed.
const locks = new Map<string, Promise<void>>();
let serial = 0;
function exclusive<T>(name: string, job: () => Promise<T>): Promise<T> {
  const next = (locks.get(name) ?? Promise.resolve()).then(job);
  const tail = next.then(() => undefined, () => undefined);
  locks.set(name, tail);
  void tail.then(() => { if (locks.get(name) === tail) locks.delete(name); });
  return next;
}
const file = (name: string) => new File(Paths.document, name);
const previous = (name: string) => file(name + '.previous');

async function restore(name: string): Promise<void> {
  const original = previous(name);
  if (!original.exists) return;
  const target = file(name);
  if (target.exists) target.delete(); // uncommitted replacement, never the only original
  await original.move(target);
}

export function readDocument(name: string): Promise<string | null> {
  return exclusive(name, async () => {
    await restore(name);
    const target = file(name);
    return target.exists ? target.text() : null;
  });
}

export function removeDocument(name: string): Promise<void> {
  return exclusive(name, async () => {
    await restore(name);
    const target = file(name);
    if (target.exists) target.delete();
  });
}

export function writeDocument(name: string, content: string): Promise<void> {
  return exclusive(name, async () => {
    await restore(name);
    const hadOriginal = file(name).exists;
    const temporary = file(`${name}.${Date.now()}-${++serial}.tmp`);
    const tempUri = temporary.uri;
    try {
      temporary.write(content);
      if (hadOriginal) await file(name).move(previous(name));
      await temporary.move(file(name)); // target is absent; never use destructive overwrite
      if (hadOriginal) previous(name).delete();
    } catch (cause) {
      try {
        if (hadOriginal) await restore(name);
        // Without a rollback copy we cannot prove who created a now-present target.
        // Never delete another writer's document on a failed no-overwrite move.
      } catch {
        throw new Error('文件替换失败，原文件的恢复副本未清除。请检查存储后重试。');
      }
      throw cause;
    } finally {
      // move() mutates the File handle's URI; never delete the installed document.
      try { if (temporary.uri === tempUri && temporary.exists) temporary.delete(); } catch { /* orphan temp is not live data */ }
    }
  });
}
