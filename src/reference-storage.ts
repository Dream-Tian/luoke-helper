import { Directory, File, Paths } from 'expo-file-system';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { configureReferenceStorage } from './reference-cache';

async function cacheFile(key: string) {
  const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, key);
  return new File(Paths.document, 'reference-cache-v1', `${digest}.json`);
}

configureReferenceStorage({
  async read(key) {
    const file = await cacheFile(key);
    return file.exists ? file.text() : null;
  },
  async write(key, value) {
    const directory = new Directory(Paths.document, 'reference-cache-v1');
    directory.create({ intermediates: true, idempotent: true });
    const destination = await cacheFile(key);
    const temporary = new File(`${destination.uri}.tmp`);
    try {
      temporary.write(value);
      await temporary.move(destination, { overwrite: true });
    } finally {
      if (temporary.exists && temporary.uri !== destination.uri) temporary.delete();
    }
  },
});
