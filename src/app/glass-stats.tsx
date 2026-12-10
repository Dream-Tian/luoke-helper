import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, Chip, Page, PageHeader, Panel } from '../components/ui';
import { glassCatalog } from '../glass';
import privateConfig from '../private-config.json';
import {
  GlassCardEntry, GlassCardSelection, GlassRecord, PetSearchItem, cardKey,
  loadGlassRecords, saveGlassRecords, searchPets, setRecordCards, upsertRecord,
} from '../glass-store';
import { GlassCardSwatch } from '../components/GlassCardSwatch';
import { CachedImage } from '../components/CachedImage';
import { SearchIcon } from '../components/icons';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

type PickedPet = { name: string; speciesId?: string; handbookNo?: string; icon?: string };

export default function GlassStatsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [records, setRecords] = useState<GlassRecord[]>([]);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [readState, setReadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const writing = useRef(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<GlassRecord | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchProgress] = useState(() => new Animated.Value(0));
  const searchRef = useRef<TextInput>(null);

  const toggleSearch = () => {
    const next = !searchActive;
    setSearchActive(next);
    Animated.timing(searchProgress, { toValue: next ? 1 : 0, duration: 200, useNativeDriver: false }).start();
    if (next) setTimeout(() => searchRef.current?.focus(), 180);
    else { searchRef.current?.blur(); setSearchQuery(''); }
  };
  useEffect(() => {
    let alive = true;
    loadGlassRecords().then((loaded) => {
      if (alive) { setRecords(loaded); setReadState('ready'); }
    }, () => { if (alive) setReadState('error'); });
    return () => { alive = false; };
  }, [loadAttempt]);

  const speciesCount = records.length;
  const cardCount = useMemo(() => records.reduce((sum, record) => sum + record.cards.reduce((s, entry) => s + entry.count, 0), 0), [records]);
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim();
    return q ? records.filter((record) => record.name.includes(q)) : records;
  }, [records, searchQuery]);

  const update = useCallback(async (next: GlassRecord[]) => {
    if (readState !== 'ready' || writing.current) return false;
    writing.current = true;
    try {
      await saveGlassRecords(next);
      setRecords(next);
      return true;
    } catch {
      Alert.alert('保存失败', '炫彩记录没有保存，请检查设备空间后重试。');
      return false;
    } finally {
      writing.current = false;
    }
  }, [readState]);

  const openAdd = () => { setEditing(null); setSheetKey((key) => key + 1); setSheetOpen(true); };
  const openEdit = (record: GlassRecord) => { setEditing(record); setSheetKey((key) => key + 1); setSheetOpen(true); };

  const removeRecord = (record: GlassRecord) => {
    Alert.alert('删除这只精灵？', `将删除「${record.name}」的全部 ${record.cards.reduce((s, e) => s + e.count, 0)} 张色卡记录。`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => update(records.filter((entry) => entry.id !== record.id)) },
    ]);
  };

  return <Page>
    <PageHeader title="炫彩统计" back />
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Panel variant="hero" style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.title}>炫彩收藏</Text>
          <ActionButton title="＋ 添加" onPress={openAdd} disabled={readState !== 'ready'} compact />
        </View>
        <View style={styles.factRow}>
          <Text style={styles.fact}>{speciesCount} <Text style={styles.factLabel}>种精灵</Text></Text>
          <Text style={styles.fact}>{cardCount} <Text style={styles.factLabel}>张色卡</Text></Text>
        </View>
      </Panel>

      {readState !== 'ready' ? <Panel style={styles.empty}>
        <Text style={styles.emptyHint}>{readState === 'error' ? '无法读取原有炫彩记录，未覆盖本机数据。' : '正在读取本机记录…'}</Text>
        {readState === 'error' && <ActionButton title="重新读取" compact onPress={() => { setReadState('loading'); setLoadAttempt((n) => n + 1); }} />}
      </Panel> : records.length ? <Panel>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>我的收藏</Text>
          <View style={styles.searchCluster}>
            <Pressable accessibilityRole="button" accessibilityLabel={searchActive ? '收起搜索' : '搜索'} hitSlop={8} onPress={toggleSearch}>
              <SearchIcon size={18} />
            </Pressable>
            <Animated.View pointerEvents={searchActive ? 'auto' : 'none'} style={[styles.searchFieldWrap, {
              width: searchProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 150] }),
              opacity: searchProgress,
            }]}>
              <TextInput
                ref={searchRef}
                style={styles.searchField}
                placeholder="搜索精灵名称"
                placeholderTextColor={colors.muted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
              />
            </Animated.View>
          </View>
        </View>
        {filteredRecords.map((record) => <RecordRow
          key={record.id}
          record={record}
          onEdit={() => openEdit(record)}
          onRemove={() => removeRecord(record)}
        />)}
        {searchQuery.trim() && filteredRecords.length === 0
          ? <Text style={styles.searchEmpty}>没有找到匹配的精灵</Text>
          : null}
      </Panel> : <Panel style={styles.empty}>
        <Text style={styles.emptyTitle}>还没有登记炫彩精灵</Text>
        <Text style={styles.emptyHint}>点上方「添加」，输入精灵名称并挑选色卡即可开始记录。</Text>
      </Panel>}
    </ScrollView>
    <PetSheet
      key={sheetKey}
      visible={sheetOpen}
      editing={editing}
      onClose={() => setSheetOpen(false)}
      onSave={async (picked, cards) => {
        const saved = await update(editing ? setRecordCards(records, editing.id, cards) : upsertRecord(records, { ...picked, cards }));
        if (saved) setSheetOpen(false);
      }}
    />
  </Page>;
}

