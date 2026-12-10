// Pure helpers shared by screens and Excel code.

// Sort oldest -> newest. Same-day entries keep the order they were added.
export function compareEntries(a, b) {
  if ((a.date || '') !== (b.date || '')) return (a.date || '') < (b.date || '') ? -1 : 1;
  return (a.seq || 0) - (b.seq || 0);
}

export function ledgerStats(entries) {
  let income = 0;
  let expense = 0;
  let lastDate = '';
  for (const e of entries) {
    income += e.income || 0;
    expense += e.expense || 0;
    if ((e.date || '') > lastDate) lastDate = e.date;
  }
  return { income, expense, balance: income - expense, count: entries.length, lastDate };
}
