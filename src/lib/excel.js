// Excel export (share to WhatsApp / Drive / Files) and import (pick a file).
import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { buildWorkbook, parseOneSheet, readSheetNames, readWorkbookBytes } from './excelCore';
import { todayYMD } from './format';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function shareExcel(ledgers, entries, fileLabel) {
  const wb = buildWorkbook(ledgers, entries);
  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const name = `${String(fileLabel || 'Hisaab').replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'Hisaab'} ${todayYMD()}.xlsx`;
  if (Platform.OS === 'web') {
    const blob = new Blob([bytes], { type: XLSX_MIME });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  await file.write(new Uint8Array(bytes));
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.');
  await Sharing.shareAsync(file.uri, { mimeType: XLSX_MIME, dialogTitle: 'Send or save the Excel file', UTI: 'org.openxmlformats.spreadsheetml.sheet' });
}

const friendlyError = (e) => {
  const msg = String(e?.message || e);
  if (/password|encrypt/i.test(msg)) {
    return new Error(
      'This Excel file is locked with a password. Open it in Excel on a computer, remove the password (File > Info > Protect Workbook), save it, and try again.'
    );
  }
  return new Error('This file could not be read. Please choose an Excel file (.xlsx or .xls).');
};

const pause = () => new Promise((r) => setTimeout(r, 30)); // lets the screen update

// Step 1: pick a file and read only its sheet names (quick, even for big workbooks).
// Returns null if cancelled.
export async function pickExcelFile() {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const bytes =
    Platform.OS === 'web' && asset.file
      ? new Uint8Array(await asset.file.arrayBuffer())
      : await new File(asset.uri).bytes();
  try {
    const { sheetNames, ownExport } = readSheetNames(bytes);
    return { fileName: asset.name, bytes, sheetNames, ownExport };
  } catch (e) {
    throw friendlyError(e);
  }
}

// Step 2: read the accounts on the chosen sheets. onProgress(text) is called as it goes.
export async function readSheets(file, names, onProgress = () => {}) {
  onProgress(names.length === 1 ? `Opening sheet "${names[0]}"…` : `Opening ${names.length} sheets…`);
  await pause();
  let wb;
  try {
    wb = readWorkbookBytes(file.bytes, names);
  } catch (e) {
    throw friendlyError(e);
  }
  const ledgers = [];
  const empty = [];
  for (let i = 0; i < names.length; i++) {
    onProgress(`Reading sheet ${i + 1} of ${names.length}:\n${names[i]}`);
    await pause();
    const found = wb.Sheets[names[i]] ? parseOneSheet(wb, names[i]) : [];
    if (found.length) ledgers.push(...found);
    else empty.push(names[i]);
  }
  return { fileName: file.fileName, ledgers, sheetNames: names, emptySheets: empty, ownExport: file.ownExport };
}

// Pick a file and read every sheet (used for "Bring back my data" with a backup file).
export async function pickAndReadExcel(onProgress) {
  const file = await pickExcelFile();
  if (!file) return null;
  return readSheets(file, file.sheetNames, onProgress);
}
