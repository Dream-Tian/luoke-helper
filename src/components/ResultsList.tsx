import React, { useMemo } from 'react';
import { FlatList, LayoutChangeEvent, StyleProp, View, ViewStyle } from 'react-native';
import { EntranceView } from './motion';

type ResultsListProps<T> = {
  items: T[];
  columns: number;
  itemKey: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  header: React.ReactElement;
  footer?: React.ReactElement;
  empty: React.ReactElement;
  columnGap: number;
  rowGap: number;
  rowStyle: StyleProp<ViewStyle>;
  contentContainerStyle: StyleProp<ViewStyle>;
  onLayout: (event: LayoutChangeEvent) => void;
};

// Virtualize whole rows so cards with different text heights retain their existing layout.
export function ResultsList<T>({ items, columns, itemKey, renderItem, header, footer, empty, columnGap, rowGap, rowStyle, contentContainerStyle, onLayout }: ResultsListProps<T>) {
  const rows = useMemo(() => {
    const result: T[][] = [];
    for (let index = 0; index < items.length; index += columns) result.push(items.slice(index, index + columns));
    return result;
  }, [items, columns]);
  return <FlatList
    style={{ flex: 1 }}
    data={rows}
    keyExtractor={(row) => itemKey(row[0])}
    onLayout={onLayout}
    contentContainerStyle={contentContainerStyle}
    keyboardShouldPersistTaps="handled"
    showsVerticalScrollIndicator={false}
    initialNumToRender={6}
    maxToRenderPerBatch={6}
    windowSize={7}
    ListHeaderComponent={header}
    ListFooterComponent={footer}
    ListEmptyComponent={empty}
    renderItem={({ item: row, index }) => (
      <EntranceView delay={Math.min(index, 10) * 35} style={rowStyle}>
        <View style={{ flexDirection: 'row', gap: columnGap, paddingBottom: rowGap }}>
          {row.map((item) => <React.Fragment key={itemKey(item)}>{renderItem(item)}</React.Fragment>)}
        </View>
      </EntranceView>
    )}
  />;
}
