// One account: totals, month filter, search, and every entry with running balance.
import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { compareEntries, useData } from '../../lib/store';
import { MONTHS_LONG, money, moneyPlain, showDate } from '../../lib/format';
import { shareExcel } from '../../lib/excel';
import { BigButton, C, Card, Input } from '../../components/ui';

export default function LedgerScreen() {
  const { id } = useLocalSearchParams();
  const { data } = useData();
  const insets = useSafeAreaInsets();
  const ledger = data.ledgers.find((l) => l.id === id);

  const now = new Date();
  const [month, setMonth] = useState(null); // null = all time, else { y, m }
  const [search, setSearch] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);

  const all = useMemo(() => {
    const list = data.entries.filter((e) => e.ledgerId === id).sort(compareEntries);
    const out = [];
    for (const e of list) {
      const prev = out.length ? out[out.length - 1].balance : 0;
      out.push({ ...e, balance: prev + (e.income || 0) - (e.expense || 0) });
    }
    return out;
  }, [data.entries, id]);

  const view = useMemo(() => {
    const prefix = month ? `${month.y}-${String(month.m).padStart(2, '0')}` : '';
    const q = search.trim().toLowerCase();
    let list = all.filter(
      (e) =>
        (!prefix || (e.date || '').startsWith(prefix)) &&
        (!q ||
          (e.particulars || '').toLowerCase().includes(q) ||
          (e.note || '').toLowerCase().includes(q) ||
          String(e.billNo || '').toLowerCase().includes(q) ||
          String(e.income || e.expense).includes(q))
    );
    let income = 0;
    let expense = 0;
    for (const e of list) {
      income += e.income || 0;
      expense += e.expense || 0;
    }
    // Balance at the end of the chosen month (or overall).
    let endBalance = all.length ? all[all.length - 1].balance : 0;
    if (prefix) {
      const upTo = all.filter((e) => (e.date || '') <= `${prefix}-31`);
      endBalance = upTo.length ? upTo[upTo.length - 1].balance : 0;
    }
    if (newestFirst) list = [...list].reverse();
    return { list, income, expense, endBalance };
  }, [all, month, search, newestFirst]);

  if (!ledger) {
    return (
      <View style={{ padding: 20 }}>
        <Text style={{ fontSize: 18 }}>This account was deleted.</Text>
      </View>
    );
  }

  const moveMonth = (delta) => {
    if (!month) {
      setMonth({ y: now.getFullYear(), m: now.getMonth() + 1 });
      return;
    }
    const cur = month;
    let m = cur.m + delta;
    let y = cur.y;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    setMonth({ y, m });
  };

  const exportThis = async () => {
    try {
      await shareExcel([ledger], data.entries.filter((e) => e.ledgerId === id), ledger.name);
    } catch (e) {
      Alert.alert('Could not make Excel file', String(e.message || e));
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: ledger.name,
          headerRight: () => (
            <Pressable onPress={() => router.push(`/ledger-edit?id=${id}`)} hitSlop={12} style={{ paddingHorizontal: 8 }}>
              <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Edit</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={view.list}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 110 + insets.bottom }}
        ListHeaderComponent={
          <View>
            {ledger.name.length > 22 ? <Text style={s.fullName}>{ledger.name}</Text> : null}
            {(ledger.phone || ledger.note) ? (
              <Text style={s.info}>
                {ledger.phone ? `📞 ${ledger.phone}` : ''}
                {ledger.phone && ledger.note ? '\n' : ''}
                {ledger.note || ''}
              </Text>
            ) : null}

            <Card style={{ marginBottom: 12 }}>
              <Text style={s.balLabel}>{month ? `Balance at end of ${MONTHS_LONG[month.m - 1]} ${month.y}` : 'Balance'}</Text>
              <Text style={[s.balBig, { color: view.endBalance < 0 ? C.expense : C.income }]}>
                {money(view.endBalance)}
              </Text>
              <View style={s.totals}>
                <View style={[s.totalBox, { backgroundColor: C.incomeBg }]}>
                  <Text style={s.totalLabel}>Money In</Text>
                  <Text style={[s.totalVal, { color: C.income }]}>{money(view.income)}</Text>
                </View>
                <View style={[s.totalBox, { backgroundColor: C.expenseBg }]}>
                  <Text style={s.totalLabel}>Money Out</Text>
                  <Text style={[s.totalVal, { color: C.expense }]}>{money(view.expense)}</Text>
                </View>
              </View>
            </Card>

            <View style={s.monthRow}>
              <Pressable style={s.arrow} onPress={() => moveMonth(-1)} hitSlop={8}>
                <Text style={s.arrowText}>‹</Text>
              </Pressable>
              <Pressable style={s.monthBox} onPress={() => setMonth(month ? null : { y: now.getFullYear(), m: now.getMonth() + 1 })}>
                <Text style={s.monthText}>{month ? `${MONTHS_LONG[month.m - 1]} ${month.y}` : 'All time'}</Text>
                <Text style={s.monthHint}>{month ? 'tap to show all' : 'tap to see one month'}</Text>
              </Pressable>
              <Pressable style={s.arrow} onPress={() => moveMonth(1)} hitSlop={8}>
                <Text style={s.arrowText}>›</Text>
              </Pressable>
            </View>

            <Input placeholder="Search…" value={search} onChangeText={setSearch} style={{ marginBottom: 8 }} />
            <Pressable onPress={() => setNewestFirst(!newestFirst)} style={{ paddingVertical: 8 }}>
              <Text style={s.sort}>
                {view.list.length} entries · {newestFirst ? 'Newest first ⇅' : 'Oldest first ⇅'}
              </Text>
            </Pressable>
          </View>
        }
        ListEmptyComponent={<Text style={s.none}>No entries here yet.</Text>}
        renderItem={({ item: e }) => {
          const isIn = (e.income || 0) > 0 && !(e.expense > 0);
          const both = e.income > 0 && e.expense > 0;
          return (
            <Card style={s.entry} onPress={() => router.push(`/entry?id=${e.id}`)}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={s.date}>{showDate(e.date)}</Text>
                <Text style={s.part}>{e.particulars || '—'}</Text>
                {(e.billNo || e.note) ? (
                  <Text style={s.small}>
                    {e.billNo ? `Bill ${e.billNo}` : ''}
                    {e.billNo && e.note ? ' · ' : ''}
                    {e.note || ''}
                  </Text>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                {both ? (
                  <>
                    <Text style={[s.amt, { color: C.income }]}>+{moneyPlain(e.income)}</Text>
                    <Text style={[s.amt, { color: C.expense }]}>−{moneyPlain(e.expense)}</Text>
                  </>
                ) : (
                  <Text style={[s.amt, { color: isIn ? C.income : C.expense }]}>
                    {isIn ? '+' : '−'}
                    {moneyPlain(isIn ? e.income : e.expense)}
                  </Text>
                )}
                <Text style={s.runBal}>Bal {moneyPlain(e.balance)}</Text>
              </View>
            </Card>
          );
        }}
        ListFooterComponent={
          view.list.length ? (
            <BigButton title="Send this account as Excel" outline small onPress={exportThis} style={{ marginTop: 8 }} />
          ) : null
        }
      />
      <View style={[s.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <BigButton
          title="+ Money In"
          color={C.income}
          style={{ flex: 1 }}
          onPress={() => router.push(`/entry?ledgerId=${id}&kind=in`)}
        />
        <BigButton
          title="− Money Out"
          color={C.expense}
          style={{ flex: 1 }}
          onPress={() => router.push(`/entry?ledgerId=${id}&kind=out`)}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fullName: { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 8 },
  info: { fontSize: 17, color: C.muted, marginBottom: 10, lineHeight: 24 },
  balLabel: { fontSize: 16, color: C.muted },
  balBig: { fontSize: 34, fontWeight: '800', marginTop: 2 },
  totals: { flexDirection: 'row', gap: 10, marginTop: 12 },
  totalBox: { flex: 1, borderRadius: 10, padding: 10 },
  totalLabel: { fontSize: 15, color: C.muted },
  totalVal: { fontSize: 19, fontWeight: '800', marginTop: 2 },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 8 },
  arrow: {
    width: 54,
    height: 58,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: { fontSize: 34, color: C.primary, fontWeight: '700', marginTop: -4 },
  monthBox: {
    flex: 1,
    height: 58,
    borderRadius: 12,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: { fontSize: 19, fontWeight: '800', color: C.primary },
  monthHint: { fontSize: 13, color: C.muted },
  sort: { fontSize: 16, color: C.muted, fontWeight: '600' },
  none: { fontSize: 18, color: C.muted, textAlign: 'center', marginTop: 30 },
  entry: { flexDirection: 'row', marginBottom: 8, paddingVertical: 12 },
  date: { fontSize: 15, color: C.muted, fontWeight: '600' },
  part: { fontSize: 19, color: C.text, fontWeight: '600', marginTop: 2 },
  small: { fontSize: 15, color: C.muted, marginTop: 3 },
  amt: { fontSize: 20, fontWeight: '800' },
  runBal: { fontSize: 14, color: C.muted, marginTop: 4 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
});
