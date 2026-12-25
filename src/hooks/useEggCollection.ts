import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { appendShinyEggTimelineEntry } from '../shiny-egg-timeline-storage';
import { createEggCollectionStore, EggCounts, shinyEggs } from '../shiny-eggs';

export function useEggCollection(scope: string) {
  const store = useMemo(() => createEggCollectionStore(SecureStore, scope), [scope]);
  const [counts, setCounts] = useState<EggCounts>({});
  const countsRef = useRef<EggCounts>({});
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const mounted = useRef(false);

  const load = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await store.load();
      if (mounted.current) {
        countsRef.current = saved;
        setCounts(saved);
        setReady(true);
      }
    } catch {
      if (mounted.current) setError('无法读取本机收集记录，请重试。');
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [store]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useFocusEffect(useCallback(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]));

  const change = useCallback(async (id: string, delta: 1 | -1) => {
    if (!ready || pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const egg = shinyEggs.find((item) => item.id === id);
      const before = countsRef.current[id] ?? 0;
      const next = await store.change(countsRef.current, id, delta);
      countsRef.current = next;
      if (mounted.current) setCounts(next);
      const after = next[id] ?? 0;
      // 数量落盘成功后再写时间线；时间线失败不回滚数量，只提示。
      if (egg && after !== before) {
        try {
          await appendShinyEggTimelineEntry(scope, {
            at: Date.now(),
            eggId: egg.id,
            eggName: egg.name,
            form: egg.form ?? undefined,
            season: egg.season,
            delta,
            countAfter: after,
          });
        } catch {
          if (mounted.current) setError('数量已保存，但时间线记录写入失败。');
        }
      }
      return true;
    } catch {
      if (mounted.current) setError('保存失败，数量未更改，请重试。');
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [ready, scope, store]);

  return { counts, ready, busy, error, load, change };
}
