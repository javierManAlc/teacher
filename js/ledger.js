/**
 * Pure calculation engine for tutoring class ledgers.
 * Replicates the exact spreadsheet rules:
 * - Hourly rate default: 12 EUR/h
 * - Class subtracts (hours * hourlyRate) from signed balance
 * - Payment adds payment amount to signed balance (covering debt first, remainder as credit)
 * - signedBalance < 0 => Situación = 'Debe', Balance = abs(signedBalance), Quedan = 0
 * - signedBalance >= 0 => Situación = 'Pagado', Balance = signedBalance, Quedan = signedBalance / hourlyRate
 */

export function toCents(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromCents(cents) {
  return Math.round(cents) / 100;
}

export function compareEntries(a, b) {
  const dateCmp = String(a.date).localeCompare(String(b.date));
  if (dateCmp !== 0) return dateCmp;

  const seqA = Number.isFinite(Number(a.seq)) ? Number(a.seq) : 0;
  const seqB = Number.isFinite(Number(b.seq)) ? Number(b.seq) : 0;
  if (seqA !== seqB) return seqA - seqB;

  const createdCmp = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  if (createdCmp !== 0) return createdCmp;

  return String(a.id).localeCompare(String(b.id));
}

export function recalculateLedger(entries, hourlyRate = 12) {
  const rate = Number(hourlyRate) > 0 ? Number(hourlyRate) : 12;
  const sorted = [...entries].sort(compareEntries);

  let signedCents = 0;
  let totalHours = 0;
  let totalPaidCents = 0;
  let totalChargedCents = 0;
  let classCount = 0;
  let paymentCount = 0;

  const rows = sorted.map((entry) => {
    const isClass = entry.type === 'Clase';
    const hours = isClass ? Math.max(0, Number(entry.hours) || 0) : 0;
    const payment = !isClass ? Math.max(0, Number(entry.payment) || 0) : 0;

    if (isClass) {
      const chargeCents = Math.round(hours * rate * 100);
      signedCents -= chargeCents;
      totalHours += hours;
      totalChargedCents += chargeCents;
      classCount += 1;
    } else {
      const payCents = toCents(payment);
      signedCents += payCents;
      totalPaidCents += payCents;
      paymentCount += 1;
    }

    const situacion = signedCents < 0 ? 'Debe' : 'Pagado';
    const balance = fromCents(Math.abs(signedCents));
    const quedan = situacion === 'Debe' ? 0 : balance / rate;

    return {
      ...entry,
      hours: isClass ? hours : null,
      payment: !isClass ? payment : null,
      balance,
      situacion,
      quedan,
      signedBalance: fromCents(signedCents),
      deltaAmount: isClass ? -fromCents(Math.round(hours * rate * 100)) : payment,
    };
  });

  const lastRow = rows.length > 0 ? rows[rows.length - 1] : null;
  const currentSituacion = signedCents < 0 ? 'Debe' : 'Pagado';
  const currentBalance = fromCents(Math.abs(signedCents));
  const currentQuedan = currentSituacion === 'Debe' ? 0 : currentBalance / rate;

  return {
    rows,
    summary: {
      hourlyRate: rate,
      currentBalance,
      currentSituacion,
      currentQuedan,
      signedBalance: fromCents(signedCents),
      totalHours: Math.round(totalHours * 100) / 100,
      totalPaid: fromCents(totalPaidCents),
      totalCharged: fromCents(totalChargedCents),
      classCount,
      paymentCount,
      entryCount: rows.length,
      lastDate: lastRow ? lastRow.date : null,
      lastType: lastRow ? lastRow.type : null,
    },
  };
}

export function previewEntryOutcome(entries, hourlyRate, draft) {
  const withoutEdited = draft.id
    ? entries.filter((item) => item.id !== draft.id)
    : entries;

  const maxSeq = withoutEdited.reduce((acc, item) => {
    const val = Number(item.seq) || 0;
    return val > acc ? val : acc;
  }, 0);

  const candidate = {
    id: draft.id || '__preview__',
    date: draft.date || getTodayLocalISO(),
    type: draft.type === 'Pago' ? 'Pago' : 'Clase',
    hours: draft.type === 'Clase' ? Number(draft.hours) || 0 : null,
    payment: draft.type === 'Pago' ? Number(draft.payment) || 0 : null,
    seq: draft.seq ?? maxSeq + 1,
    createdAt: draft.createdAt || new Date().toISOString(),
  };

  return recalculateLedger([...withoutEdited, candidate], hourlyRate).summary;
}

export function getTodayLocalISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatCurrency(amount) {
  const value = Number(amount) || 0;
  const hasDecimals = Math.abs(value - Math.round(value)) > 0.001;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatHoursDecimal(hours) {
  const value = Number(hours) || 0;
  const hasDecimals = Math.abs(value - Math.round(value)) > 0.001;
  return `${new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(value)} h`;
}

export function formatHoursHuman(hours) {
  const value = Math.max(0, Number(hours) || 0);
  const totalMinutes = Math.round(value * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (m === 0) return `${h} h`;
  if (h === 0) return `${m} min`;
  return `${h} h ${m} min`;
}

export function formatDateES(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = String(isoDate).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatDateShortES(isoDate) {
  if (!isoDate) return '—';
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}
