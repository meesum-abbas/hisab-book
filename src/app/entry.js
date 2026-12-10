// Add or edit one entry. Big, simple form.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useData } from '../lib/store';
import { money, parseAmount, shiftDays, showDateLong, toYMD, todayYMD, ymdToDate } from '../lib/format';
import { BigButton, C, Input, Label } from '../components/ui';

export default function EntryScreen() {
  const params = useLocalSearchParams();
  const { data, addEntry, updateEntry, deleteEntry } = useData();
  const insets = useSafeAreaInsets();
  const existing = params.id ? data.entries.find((e) => e.id === params.id) : null;

  const initialKind = existing
    ? existing.income > 0 && existing.expense > 0
      ? 'both'
      : existing.income > 0
        ? 'in'
        : 'out'
    : params.kind === 'in'
      ? 'in'
      : params.kind === 'out'
        ? 'out'
        : 'out';

  const [ledgerId, setLedgerId] = useState(existing?.ledgerId || params.ledgerId || null);
  const [kind, setKind] = useState(initialKind);
  const [amount, setAmount] = useState(
    existing ? String((initialKind === 'in' ? existing.income : existing.expense) || '') : ''
  );
  const [amountIn, setAmountIn] = useState(existing?.income ? String(existing.income) : '');
  const [particulars, setParticulars] = useState(existing?.particulars || '');
  const [date, setDate] = useState(existing?.date || todayYMD());
  const [billNo, setBillNo] = useState(existing?.billNo || '');
  const [note, setNote] = useState(existing?.note || '');
  const [pickLedger, setPickLedger] = useState(false);
  const [iosDate, setIosDate] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [typingDetails, setTypingDetails] = useState(false);
  const amountRef = useRef(null);

  const ledger = data.ledgers.find((l) => l.id === ledgerId);

  // If a new account was just made from the picker, select it.
  const ledgerCount = useRef(data.ledgers.length);
  useEffect(() => {
    if (data.ledgers.length > ledgerCount.current && !ledgerId) {
      setLedgerId(data.ledgers[data.ledgers.length - 1].id);
    }
    ledgerCount.current = data.ledgers.length;
  }, [data.ledgers, ledgerId]);

  // Accounts for the picker, most recently used first (same order as the home screen).
  const pickerLedgers = useMemo(() => {
    const last = {};
    for (const e of data.entries) if ((e.date || '') > (last[e.ledgerId] || '')) last[e.ledgerId] = e.date;
    return [...data.ledgers].sort(
      (a, b) => (last[b.id] || '').localeCompare(last[a.id] || '') || a.name.localeCompare(b.name)
    );
  }, [data.entries, data.ledgers]);

  // Earlier "Particulars" in this account, to tap instead of typing.
  const suggestions = useMemo(() => {
    const q = particulars.trim().toLowerCase();
    const counts = new Map();
    for (const e of data.entries) {
      if (e.ledgerId !== ledgerId || !e.particulars) continue;
      const p = e.particulars.trim();
      counts.set(p, (counts.get(p) || 0) + 1);
    }
    return [...counts.entries()]
      .filter(([p]) => (q ? p.toLowerCase().includes(q) && p.toLowerCase() !== q : true))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([p]) => p);
  }, [data.entries, ledgerId, particulars]);

  const openDate = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: ymdToDate(date),
        mode: 'date',
        onChange: (ev, d) => {
          if (ev.type === 'set' && d) setDate(toYMD(d));
        },
      });
    } else if (Platform.OS === 'ios') {
      setIosDate(true);
    }
  };

  const save = (another) => {
    if (!ledgerId) {
      Alert.alert('Choose an account', 'Please choose which account this entry belongs to.');
      return;
    }
    let income = 0;
    let expense = 0;
    if (kind === 'in') income = parseAmount(amount);
    else if (kind === 'out') expense = parseAmount(amount);
    else {
      income = parseAmount(amountIn);
      expense = parseAmount(amount);
    }
    if (!income && !expense) {
      Alert.alert('Amount missing', 'Please write the amount.');
      return;
    }
    if (!particulars.trim()) {
      Alert.alert('Details missing', 'Please write what this money is for (Particulars).');
      return;
    }
    const fields = {
      ledgerId,
      date,
      particulars: particulars.trim(),
      billNo: billNo.trim(),
      note: note.trim(),
      income,
      expense,
    };
    if (existing) {
      updateEntry(existing.id, fields);
      router.back();
    } else {
      addEntry(fields);
      if (another) {
        setAmount('');
        setAmountIn('');
        setParticulars('');
        setBillNo('');
        setNote('');
        setSavedMsg(`Saved ✓  ${particulars.trim()} — ${money(income || expense)}`);
        amountRef.current?.focus();
      } else {
        router.back();
      }
    }
  };

  const remove = () => {
    Alert.alert(
      'Delete this entry?',
      `${existing.particulars}\n${money(existing.income || existing.expense)}\n\nIf this is a mistake, you can bring it back from Excel & Backup → Recently deleted.`,
      [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, delete',
        style: 'destructive',
        onPress: () => {
          deleteEntry(existing.id);
          router.back();
        },
      },
      ]
    );
  };

  const kindColor = kind === 'in' ? C.income : kind === 'out' ? C.expense : C.primary;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: existing ? 'Change Entry' : kind === 'in' ? 'Money In' : kind === 'out' ? 'Money Out' : 'New Entry',
          headerStyle: { backgroundColor: kindColor },
        }}
      />
      <KeyboardAwareScrollView
        bottomOffset={24}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
      >
        {savedMsg ? <Text style={s.saved}>{savedMsg}</Text> : null}

        <Label>Account</Label>
        <Pressable style={s.select} onPress={() => setPickLedger(true)}>
          <Text style={[s.selectText, !ledger && { color: C.muted }]} numberOfLines={2}>
            {ledger ? ledger.name : 'Tap to choose account'}
          </Text>
          <Text style={s.chev}>▾</Text>
        </Pressable>

        <Label>Type</Label>
        <View style={s.kindRow}>
          <Pressable
            style={[s.kind, kind === 'in' ? { backgroundColor: C.income, borderColor: C.income } : null]}
            onPress={() => setKind('in')}
          >
            <Text style={[s.kindText, { color: kind === 'in' ? '#fff' : C.income }]}>+ Money In</Text>
            <Text style={[s.kindSub, { color: kind === 'in' ? '#fff' : C.muted }]}>Income / Received</Text>
          </Pressable>
          <Pressable
            style={[s.kind, kind === 'out' ? { backgroundColor: C.expense, borderColor: C.expense } : null]}
            onPress={() => setKind('out')}
          >
            <Text style={[s.kindText, { color: kind === 'out' ? '#fff' : C.expense }]}>− Money Out</Text>
            <Text style={[s.kindSub, { color: kind === 'out' ? '#fff' : C.muted }]}>Expense / Paid</Text>
          </Pressable>
        </View>
        <Pressable onPress={() => setKind(kind === 'both' ? 'out' : 'both')} style={{ paddingVertical: 8 }}>
          <Text style={s.bothLink}>
            {kind === 'both' ? '✓ Both In and Out (adjustment)' : 'Both In and Out? (adjustment)'}
          </Text>
        </Pressable>

        {kind === 'both' && (
          <>
            <Label>Money In amount</Label>
            <Input
              value={amountIn}
              onChangeText={setAmountIn}
              keyboardType="numeric"
              placeholder="0"
              style={[s.amount, { color: C.income }]}
            />
          </>
        )}
        <Label>{kind === 'both' ? 'Money Out amount' : 'Amount (Rs)'}</Label>
        <Input
          ref={amountRef}
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
          placeholder="0"
          autoFocus={!existing}
          style={[s.amount, { color: kind === 'in' ? C.income : C.expense }]}
        />
        {parseAmount(amount) > 999 ? <Text style={s.amountWords}>{money(parseAmount(amount))}</Text> : null}

        <Label>Particulars (what is it for?)</Label>
        <Input
          value={particulars}
          onChangeText={setParticulars}
          placeholder="e.g. Rent July 2026, Electric bill"
          autoCapitalize="sentences"
          onFocus={() => setTypingDetails(true)}
          onBlur={() => setTimeout(() => setTypingDetails(false), 250)}
        />
        {typingDetails && suggestions.length > 0 && (
          <View style={s.chips}>
            {suggestions.map((p) => (
              <Pressable key={p} style={s.chip} onPress={() => { setParticulars(p); setTypingDetails(false); }}>
                <Text style={s.chipText} numberOfLines={1}>
                  {p}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Label>Date</Label>
        <Pressable style={s.select} onPress={openDate}>
          <Text style={s.selectText}>{showDateLong(date)}</Text>
          <Text style={s.chev}>📅</Text>
        </Pressable>
        <View style={s.chips}>
          <Pressable style={[s.chip, date === todayYMD() && s.chipOn]} onPress={() => setDate(todayYMD())}>
            <Text style={s.chipText}>Today</Text>
          </Pressable>
          <Pressable
            style={[s.chip, date === shiftDays(todayYMD(), -1) && s.chipOn]}
            onPress={() => setDate(shiftDays(todayYMD(), -1))}
          >
            <Text style={s.chipText}>Yesterday</Text>
          </Pressable>
        </View>
        <Label optional>Bill No.</Label>
        <Input value={billNo} onChangeText={setBillNo} placeholder="" />

        <Label optional>Note</Label>
        <Input value={note} onChangeText={setNote} placeholder="Any extra detail" multiline />

        <BigButton title={existing ? 'Save changes' : 'Save'} color={kindColor} onPress={() => save(false)} style={{ marginTop: 26 }} />
        {!existing && (
          <BigButton title="Save & add another" outline color={kindColor} onPress={() => save(true)} style={{ marginTop: 12 }} />
        )}
        {existing && (
          <BigButton title="Delete this entry" outline color={C.expense} onPress={remove} style={{ marginTop: 30 }} />
        )}
      </KeyboardAwareScrollView>

      <Modal visible={iosDate && Platform.OS === 'ios'} transparent animationType="fade" onRequestClose={() => setIosDate(false)}>
        <View style={s.dateBackdrop}>
          <View style={[s.dateSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={s.modalTitle}>Choose date</Text>
            <DateTimePicker
              value={ymdToDate(date)}
              mode="date"
              display="inline"
              themeVariant="light"
              accentColor={C.primary}
              onChange={(ev, d) => {
                if (d) setDate(toYMD(d));
              }}
            />
            <BigButton title="Done" onPress={() => setIosDate(false)} style={{ marginHorizontal: 16 }} />
          </View>
        </View>
      </Modal>

      <Modal visible={pickLedger} animationType="slide" onRequestClose={() => setPickLedger(false)}>
        <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
          <Text style={s.modalTitle}>Choose account</Text>
          <FlatList
            data={pickerLedgers}
            keyExtractor={(l) => l.id}
            contentContainerStyle={{ padding: 14 }}
            renderItem={({ item }) => (
              <Pressable
                style={[s.pickRow, item.id === ledgerId && { borderColor: C.primary, backgroundColor: C.primaryLight }]}
                onPress={() => {
                  setLedgerId(item.id);
                  setPickLedger(false);
                }}
              >
                <Text style={s.pickText}>{item.name}</Text>
              </Pressable>
            )}
            ListEmptyComponent={<Text style={{ fontSize: 18, color: C.muted }}>No accounts yet. Make one first.</Text>}
          />
          <View style={{ padding: 14, paddingBottom: insets.bottom + 14, gap: 10 }}>
            <BigButton
              title="+ New account"
              outline
              onPress={() => {
                setPickLedger(false);
                router.push('/ledger-edit?from=entry');
              }}
            />
            <BigButton title="Close" color={C.muted} onPress={() => setPickLedger(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  saved: {
    backgroundColor: C.incomeBg,
    color: C.income,
    fontSize: 17,
    fontWeight: '700',
    padding: 12,
    borderRadius: 10,
  },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    minHeight: 58,
  },
  selectText: { flex: 1, fontSize: 20, color: C.text, fontWeight: '600', paddingVertical: 10 },
  chev: { fontSize: 20, color: C.muted, marginLeft: 8 },
  kindRow: { flexDirection: 'row', gap: 10 },
  kind: {
    flex: 1,
    borderWidth: 2,
    borderColor: C.border,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  kindText: { fontSize: 20, fontWeight: '800' },
  kindSub: { fontSize: 14, marginTop: 2 },
  bothLink: { fontSize: 16, color: C.muted, textDecorationLine: 'underline' },
  amount: { fontSize: 32, fontWeight: '800', paddingVertical: 10 },
  amountWords: { fontSize: 17, color: C.muted, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    maxWidth: '100%',
  },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryLight },
  chipText: { fontSize: 17, color: C.text },
  dateBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  dateSheet: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  modalTitle: { fontSize: 24, fontWeight: '800', color: C.primary, padding: 16, paddingBottom: 4 },
  pickRow: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
  },
  pickText: { fontSize: 20, fontWeight: '600', color: C.text },
});
