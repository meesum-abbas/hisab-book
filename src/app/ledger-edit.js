// Make a new account or change / delete an existing one.
import React, { useState } from 'react';
import { Alert, Text } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '../lib/store';
import { BigButton, C, Input, Label } from '../components/ui';

export default function LedgerEdit() {
  const { id, from } = useLocalSearchParams();
  const { data, addLedger, updateLedger, deleteLedger } = useData();
  const existing = id ? data.ledgers.find((l) => l.id === id) : null;

  const [name, setName] = useState(existing?.name || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [note, setNote] = useState(existing?.note || '');

  const save = () => {
    const clean = name.trim();
    if (!clean) {
      Alert.alert('Name missing', 'Please write a name for this account.');
      return;
    }
    const taken = data.ledgers.some((l) => l.id !== id && l.name.toLowerCase() === clean.toLowerCase());
    if (taken) {
      Alert.alert('Name already used', 'Another account has this name. Please use a different name.');
      return;
    }
    const fields = { name: clean, phone: phone.trim(), note: note.trim() };
    if (existing) {
      updateLedger(existing.id, fields);
      router.back();
    } else {
      const newId = addLedger(fields);
      if (from === 'entry') router.back();
      else router.replace(`/ledger/${newId}`);
    }
  };

  const remove = () => {
    const count = data.entries.filter((e) => e.ledgerId === id).length;
    Alert.alert(
      'Delete this account?',
      `"${existing.name}" and all its ${count} entries will be removed.\n\nIf this is a mistake, you can bring it back from Excel & Backup → Recently deleted (for 60 days).`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, delete',
          style: 'destructive',
          onPress: () => {
            deleteLedger(existing.id);
            router.dismissTo('/');
          },
        },
      ]
    );
  };

  return (
    <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: existing ? 'Change Account' : 'New Account' }} />
      <Label>Account name</Label>
      <Input
        value={name}
        onChangeText={setName}
        placeholder="e.g. Mumtaz Baji, Saleem (Rent), Home"
        autoFocus={!existing}
        autoCapitalize="words"
      />
      <Label optional>Phone number</Label>
      <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="03xx-xxxxxxx" />
      <Label optional>Note</Label>
      <Input value={note} onChangeText={setNote} placeholder="e.g. Shifted on 01/07/2010, Ground floor" multiline />

      <BigButton title={existing ? 'Save changes' : 'Make account'} onPress={save} style={{ marginTop: 28 }} />

      {existing && (
        <>
          <Text style={{ fontSize: 15, color: C.muted, marginTop: 40, marginBottom: 8 }}>
            Deleting removes the account and all of its entries.
          </Text>
          <BigButton title="Delete this account" outline color={C.expense} onPress={remove} />
        </>
      )}
    </KeyboardAwareScrollView>
  );
}