function RecordRow({ record, onEdit, onRemove }: {
  record: GlassRecord;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const total = record.cards.reduce((sum, entry) => sum + entry.count, 0);
  return <View style={styles.recordRow}>
    <View style={styles.petColumn}>
      <Text style={styles.petName} numberOfLines={2}>{record.name}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`编辑 ${record.name} 的色卡`} hitSlop={6} onPress={onEdit}>
        <View style={styles.petBadgeWrap}>
          {record.icon
            ? <CachedImage source={{ uri: record.icon }} style={styles.petImage} contentFit="cover" />
            : <View style={[styles.petImage, styles.petImagePlaceholder]}><Text style={styles.petImagePlaceholderText}>?</Text></View>}
          <View style={styles.countBadge}><Text style={styles.countBadgeText}>{total}</Text></View>
        </View>
      </Pressable>
    </View>
    <View style={styles.cardsColumn}>
      <View style={styles.cardsHeader}>
        <Text style={styles.cardsHint}>{total} 张色卡</Text>
        <Pressable accessibilityRole="button" hitSlop={6} onPress={onRemove}>
          <Text style={styles.removeText}>删除</Text>
        </Pressable>
      </View>
      <View style={styles.cardsWrap}>
        {record.cards.map((entry) => (
          <View key={cardKey(entry.card)} style={styles.cardTileWrap}>
            <GlassCardSwatch card={entry.card} style={styles.cardTile} />
            {entry.count > 1 ? <View style={styles.cardCountBadge}><Text style={styles.cardCountBadgeText}>{entry.count}</Text></View> : null}
          </View>
        ))}
      </View>
    </View>
  </View>;
}

