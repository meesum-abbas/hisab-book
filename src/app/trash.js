// Recently deleted: entries and accounts deleted in the last 60 days, ready to bring back.
import React from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TRASH_DAYS, useData } from '../lib/store';
import { money, showDate, toYMD } from '../lib/format';
import { BigButton, C, Card } from '../components/ui';

function describe(item) {
  const n = item.entries.length;
  if (item.kind === 'entry') {
    const e = item.entries[0] || {};
    return {
      title: e.particulars || 'Entry',
      lines: [
        `${e.income ? 'Money in ' + money(e.income) : ''}${e.income && e.expense ? ' · ' : ''}${e.expense ? 'Money out ' + money(e.expense) : ''}`,
        `Account: ${item.ledgers[0]?.name || '—'}${e.date ? ' · ' + showDate(e.date) : ''}`,
      ],
    };
  }
  if (item.kind === 'ledger') {
    return { title: `Account: ${item.ledgers[0]?.name || ''}`, lines: [n === 1 ? '1 entry' : `${n} entries`] };
  }
  return {
    title: 'Old data replaced by an Excel file',
    lines: [`${item.ledgers.length} accounts, ${n} entries (kept for 14 days)`],
  };
}

export default function Trash() {
  const { data, restoreFromTrash } = useData();
  const insets = useSafeAreaInsets();
  const items = data.trash || [];

  const bringBack = (item) => {
    const d = describe(item);
    Alert.alert('Bring this back?', d.title, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, bring back',
        onPress: () => {
          restoreFromTrash(item.id);
          Alert.alert('Done ✓', 'It is back in your accounts.');
        },
      },
    ]);
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(t) => t.id}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom }}
      ListHeaderComponent={
        <Text style={s.intro}>
          Things you delete stay here for {TRASH_DAYS} days. Tap “Bring back” to put them back.
        </Text>
      }
      ListEmptyComponent={<Text style={s.empty}>Nothing deleted.</Text>}
      renderItem={({ item }) => {
        const d = describe(item);
        return (
          <Card style={{ marginBottom: 10 }}>
            <Text style={s.title}>{d.title}</Text>
            {d.lines.filter(Boolean).map((l, i) => (
              <Text key={i} style={s.line}>
                {l}
              </Text>
            ))}
            <View style={s.row}>
              <Text style={s.when}>Deleted {showDate(toYMD(new Date(item.deletedAt)))}</Text>
              <BigButton small title="Bring back" onPress={() => bringBack(item)} style={{ minWidth: 150 }} />
            </View>
          </Card>
        );
      }}
    />
  );
}

const s = StyleSheet.create({
  intro: { fontSize: 17, color: C.text, marginBottom: 14, lineHeight: 24 },
  empty: { fontSize: 18, color: C.muted, textAlign: 'center', marginTop: 40 },
  title: { fontSize: 19, fontWeight: '800', color: C.text },
  line: { fontSize: 16, color: C.muted, marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, gap: 10 },
  when: { fontSize: 15, color: C.muted, flex: 1 },
});
