// Home: list of accounts (ledgers) with their balance.
import React, { useMemo, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData, ledgerStats } from '../lib/store';
import { money, showDate, toYMD } from '../lib/format';
import { BigButton, C, Card, Input } from '../components/ui';
import { pickAndReadExcel } from '../lib/excel';

const BACKUP_REMIND_DAYS = 7;

export default function Home() {
  const { data, importLedgers } = useData();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const byLedger = {};
    for (const e of data.entries) (byLedger[e.ledgerId] ||= []).push(e);
    const q = search.trim().toLowerCase();
    return data.ledgers
      .filter((l) => !q || l.name.toLowerCase().includes(q) || (l.phone || '').includes(q))
      .map((l) => ({ ledger: l, stats: ledgerStats(byLedger[l.id] || []) }))
      .sort((a, b) => (b.stats.lastDate || '').localeCompare(a.stats.lastDate || '') || a.ledger.name.localeCompare(b.ledger.name));
  }, [data, search]);

  const [now] = useState(() => Date.now());
  const needsBackup =
    data.entries.length > 0 &&
    (!data.lastExportAt || now - data.lastExportAt > BACKUP_REMIND_DAYS * 86400000);

  // New phone, reinstalled app or cleared storage: bring everything back from a backup file.
  const restore = async () => {
    try {
      const res = await pickAndReadExcel();
      if (!res) return;
      if (!res.ledgers.length) {
        Alert.alert('Nothing found', 'This file has no accounts in it. Choose a "Hisaab Book backup" file.');
        return;
      }
      const n = res.ledgers.reduce((t, l) => t + l.entries.length, 0);
      Alert.alert('Bring back this data?', `${res.ledgers.length} accounts with ${n} entries from "${res.fileName}".`, [
        { text: 'No', style: 'cancel' },
        { text: 'Yes, bring back', onPress: () => importLedgers(res.ledgers, false) },
      ]);
    } catch (e) {
      Alert.alert('Could not open file', String(e.message || e));
    }
  };

  if (!data.ledgers.length) {
    return (
      <View style={[s.empty, { paddingBottom: insets.bottom + 20 }]}>
        <Text style={s.welcome}>Assalam-o-Alaikum!</Text>
        <Text style={s.welcomeText}>
          Keep all your income and expenses here, just like your Excel sheet.{'\n\n'}
          Start by making an account (for example: “Mumtaz Baji”, “Saleem Rent”, “Home Expenses”),
          or open your old Excel file.
        </Text>
        <BigButton title="+ Make a new account" onPress={() => router.push('/ledger-edit')} style={{ marginTop: 24 }} />
        <BigButton title="Open Excel file" outline onPress={() => router.push('/backup')} style={{ marginTop: 14 }} />
        <Text style={[s.welcomeText, { marginTop: 26, fontSize: 16 }]}>
          Had this app before? Your data can come back from the Excel file you sent to yourself on WhatsApp.
        </Text>
        <BigButton title="Bring back my data" outline onPress={restore} style={{ marginTop: 12 }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.ledger.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 120 + insets.bottom }}
        ListHeaderComponent={
          <View>
            {needsBackup && (
              <Card style={s.warn} onPress={() => router.push('/backup')}>
                <Text style={s.warnTitle}>Save a copy of your data</Text>
                <Text style={s.warnText}>
                  {data.lastExportAt
                    ? `Last saved to Excel on ${showDate(toYMD(new Date(data.lastExportAt)))}.`
                    : 'You have not saved to Excel yet.'}{' '}
                  Tap here to save it and send it to yourself on WhatsApp.
                </Text>
              </Card>
            )}
            {data.ledgers.length > 5 && (
              <Input placeholder="Search account…" value={search} onChangeText={setSearch} style={{ marginBottom: 12 }} />
            )}
            <Text style={s.section}>My Accounts ({data.ledgers.length})</Text>
          </View>
        }
        renderItem={({ item: { ledger, stats } }) => (
          <Card style={s.row} onPress={() => router.push(`/ledger/${ledger.id}`)}>
            <Text style={s.name}>{ledger.name}</Text>
            <View style={s.rowBottom}>
              <Text style={s.meta}>
                {stats.count} {stats.count === 1 ? 'entry' : 'entries'}
                {stats.lastDate ? `\nlast ${showDate(stats.lastDate)}` : ''}
              </Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.balLabel}>Balance</Text>
                <Text style={[s.bal, { color: stats.balance < 0 ? C.expense : C.income }]}>{money(stats.balance)}</Text>
              </View>
            </View>
          </Card>
        )}
        ListFooterComponent={
          <View style={{ marginTop: 10, gap: 12 }}>
            <BigButton title="+ New account" outline onPress={() => router.push('/ledger-edit')} />
            <BigButton title="Excel & Backup" outline color={C.muted} onPress={() => router.push('/backup')} />
          </View>
        }
      />
      <View style={[s.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <BigButton title="+ Add Entry" onPress={() => router.push('/entry')} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  empty: { flex: 1, padding: 24, justifyContent: 'center' },
  welcome: { fontSize: 28, fontWeight: '800', color: C.primary, marginBottom: 12 },
  welcomeText: { fontSize: 19, lineHeight: 28, color: C.text },
  section: { fontSize: 17, fontWeight: '700', color: C.muted, marginBottom: 8, marginTop: 4 },
  row: { marginBottom: 10 },
  rowBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6 },
  name: { fontSize: 20, fontWeight: '700', color: C.text },
  meta: { fontSize: 15, color: C.muted, lineHeight: 21 },
  balLabel: { fontSize: 14, color: C.muted },
  bal: { fontSize: 22, fontWeight: '800' },
  warn: { backgroundColor: C.warnBg, borderColor: '#F0D58A', marginBottom: 14 },
  warnTitle: { fontSize: 18, fontWeight: '800', color: C.warnText },
  warnText: { fontSize: 16, color: C.warnText, marginTop: 4, lineHeight: 22 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 12,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
});