function PetSheet({ visible, editing, onClose, onSave }: {
  visible: boolean;
  editing: GlassRecord | null;
  onClose: () => void;
  onSave: (picked: PickedPet, cards: GlassCardEntry[]) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<PickedPet | null>(() => editing ? {
    name: editing.name, speciesId: editing.speciesId, handbookNo: editing.handbookNo, icon: editing.icon,
  } : null);
  const [suggestions, setSuggestions] = useState<PetSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [particleId, setParticleId] = useState(1);
  const [counts, setCounts] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    editing?.cards.forEach((entry) => { init[cardKey(entry.card)] = entry.count; });
    return init;
  });
  const requestId = useRef(0);

  useEffect(() => {
    const keyword = query.trim();
    if (!visible || editing || keyword.length < 2 || picked?.name === keyword) return;
    const id = ++requestId.current;
    const timer = setTimeout(() => {
      setSearching(true);
      searchPets(keyword, privateConfig.apiKey)
        .then((items) => { if (requestId.current === id) { setSuggestions(items); setSearchError(''); } })
        .catch((error: Error) => { if (requestId.current === id) setSearchError(error.message); })
        .finally(() => { if (requestId.current === id) setSearching(false); });
    }, 400);
    return () => clearTimeout(timer);
  }, [query, picked, visible, editing]);

  const totalSelected = Object.values(counts).reduce((sum, count) => sum + count, 0);

  const step = (card: GlassCardSelection, delta: number) => {
    setCounts((prev) => {
      const key = cardKey(card);
      const next = Math.max(0, (prev[key] ?? 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[key];
      else copy[key] = next;
      return copy;
    });
  };

  const submit = () => {
    const cards = Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([key, count]) => ({ card: keyToCard(key), count }))
      .filter((entry): entry is GlassCardEntry => Boolean(entry.card));
    if (!cards.length) return;
    if (editing) {
      onSave({ name: editing.name, speciesId: editing.speciesId, handbookNo: editing.handbookNo, icon: editing.icon }, cards);
      return;
    }
    const name = picked?.name || query.trim();
    if (!name) return;
    onSave({ name, speciesId: picked?.speciesId, handbookNo: picked?.handbookNo, icon: picked?.icon }, cards);
  };

  const renderSwatch = (card: GlassCardSelection, label: string) => {
    const key = cardKey(card);
    const count = counts[key] ?? 0;
    return (
      <View key={key} style={[styles.swatchCell, count > 0 && styles.swatchCellActive]}>
        <GlassCardSwatch card={card} style={styles.swatchTile} />
        <Text style={styles.swatchName} numberOfLines={1}>{label}</Text>
        <View style={styles.stepperRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="减少" disabled={count === 0} hitSlop={4}
            onPress={() => step(card, -1)} style={[styles.stepBtn, count === 0 && styles.stepBtnDisabled]}>
            <Text style={styles.stepBtnText}>−</Text>
          </Pressable>
          <Text style={styles.stepCount}>{count}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="增加" hitSlop={4}
            onPress={() => step(card, 1)} style={styles.stepBtn}>
            <Text style={styles.stepBtnText}>＋</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <View style={styles.sheetBackdrop}>
      <Pressable style={styles.backdropTouch} accessibilityRole="button" accessibilityLabel="关闭" onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.card }]}>
        <View style={styles.sheetGrip} />
        <Text style={styles.sheetTitle}>{editing ? '编辑炫彩精灵' : '添加炫彩精灵'}</Text>

        {editing ? <View style={styles.editHeader}>
          {editing.icon
            ? <CachedImage source={{ uri: editing.icon }} style={styles.editIcon} contentFit="cover" />
            : <View style={[styles.editIcon, styles.petImagePlaceholder]}><Text style={styles.petImagePlaceholderText}>?</Text></View>}
          <Text style={styles.editName} numberOfLines={1}>{editing.name}</Text>
        </View> : <>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              placeholder="输入精灵名称，如：海豹战士"
              placeholderTextColor={colors.muted}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
            />
            {searching ? <ActivityIndicator color={colors.primary} style={styles.searchSpinner} /> : null}
          </View>
          {picked ? <Text style={styles.pickedText}>已选择：{picked.name}{picked.handbookNo ? `（图鉴 #${picked.handbookNo}）` : picked.speciesId ? `（#${picked.speciesId}）` : ''}</Text> : null}
          {searchError ? <Text style={styles.searchError}>{searchError}</Text> : null}
          {suggestions.length && !picked ? <View style={styles.suggestionList}>
            {suggestions.map((item) => (
              <Pressable key={item.petId} accessibilityRole="button" style={styles.suggestionRow}
                onPress={() => { setPicked({ name: item.name, speciesId: item.petId, handbookNo: item.handbookNo, icon: item.icon }); setSuggestions([]); }}>
                {item.icon ? <CachedImage source={{ uri: item.icon }} style={styles.suggestionIcon} contentFit="cover" /> : <View style={styles.suggestionIcon} />}
                <Text style={styles.suggestionName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.suggestionId}>{item.handbookNo ? `#${item.handbookNo}` : item.petId}</Text>
              </Pressable>
            ))}
          </View> : null}
        </>}

        <Text style={styles.pickerLabel}>粒子</Text>
        <View style={styles.particleRow}>
          {glassCatalog.particles.map((particle) => (
            <Chip key={particle.id} label={particle.name} selected={particleId === particle.id}
              onPress={() => setParticleId(particle.id)} />
          ))}
        </View>

        <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.pickerContent} showsVerticalScrollIndicator={false}>
          <Text style={styles.pickerLabel}>常规配色（39）</Text>
          <View style={styles.swatchGrid}>
            {glassCatalog.colors.map((color) => renderSwatch(
              { kind: 'common', colorId: color.id, particleId }, color.name,
            ))}
          </View>
          <Text style={styles.pickerLabel}>隐藏炫彩</Text>
          <View style={styles.swatchGrid}>
            {glassCatalog.hidden.filter((hidden) => hidden.id !== 4).map((hidden) => renderSwatch(
              { kind: 'hidden', hiddenId: hidden.id },
              `${hidden.name}${hidden.resident ? ' · 常驻' : hidden.season ? ` · S${hidden.season}` : ''}`,
            ))}
          </View>
        </ScrollView>

        <View style={styles.sheetActions}>
          <Text style={styles.selectedCount}>已选 {totalSelected} 张</Text>
          <View style={styles.sheetButtons}>
            <ActionButton title={totalSelected ? '清空' : '取消'} tone="quiet" compact
              onPress={() => { if (totalSelected) setCounts({}); else onClose(); }} />
            <ActionButton title={editing ? '保存' : '添加'} compact disabled={!totalSelected} onPress={submit} />
          </View>
        </View>
      </View>
    </View>
  </Modal>;
}

