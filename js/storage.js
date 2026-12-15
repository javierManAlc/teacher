import { createSeedData } from './seed.js';
import { recalculateLedger } from './ledger.js';

const LOCAL_DATA_KEY = 'control_clases_data_v1';
const CLOUD_CONFIG_KEY = 'control_clases_supabase_cfg_v1';

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

// ---------------- Local Storage ----------------

export function loadLocalData() {
  const raw = localStorage.getItem(LOCAL_DATA_KEY);
  if (!raw) {
    const seed = createSeedData();
    saveLocalData(seed);
    return seed;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.entries)) {
      const seed = createSeedData();
      saveLocalData(seed);
      return seed;
    }
    return parsed;
  } catch {
    const seed = createSeedData();
    saveLocalData(seed);
    return seed;
  }
}

export function saveLocalData(data) {
  localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify({
    students: data.students,
    entries: data.entries,
    updatedAt: new Date().toISOString(),
  }));
}

export function resetLocalToSeed() {
  const seed = createSeedData();
  saveLocalData(seed);
  return seed;
}

// ---------------- Cloud Config (Supabase) ----------------

export function getCloudConfig() {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    if (!cfg?.url || !cfg?.anonKey) return null;
    return cfg;
  } catch {
    return null;
  }
}

export function saveCloudConfig(cfg) {
  if (!cfg || !cfg.url || !cfg.anonKey) {
    localStorage.removeItem(CLOUD_CONFIG_KEY);
    return;
  }
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify({
    url: cfg.url.trim().replace(/\/+$/, ''),
    anonKey: cfg.anonKey.trim(),
  }));
}

let supabaseClientInstance = null;
let supabaseLoadedKey = '';

export async function getSupabaseClient() {
  const cfg = getCloudConfig();
  if (!cfg) return null;
  const cacheKey = `${cfg.url}|${cfg.anonKey}`;
  if (supabaseClientInstance && supabaseLoadedKey === cacheKey) {
    return supabaseClientInstance;
  }

  const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  supabaseClientInstance = mod.createClient(cfg.url, cfg.anonKey);
  supabaseLoadedKey = cacheKey;
  return supabaseClientInstance;
}

export function clearSupabaseClientCache() {
  supabaseClientInstance = null;
  supabaseLoadedKey = '';
}

function mapStudentFromCloud(row) {
  return {
    id: row.id,
    name: row.name,
    hourlyRate: Number(row.hourly_rate),
    defaultHours: Number(row.default_hours),
    notes: row.notes || '',
    active: row.active !== false,
    createdAt: row.created_at,
  };
}

function mapStudentToCloud(student, userId) {
  return {
    id: student.id,
    user_id: userId,
    name: student.name,
    hourly_rate: Number(student.hourlyRate) || 12,
    default_hours: Number(student.defaultHours) || 2,
    notes: student.notes || '',
    active: student.active !== false,
    created_at: student.createdAt || new Date().toISOString(),
  };
}

function mapEntryFromCloud(row) {
  return {
    id: row.id,
    studentId: row.student_id,
    date: row.date,
    type: row.type,
    payment: row.payment !== null && row.payment !== undefined ? Number(row.payment) : null,
    hours: row.hours !== null && row.hours !== undefined ? Number(row.hours) : null,
    seq: Number(row.seq) || 0,
    note: row.note || '',
    createdAt: row.created_at,
  };
}

function mapEntryToCloud(entry, userId) {
  return {
    id: entry.id,
    user_id: userId,
    student_id: entry.studentId,
    date: entry.date,
    type: entry.type,
    payment: entry.type === 'Pago' ? Number(entry.payment) : null,
    hours: entry.type === 'Clase' ? Number(entry.hours) : null,
    seq: Number(entry.seq) || 0,
    note: entry.note || '',
    created_at: entry.createdAt || new Date().toISOString(),
  };
}

export async function fetchCloudData(client) {
  const [studentsRes, entriesRes] = await Promise.all([
    client.from('students').select('*').order('created_at', { ascending: true }),
    client.from('entries').select('*').order('date', { ascending: true }).order('seq', { ascending: true }),
  ]);

  if (studentsRes.error) throw studentsRes.error;
  if (entriesRes.error) throw entriesRes.error;

  return {
    students: (studentsRes.data || []).map(mapStudentFromCloud),
    entries: (entriesRes.data || []).map(mapEntryFromCloud),
  };
}

export async function upsertCloudStudent(client, userId, student) {
  const { error } = await client
    .from('students')
    .upsert(mapStudentToCloud(student, userId));
  if (error) throw error;
}

export async function deleteCloudStudent(client, studentId) {
  const { error } = await client.from('students').delete().eq('id', studentId);
  if (error) throw error;
}

export async function upsertCloudEntry(client, userId, entry) {
  const { error } = await client
    .from('entries')
    .upsert(mapEntryToCloud(entry, userId));
  if (error) throw error;
}

export async function deleteCloudEntry(client, entryId) {
  const { error } = await client.from('entries').delete().eq('id', entryId);
  if (error) throw error;
}

export async function pushLocalDataToCloud(client, userId, data) {
  if (data.students.length > 0) {
    const payload = data.students.map((s) => mapStudentToCloud(s, userId));
    const { error } = await client.from('students').upsert(payload);
    if (error) throw error;
  }
  if (data.entries.length > 0) {
    const payload = data.entries.map((e) => mapEntryToCloud(e, userId));
    const { error } = await client.from('entries').upsert(payload);
    if (error) throw error;
  }
}

// ---------------- CSV / JSON Import & Export ----------------

export function exportStudentCSV(student, entries) {
  const ledger = recalculateLedger(entries, student.hourlyRate);
  const header = ['Día', 'Tipo', 'Pago', 'Horas', 'Balance', 'Situación', 'Quedan', 'Nota'];
  const lines = [header.join(';')];

  for (const row of ledger.rows) {
    const pago = row.type === 'Pago' ? String(row.payment ?? '') : '';
    const horas = row.type === 'Clase' ? String(row.hours ?? '') : '';
    const quedan = row.situacion === 'Debe' ? '0' : Number(row.quedan.toFixed(4)).toString();
    const noteSafe = `"${String(row.note || '').replace(/"/g, '""')}"`;
    lines.push([
      row.date,
      row.type,
      pago,
      horas,
      String(row.balance),
      row.situacion,
      quedan,
      noteSafe,
    ].join(';'));
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function exportBackupJSON(data) {
  return JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    students: data.students,
    entries: data.entries,
  }, null, 2);
}

export function parseBackupJSON(text) {
  const parsed = JSON.parse(text);
  if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.entries)) {
    throw new Error('El archivo JSON no tiene el formato válido de copia de seguridad.');
  }
  return {
    students: parsed.students,
    entries: parsed.entries,
  };
}
