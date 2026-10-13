import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { createEggCollectionStore, EggCounts } from '../shiny-eggs';

const store = createEggCollectionStore(SecureStore);

export function useEggCollection() {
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
  }, []);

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
      const next = await store.change(countsRef.current, id, delta);
      countsRef.current = next;
      if (mounted.current) setCounts(next);
      return true;
    } catch {
      if (mounted.current) setError('保存失败，数量未更改，请重试。');
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [ready]);

  return { counts, ready, busy, error, load, change };
}