/** 把持久化的 key 反解成色卡选择对象；仅用于提交阶段，解析失败则丢弃。 */
function keyToCard(key: string): GlassCardSelection | undefined {
  if (key.startsWith('h')) {
    const hiddenId = Number(key.slice(1));
    return Number.isSafeInteger(hiddenId) ? { kind: 'hidden', hiddenId } : undefined;
  }
  const match = /^c(\d+)p(\d+)$/.exec(key);
  if (!match) return undefined;
  const colorId = Number(match[1]);
  const particleId = Number(match[2]);
  if (!Number.isSafeInteger(colorId) || !Number.isSafeInteger(particleId)) return undefined;
  return { kind: 'common', colorId, particleId };
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { padding: 12, gap: 10, paddingBottom: 24 },
  hero: { padding: 14, gap: 10 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  factRow: { flexDirection: 'row', gap: 16 },
  fact: { color: t.colors.ink, fontSize: font.display, fontWeight: '900', fontVariant: ['tabular-nums'] },
  factLabel: { color: t.colors.muted, fontSize: font.label, fontWeight: '600' },
  sectionTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  searchCluster: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  searchFieldWrap: { overflow: 'hidden' },
  searchField: { width: 150, height: 38, borderRadius: radius.pill, backgroundColor: t.colors.surface,
    color: t.colors.ink, fontSize: font.body, paddingHorizontal: 12, paddingVertical: 0, textAlignVertical: 'center' },
  searchEmpty: { color: t.colors.muted, fontSize: font.meta, textAlign: 'center', paddingVertical: 16 },
  empty: { alignItems: 'center', paddingVertical: 30 },
  emptyTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  emptyHint: { color: t.colors.muted, fontSize: font.meta, lineHeight: 18, textAlign: 'center', marginTop: 6 },

  recordRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.colors.lineSoft },
  petColumn: { width: 56, alignItems: 'center', gap: 2 },
  petBadgeWrap: { width: 48, height: 48 },
  petImage: { width: 48, height: 48, borderRadius: 14, backgroundColor: t.colors.surface },
  petImagePlaceholder: { alignItems: 'center', justifyContent: 'center' },
  petImagePlaceholderText: { color: t.colors.muted, fontSize: font.title, fontWeight: '900' },
  countBadge: { position: 'absolute', top: -5, right: -7, minWidth: 19, height: 19, borderRadius: 10,
    backgroundColor: t.colors.rose, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
    borderWidth: 2, borderColor: t.colors.card },
  countBadgeText: { color: t.colors.onPrimary, fontSize: 10, fontWeight: '900', fontVariant: ['tabular-nums'] },
  cardsColumn: { flex: 1, gap: 4 },
  cardsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardsHint: { color: t.colors.muted, fontSize: font.caption, fontWeight: '600' },
  petName: { color: t.colors.ink, fontSize: font.label, fontWeight: '800', textAlign: 'center', maxWidth: 56 },
  removeText: { color: t.colors.red, fontSize: font.caption, fontWeight: '700' },
  cardsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  cardTileWrap: { width: 72, height: 44 },
  cardTile: { width: 72, height: 44, borderRadius: 10 },
  cardCountBadge: { position: 'absolute', top: -5, right: -5, minWidth: 17, height: 17, borderRadius: 9,
    backgroundColor: t.colors.rose, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
    borderWidth: 1.5, borderColor: t.colors.card },
  cardCountBadgeText: { color: t.colors.onPrimary, fontSize: 9, fontWeight: '900', fontVariant: ['tabular-nums'] },

  sheetBackdrop: { flex: 1, justifyContent: 'flex-end' },
  backdropTouch: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 8, paddingHorizontal: 14, height: '86%' },
  sheetGrip: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: t.colors.line, marginBottom: 10 },
  sheetTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900', marginBottom: 10 },
  editHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  editIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: t.colors.surface },
  editName: { flex: 1, color: t.colors.ink, fontSize: font.body, fontWeight: '800' },
  searchRow: { flexDirection: 'row', alignItems: 'center' },
  searchInput: { flex: 1, minHeight: 42, borderRadius: radius.sm, backgroundColor: t.colors.surface,
    color: t.colors.ink, fontSize: font.body, paddingHorizontal: 12 },
  searchSpinner: { marginLeft: 8 },
  pickedText: { color: t.colors.greenDark, fontSize: font.label, fontWeight: '700', marginTop: 6 },
  searchError: { color: t.colors.red, fontSize: font.label, marginTop: 6 },
  suggestionList: { marginTop: 6, borderRadius: radius.sm, backgroundColor: t.colors.surface, overflow: 'hidden' },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10,
    borderBottomWidth: 1, borderBottomColor: t.colors.lineSoft },
  suggestionIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: t.colors.surfaceMuted },
  suggestionName: { flex: 1, color: t.colors.ink, fontSize: font.label, fontWeight: '700' },
  suggestionId: { color: t.colors.muted, fontSize: font.caption, fontVariant: ['tabular-nums'] },
  pickerLabel: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '900', marginTop: 12, marginBottom: 6 },
  particleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pickerScroll: { flex: 1, marginTop: 2 },
  pickerContent: { paddingBottom: 12 },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  swatchCell: { width: 88, borderRadius: radius.sm, borderWidth: 2, borderColor: 'transparent', padding: 4, alignItems: 'center' },
  swatchCellActive: { borderColor: t.colors.rose, backgroundColor: t.colors.roseSoft },
  swatchTile: { width: 78, height: 46, borderRadius: 9 },
  swatchName: { color: t.colors.muted, fontSize: 10, marginTop: 3, maxWidth: 78 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  stepBtn: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  stepBtnDisabled: { opacity: 0.3 },
  stepBtnText: { color: t.colors.ink, fontSize: 15, fontWeight: '800', lineHeight: 17 },
  stepCount: { minWidth: 16, textAlign: 'center', color: t.colors.ink, fontSize: font.label, fontWeight: '900', fontVariant: ['tabular-nums'] },
  sheetActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.colors.lineSoft },
  selectedCount: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  sheetButtons: { flexDirection: 'row', gap: 8 },
});
