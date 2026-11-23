import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Page, PageHeader } from '../components/ui';
import { CachedImage } from '../components/CachedImage';
import { SearchIcon } from '../components/icons';
import { fetchWikiSearch, WikiSearchEntry, WikiSearchKind } from '../wiki-search';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

const KINDS: { key: WikiSearchKind; label: string }[] = [
  { key: 'pets', label: '精灵' },
  { key: 'skills', label: '技能' },
  { key: 'items', label: '物品' },
  { key: 'eggs', label: '蛋' },
];
const LABELS: Record<WikiSearchKind, string> = { pets: '精灵', skills: '技能', items: '物品', eggs: '蛋' };
type Tab = 'all' | WikiSearchKind;
type Section = { kind: WikiSearchKind; title: string; data: WikiSearchEntry[] };

export default function SearchScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQuery = typeof params.q === 'string' ? params.q : '';
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery.trim());
  const [tab, setTab] = useState<Tab>('all');
  const [sections, setSections] = useState<Section[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<WikiSearchEntry | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 280);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (typeof params.q !== 'string' || !params.q) return;
    const timer = setTimeout(() => setQuery(params.q!), 0);
    return () => clearTimeout(timer);
  }, [params.q]);

  useEffect(() => {
    if (!debounced) {
      // 清空输入时只作废进行中的请求，不再同步 setState（避免多余的渲染）。
      requestId.current += 1;
      return;
    }
    const id = ++requestId.current;
    void (async () => {
      setLoading(true);
      setError('');
      setPage(1);
      try {
        if (tab === 'all') {
          const results = await Promise.all(KINDS.map(async (kind) => {
            try {
              const result = await fetchWikiSearch(kind.key, debounced, 1, 5);
              return { kind: kind.key, title: kind.label, data: result.entries };
            } catch {
              return { kind: kind.key, title: kind.label, data: [] as WikiSearchEntry[] };
            }
          }));
          if (requestId.current !== id) return;
          setSections(results.filter((section) => section.data.length > 0));
          setHasMore(false);
        } else {
          const result = await fetchWikiSearch(tab, debounced, 1, 20);
          if (requestId.current !== id) return;
          setSections(result.entries.length ? [{ kind: tab, title: LABELS[tab], data: result.entries }] : []);
          setHasMore(result.hasMore);
        }
      } catch (caught) {
        if (requestId.current !== id) return;
        setSections([]);
        setHasMore(false);
        setError(caught instanceof Error ? `搜索失败：${caught.message}` : '搜索失败。');
      } finally {
        if (requestId.current === id) setLoading(false);
      }
    })();
  }, [debounced, tab]);

  const loadMore = useCallback(async () => {
    if (tab === 'all' || moreBusy || !hasMore || !debounced) return;
    setMoreBusy(true);
    const id = requestId.current;
    try {
      const next = page + 1;
      const result = await fetchWikiSearch(tab, debounced, next, 20);
      if (requestId.current !== id) return;
      setPage(next);
      setHasMore(result.hasMore);
      setSections((current) => current.map((section) => section.kind === tab
        ? { ...section, data: [...section.data, ...result.entries.filter((entry) => !section.data.some((item) => item.id === entry.id))] }
        : section));
    } catch {
      setHasMore(false);
    } finally {
      setMoreBusy(false);
    }
  }, [debounced, hasMore, moreBusy, page, tab]);

  const visibleSections = useMemo(() => (debounced ? sections : []), [debounced, sections]);
  const total = useMemo(() => visibleSections.reduce((sum, section) => sum + section.data.length, 0), [visibleSections]);

  return (
    <Page>
      <PageHeader title="全局搜索" back />
      <View style={styles.searchBox}>
        <SearchIcon size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="搜精灵、技能、物品、蛋…"
          placeholderTextColor={colors.subtle}
          style={styles.input}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="全局搜索关键词"
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="清空搜索" hitSlop={8} onPress={() => setQuery('')} style={styles.clear}>
            <Text style={styles.clearText}>×</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.tabs}>
        {(['all', ...KINDS.map((kind) => kind.key)] as Tab[]).map((key) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            style={[styles.tab, tab === key && styles.tabActive]}>
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{key === 'all' ? '全部' : LABELS[key as WikiSearchKind]}</Text>
          </Pressable>
        ))}
      </View>

      <SectionList
        sections={visibleSections}
        keyExtractor={(item) => `${item.kind}-${item.id}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionCount}>{section.data.length}{tab === 'all' ? '+' : ''}</Text>
          </View>
        )}
        renderSectionFooter={({ section }) => tab === 'all' ? (
          <Pressable accessibilityRole="button" onPress={() => setTab(section.kind)} style={styles.moreRow}>
            <Text style={styles.moreText}>在「{section.title}」中查看全部</Text>
          </Pressable>
        ) : null}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${LABELS[item.kind]} ${item.name}`} onPress={() => setSelected(item)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
            {item.icon ? <CachedImage source={{ uri: item.icon }} style={styles.icon} /> : <View style={[styles.icon, styles.iconFallback]}><Text style={styles.iconFallbackText}>{item.name.slice(0, 1)}</Text></View>}
            <View style={styles.rowText}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>{item.subtitle || LABELS[item.kind]}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        )}
        ListEmptyComponent={!loading && debounced ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{error || '没有找到相关内容'}</Text>
            {!error ? <Text style={styles.emptyHint}>换个关键词试试，比如「国王球」「火红尾」。</Text> : null}
          </View>
        ) : null}
        ListFooterComponent={debounced && loading ? (
          <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.loadingText}>搜索中…</Text></View>
        ) : tab !== 'all' && hasMore ? (
          <Pressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.loadMore} disabled={moreBusy}>
            <Text style={styles.loadMoreText}>{moreBusy ? '加载中…' : '加载更多'}</Text>
          </Pressable>
        ) : debounced && total ? (
          <Text style={styles.endNote}>{tab === 'all' ? '以上为各分类前 5 条' : `共 ${total} 条`}</Text>
        ) : !debounced ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>搜精灵、技能、物品和蛋</Text>
            <Text style={styles.emptyHint}>支持名字关键词，结果可直接点开看基础资料。</Text>
          </View>
        ) : null}
      />

      <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭详情" style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
          <View accessibilityViewIsModal style={styles.sheet}>
            {selected ? <>
              <View style={styles.sheetHeading}>
                {selected.icon ? <CachedImage source={{ uri: selected.icon }} style={styles.sheetIcon} /> : null}
                <View style={styles.sheetTitleBox}>
                  <Text style={styles.sheetKind}>{LABELS[selected.kind]}</Text>
                  <Text style={styles.sheetName}>{selected.name}</Text>
                  <Text style={styles.sheetSubtitle}>{selected.subtitle}</Text>
                </View>
              </View>
              {selected.description ? <Text style={styles.sheetDescription}>{selected.description}</Text> : null}
              <View style={styles.detailGrid}>
                {selected.details.map((detail) => (
                  <View key={detail.label} style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{detail.label}</Text>
                    <Text style={styles.detailValue}>{detail.value}</Text>
                  </View>
                ))}
              </View>
              <Pressable accessibilityRole="button" onPress={() => setSelected(null)} style={styles.closeButton}>
                <Text style={styles.closeText}>关闭</Text>
              </Pressable>
            </> : null}
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 6, paddingHorizontal: 12, height: 44, borderRadius: radius.md, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line },
  input: { flex: 1, color: t.colors.ink, fontSize: font.body, paddingVertical: 0 },
  clear: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surfaceMuted },
  clearText: { color: t.colors.muted, fontSize: 16, lineHeight: 18, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 7, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
  tab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: t.colors.surfaceMuted },
  tabActive: { backgroundColor: t.colors.primary },
  tabText: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  tabTextActive: { color: t.colors.onPrimary, fontWeight: '900' },
  content: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 28 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, paddingBottom: 6 },
  sectionTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  sectionCount: { color: t.colors.subtle, fontSize: font.caption, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: t.colors.card, borderRadius: radius.md, marginBottom: 7, borderWidth: 1, borderColor: t.colors.lineSoft },
  rowPressed: { opacity: 0.7 },
  icon: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: t.colors.surfaceMuted },
  iconFallback: { alignItems: 'center', justifyContent: 'center' },
  iconFallbackText: { color: t.colors.muted, fontSize: font.subtitle, fontWeight: '900' },
  rowText: { flex: 1, gap: 3 },
  name: { color: t.colors.ink, fontSize: font.body, fontWeight: '800' },
  subtitle: { color: t.colors.muted, fontSize: font.caption },
  chevron: { color: t.colors.subtle, fontSize: 20, fontWeight: '300' },
  moreRow: { alignSelf: 'flex-start', paddingVertical: 4, paddingBottom: 10 },
  moreText: { color: t.colors.primary, fontSize: font.label, fontWeight: '800' },
  empty: { alignItems: 'center', paddingVertical: 46, gap: 8 },
  emptyTitle: { color: t.colors.ink, fontSize: font.body, fontWeight: '800' },
  emptyHint: { color: t.colors.muted, fontSize: font.label, textAlign: 'center', lineHeight: 18 },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 20 },
  loadingText: { color: t.colors.muted, fontSize: font.label },
  loadMore: { alignItems: 'center', paddingVertical: 14 },
  loadMoreText: { color: t.colors.primary, fontSize: font.label, fontWeight: '800' },
  endNote: { textAlign: 'center', color: t.colors.subtle, fontSize: font.caption, paddingVertical: 14 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: t.colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: t.colors.lineSoft, padding: 18, gap: 12, ...t.shadows.overlay },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetIcon: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: t.colors.surfaceMuted },
  sheetTitleBox: { flex: 1, gap: 2 },
  sheetKind: { color: t.colors.subtle, fontSize: font.caption, fontWeight: '800' },
  sheetName: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  sheetSubtitle: { color: t.colors.muted, fontSize: font.label },
  sheetDescription: { color: t.colors.primaryDark, fontSize: font.label, lineHeight: 19 },
  detailGrid: { gap: 8 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.line, paddingTop: 8 },
  detailLabel: { width: 74, color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  detailValue: { flex: 1, color: t.colors.ink, fontSize: font.label, fontWeight: '600', lineHeight: 18 },
  closeButton: { alignItems: 'center', paddingVertical: 11, borderRadius: radius.md, backgroundColor: t.colors.surfaceMuted },
  closeText: { color: t.colors.primaryDark, fontSize: font.body, fontWeight: '800' },
});