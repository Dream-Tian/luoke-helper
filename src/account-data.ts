import * as SecureStore from 'expo-secure-store';
import { removeDocument } from './document-write';
import { glassFile } from './glass-store';
import { deleteAccount } from './local-profile-store';
import { eggCollectionKey, eggSeasons } from './shiny-eggs';
import { timelineFile } from './shiny-egg-timeline-storage';

export function removeLocalAccount(uid: string) {
  return deleteAccount(uid, async scope => {
    for (const season of [0, ...eggSeasons]) {
      await SecureStore.deleteItemAsync(eggCollectionKey(scope, season));
    }
    for (const name of [
      glassFile(scope), timelineFile(scope), `last-home-v1-${uid}.json`,
      `last-ranking-v1-${uid}-glass.json`, `last-ranking-v1-${uid}-shining.json`,
    ]) await removeDocument(name);
  });
}
