// Excel export (share to WhatsApp / Drive / Files) and import (pick a file).
import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { EXPORT_MARK, buildWorkbook, parseWorkbook, readWorkbookBytes } from './excelCore';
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

// Lets the user pick an Excel file and returns the ledgers found in it,
// or null if they cancelled.
export async function pickAndReadExcel() {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const bytes =
    Platform.OS === 'web' && asset.file
      ? new Uint8Array(await asset.file.arrayBuffer())
      : await new File(asset.uri).bytes();
  let wb;
  try {
    wb = readWorkbookBytes(bytes);
  } catch (e) {
    const msg = String(e?.message || e);
    if (/password|encrypt/i.test(msg)) {
      throw new Error(
        'This Excel file is locked with a password. Open it in Excel on a computer, remove the password (File > Info > Protect Workbook), save it, and try again.'
      );
    }
    throw new Error('This file could not be read. Please choose an Excel file (.xlsx or .xls).');
  }
  return {
    fileName: asset.name,
    ledgers: parseWorkbook(wb),
    sheetNames: wb.SheetNames,
    ownExport: !!(wb.Props && wb.Props.Subject === EXPORT_MARK),
  };
}
