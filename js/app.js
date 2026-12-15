import {
  recalculateLedger,
  previewEntryOutcome,
  getTodayLocalISO,
  formatCurrency,
  formatHoursDecimal,
  formatHoursHuman,
  formatDateES,
  formatDateShortES,
} from './ledger.js';

import {
  generateId,
  loadLocalData,
  saveLocalData,
  resetLocalToSeed,
  getCloudConfig,
  saveCloudConfig,
  getSupabaseClient,
  clearSupabaseClientCache,
  fetchCloudData,
  upsertCloudStudent,
  deleteCloudStudent,
  upsertCloudEntry,
  deleteCloudEntry,
  pushLocalDataToCloud,
  exportStudentCSV,
  exportBackupJSON,
  parseBackupJSON,
} from './storage.js';

const state = {
  students: [],
  entries: [],
  selectedStudentId: null,
  filterType: 'all',
  historyLayout: 'cards',
  cloudClient: null,
  cloudUser: null,
  entryDraftType: 'Clase',
};

const els = {
  btnBack: document.getElementById('btn-back'),
  headerTitle: document.getElementById('header-title'),
  headerSubtitle: document.getElementById('header-subtitle'),
  btnOpenSettings: document.getElementById('btn-open-settings'),
  syncDot: document.getElementById('sync-dot'),
  syncLabel: document.getElementById('sync-label'),

  viewDashboard: document.getElementById('view-dashboard'),
  kpiGrid: document.getElementById('kpi-grid'),
  studentList: document.getElementById('student-list'),
  btnNewStudent: document.getElementById('btn-new-student'),

  viewDetail: document.getElementById('view-detail'),
  detailHero: document.getElementById('detail-hero'),
  btnDetailAddClass: document.getElementById('btn-detail-add-class'),
  btnDetailAddPay: document.getElementById('btn-detail-add-pay'),
  historyContainer: document.getElementById('history-container'),
  fabAdd: document.getElementById('fab-add'),

  modalEntry: document.getElementById('modal-entry'),
  modalEntryTitle: document.getElementById('modal-entry-title'),
  formEntry: document.getElementById('form-entry'),
  entryId: document.getElementById('entry-id'),
  toggleTypeClass: document.getElementById('toggle-type-class'),
  toggleTypePay: document.getElementById('toggle-type-pay'),
  entryStudent: document.getElementById('entry-student'),
  entryDate: document.getElementById('entry-date'),
  groupHours: document.getElementById('group-hours'),
  entryHours: document.getElementById('entry-hours'),
  groupPayment: document.getElementById('group-payment'),
  entryPayment: document.getElementById('entry-payment'),
  entryNote: document.getElementById('entry-note'),
  entryPreview: document.getElementById('entry-preview'),
  btnCloseEntry: document.getElementById('btn-close-entry'),
  btnCancelEntry: document.getElementById('btn-cancel-entry'),

  modalStudent: document.getElementById('modal-student'),
  modalStudentTitle: document.getElementById('modal-student-title'),
  formStudent: document.getElementById('form-student'),
  studentId: document.getElementById('student-id'),
  studentName: document.getElementById('student-name'),
  studentRate: document.getElementById('student-rate'),
  studentDefaultHours: document.getElementById('student-default-hours'),
  studentNotes: document.getElementById('student-notes'),
  btnCloseStudent: document.getElementById('btn-close-student'),
  btnDeleteStudent: document.getElementById('btn-delete-student'),

  modalSettings: document.getElementById('modal-settings'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  btnExportJson: document.getElementById('btn-export-json'),
  btnImportJson: document.getElementById('btn-import-json'),
  fileImportJson: document.getElementById('file-import-json'),
  btnResetSeed: document.getElementById('btn-reset-seed'),

  cloudStatusBox: document.getElementById('cloud-status-box'),
  formCloudConfig: document.getElementById('form-cloud-config'),
  cloudUrl: document.getElementById('cloud-url'),
  cloudKey: document.getElementById('cloud-key'),
  btnCloudDisconnect: document.getElementById('btn-cloud-disconnect'),
  formCloudAuth: document.getElementById('form-cloud-auth'),
  authEmail: document.getElementById('auth-email'),
  authPassword: document.getElementById('auth-password'),
  btnAuthSignup: document.getElementById('btn-auth-signup'),
  cloudLoggedActions: document.getElementById('cloud-logged-actions'),
  btnCloudSyncPull: document.getElementById('btn-cloud-sync-pull'),
  btnCloudPushLocal: document.getElementById('btn-cloud-push-local'),
  btnAuthSignout: document.getElementById('btn-auth-signout'),

  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 3000);
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getStudentById(id) {
  return state.students.find((s) => s.id === id) || null;
}

function getStudentEntries(studentId) {
  return state.entries.filter((e) => e.studentId === studentId);
}

function isCloudReady() {
  return Boolean(state.cloudClient && state.cloudUser);
}

function persistLocalSnapshot() {
  saveLocalData({
    students: state.students,
    entries: state.entries,
  });
}

// ---------------- Rendering ----------------

function renderHeader() {
  const isDetail = Boolean(state.selectedStudentId);
  const student = isDetail ? getStudentById(state.selectedStudentId) : null;

  els.btnBack.classList.toggle('hidden', !isDetail);
  if (student) {
    els.headerTitle.textContent = student.name;
    els.headerSubtitle.textContent = `Tarifa ${formatCurrency(student.hourlyRate)}/h`;
  } else {
    els.headerTitle.textContent = 'Control de Clases';
    els.headerSubtitle.textContent = 'Pagos, horas y saldos';
  }

  const cloudActive = isCloudReady();
  els.syncDot.classList.toggle('cloud', cloudActive);
  els.syncLabel.textContent = cloudActive ? 'Nube' : 'Local';
}

function renderDashboard() {
  const ledgers = state.students.map((student) => ({
    student,
    ledger: recalculateLedger(getStudentEntries(student.id), student.hourlyRate),
  }));

  let totalDebt = 0;
  let totalCredit = 0;
  let totalHours = 0;

  for (const item of ledgers) {
    const { currentSituacion, currentBalance, totalHours: hrs } = item.ledger.summary;
    if (currentSituacion === 'Debe') {
      totalDebt += currentBalance;
    } else {
      totalCredit += currentBalance;
    }
    totalHours += hrs;
  }

  els.kpiGrid.innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Pendiente de cobro</div>
      <div class="kpi-value tabular ${totalDebt > 0 ? 'debt' : ''}">${formatCurrency(totalDebt)}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Saldo a favor alumnos</div>
      <div class="kpi-value tabular paid">${formatCurrency(totalCredit)}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Alumnos / grupos</div>
      <div class="kpi-value tabular">${state.students.length}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Horas impartidas</div>
      <div class="kpi-value tabular">${formatHoursDecimal(totalHours)}</div>
    </div>
  `;

  if (ledgers.length === 0) {
    els.studentList.innerHTML = `
      <div class="empty-state">
        No hay alumnos registrados todavía. Pulsa <strong>+ Nuevo alumno</strong> para empezar.
      </div>
    `;
    return;
  }

  // Sort: students with debt first, then alphabetically
  ledgers.sort((a, b) => {
    const debtA = a.ledger.summary.currentSituacion === 'Debe' ? 0 : 1;
    const debtB = b.ledger.summary.currentSituacion === 'Debe' ? 0 : 1;
    if (debtA !== debtB) return debtA - debtB;
    return a.student.name.localeCompare(b.student.name, 'es');
  });

  els.studentList.innerHTML = ledgers
    .map(({ student, ledger }) => {
      const s = ledger.summary;
      const isDebt = s.currentSituacion === 'Debe';
      const quedanText = isDebt
        ? '0 h'
        : `${formatHoursDecimal(s.currentQuedan)} (${formatHoursHuman(s.currentQuedan)})`;
      const lastInfo = s.lastDate
        ? `Último: ${s.lastType} · ${formatDateShortES(s.lastDate)}`
        : 'Sin movimientos';

      return `
        <article class="student-card" data-student-id="${escapeHtml(student.id)}">
          <div class="student-card-top">
            <div>
              <h3 class="student-name">${escapeHtml(student.name)}</h3>
              <div class="student-meta">${formatCurrency(student.hourlyRate)}/h · ${lastInfo}</div>
            </div>
            <span class="badge ${isDebt ? 'badge-debt' : 'badge-paid'}">${s.currentSituacion}</span>
          </div>

          <div class="student-balance-row">
            <div>
              <div class="quedan-label">Balance</div>
              <div class="balance-main tabular ${isDebt ? 'debt' : 'paid'}">${formatCurrency(s.currentBalance)}</div>
            </div>
            <div class="quedan-box">
              <span class="quedan-label">Quedan</span>
              <span class="quedan-value tabular">${quedanText}</span>
            </div>
          </div>

          <div class="student-actions">
            <button type="button" class="btn btn-class btn-sm" data-quick-action="Clase" data-student-id="${escapeHtml(student.id)}">+ Clase</button>
            <button type="button" class="btn btn-pay btn-sm" data-quick-action="Pago" data-student-id="${escapeHtml(student.id)}">+ Pago</button>
            <button type="button" class="btn btn-secondary btn-sm" data-open-student="${escapeHtml(student.id)}">Historial</button>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderDetail() {
  const student = getStudentById(state.selectedStudentId);
  if (!student) {
    state.selectedStudentId = null;
    render();
    return;
  }

  const ledger = recalculateLedger(getStudentEntries(student.id), student.hourlyRate);
  const s = ledger.summary;
  const isDebt = s.currentSituacion === 'Debe';

  els.detailHero.innerHTML = `
    <div class="detail-hero-header">
      <div>
        <span class="badge ${isDebt ? 'badge-debt' : 'badge-paid'}" style="margin-bottom: 8px;">${s.currentSituacion}</span>
        <div class="balance-main tabular ${isDebt ? 'debt' : 'paid'}" style="font-size: 2rem;">
          ${formatCurrency(s.currentBalance)}
        </div>
        <div class="student-meta" style="margin-top: 4px;">
          Quedan: <strong>${isDebt ? '0 h' : `${formatHoursDecimal(s.currentQuedan)} (${formatHoursHuman(s.currentQuedan)})`}</strong>
        </div>
      </div>

      <div style="display: flex; gap: 8px;">
        <button id="btn-export-csv" class="btn btn-secondary btn-sm" type="button" title="Exportar historial a CSV">CSV</button>
        <button id="btn-edit-student" class="btn btn-secondary btn-sm" type="button">Editar</button>
      </div>
    </div>

    ${student.notes ? `<div class="entry-note">${escapeHtml(student.notes)}</div>` : ''}

    <div class="detail-stats">
      <div>
        <span class="stat-mini-label">Horas dadas</span>
        <span class="stat-mini-val tabular">${formatHoursDecimal(s.totalHours)}</span>
      </div>
      <div>
        <span class="stat-mini-label">Total pagado</span>
        <span class="stat-mini-val tabular">${formatCurrency(s.totalPaid)}</span>
      </div>
      <div>
        <span class="stat-mini-label">Clases</span>
        <span class="stat-mini-val tabular">${s.classCount}</span>
      </div>
    </div>
  `;

  document.getElementById('btn-edit-student')?.addEventListener('click', () => {
    openStudentModal(student);
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    const csv = exportStudentCSV(student, getStudentEntries(student.id));
    const safeName = student.name.toLowerCase().replace(/[^a-z0-9]+/gi, '_');
    downloadTextFile(csv, `Contabilidad_${safeName}.csv`, 'text/csv;charset=utf-8;');
    showToast('CSV exportado');
  });

  // Filter rows while keeping exact precomputed balances
  const filteredRows = ledger.rows.filter((row) =>
    state.filterType === 'all' ? true : row.type === state.filterType
  );

  // Show newest first for mobile comfort
  const displayRows = [...filteredRows].reverse();

  if (displayRows.length === 0) {
    els.historyContainer.innerHTML = `
      <div class="empty-state">No hay movimientos en esta vista.</div>
    `;
    return;
  }

  if (state.historyLayout === 'table') {
    els.historyContainer.innerHTML = `
      <div class="table-wrap">
        <table class="ledger-table tabular">
          <thead>
            <tr>
              <th>Día</th>
              <th>Tipo</th>
              <th>Pago</th>
              <th>Horas</th>
              <th>Balance</th>
              <th>Situación</th>
              <th>Quedan</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${displayRows
              .map((row) => {
                const rowDebt = row.situacion === 'Debe';
                return `
                  <tr>
                    <td>${formatDateES(row.date)}</td>
                    <td><span class="badge ${row.type === 'Pago' ? 'badge-paid' : 'badge-class'}">${row.type}</span></td>
                    <td>${row.type === 'Pago' ? formatCurrency(row.payment) : '—'}</td>
                    <td>${row.type === 'Clase' ? formatHoursDecimal(row.hours) : '—'}</td>
                    <td><strong>${formatCurrency(row.balance)}</strong></td>
                    <td><span class="badge ${rowDebt ? 'badge-debt' : 'badge-paid'}">${row.situacion}</span></td>
                    <td>${rowDebt ? '0' : formatHoursDecimal(row.quedan)}</td>
                    <td>
                      <button type="button" class="text-btn" data-edit-entry="${escapeHtml(row.id)}">Editar</button>
                      <button type="button" class="text-btn danger" data-delete-entry="${escapeHtml(row.id)}">Borrar</button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  els.historyContainer.innerHTML = `
    <div class="entry-list">
      ${displayRows
        .map((row) => {
          const isPay = row.type === 'Pago';
          const rowDebt = row.situacion === 'Debe';
          const mainValue = isPay
            ? `+ ${formatCurrency(row.payment)}`
            : `${formatHoursDecimal(row.hours)} (${formatCurrency(row.hours * student.hourlyRate)})`;
          const quedanStr = rowDebt ? 'Quedan: 0 h' : `Quedan: ${formatHoursDecimal(row.quedan)}`;

          return `
            <div class="entry-card">
              <div class="entry-row-top">
                <div class="entry-left">
                  <span class="badge ${isPay ? 'badge-paid' : 'badge-class'}">${row.type}</span>
                  <span class="entry-date">${formatDateShortES(row.date)}</span>
                </div>
                <span class="entry-amount tabular ${isPay ? 'pay' : 'cls'}">${mainValue}</span>
              </div>

              ${row.note ? `<div class="entry-note">${escapeHtml(row.note)}</div>` : ''}

              <div class="entry-row-bottom">
                <div class="tabular">
                  <span class="badge ${rowDebt ? 'badge-debt' : 'badge-paid'}" style="margin-right: 6px;">${row.situacion} ${formatCurrency(row.balance)}</span>
                  <span>${quedanStr}</span>
                </div>
                <div class="entry-item-actions">
                  <button type="button" class="text-btn" data-edit-entry="${escapeHtml(row.id)}">Editar</button>
                  <button type="button" class="text-btn danger" data-delete-entry="${escapeHtml(row.id)}">Borrar</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function render() {
  renderHeader();
  const isDetail = Boolean(state.selectedStudentId);
  els.viewDashboard.classList.toggle('hidden', isDetail);
  els.viewDetail.classList.toggle('hidden', !isDetail);

  if (isDetail) {
    renderDetail();
  } else {
    renderDashboard();
  }
}

// ---------------- Entry Modal ----------------

function setEntryDraftType(type) {
  state.entryDraftType = type === 'Pago' ? 'Pago' : 'Clase';
  const isClass = state.entryDraftType === 'Clase';

  els.toggleTypeClass.className = `type-option ${isClass ? 'active-class' : ''}`;
  els.toggleTypePay.className = `type-option ${!isClass ? 'active-pay' : ''}`;
  els.groupHours.classList.toggle('hidden', !isClass);
  els.groupPayment.classList.toggle('hidden', isClass);

  syncEntryChipHighlights();
  updateEntryPreview();
}

function syncEntryChipHighlights() {
  const hoursVal = Number(els.entryHours.value);
  document.querySelectorAll('#hours-chips .chip-btn').forEach((btn) => {
    btn.classList.toggle('selected', Number(btn.dataset.hours) === hoursVal);
  });

  const payVal = Number(els.entryPayment.value);
  document.querySelectorAll('#payment-chips .chip-btn').forEach((btn) => {
    btn.classList.toggle('selected', Number(btn.dataset.payment) === payVal);
  });
}

function updateEntryPreview() {
  const student = getStudentById(els.entryStudent.value);
  if (!student) {
    els.entryPreview.innerHTML = '<span class="help-text">Selecciona o crea un alumno primero.</span>';
    return;
  }

  const isClass = state.entryDraftType === 'Clase';
  const hours = Number(els.entryHours.value) || 0;
  const payment = Number(els.entryPayment.value) || 0;
  const date = els.entryDate.value || getTodayLocalISO();
  const entryId = els.entryId.value || null;
  const existing = entryId ? state.entries.find((e) => e.id === entryId) : null;

  const preview = previewEntryOutcome(getStudentEntries(student.id), student.hourlyRate, {
    id: entryId,
    date,
    type: state.entryDraftType,
    hours: isClass ? hours : null,
    payment: !isClass ? payment : null,
    seq: existing?.seq,
    createdAt: existing?.createdAt,
  });

  const impactLabel = isClass
    ? `Cargo de la clase (${formatCurrency(hours * student.hourlyRate)})`
    : 'Importe a sumar al saldo';
  const impactValue = isClass
    ? `-${formatCurrency(hours * student.hourlyRate)}`
    : `+${formatCurrency(payment)}`;

  const isDebt = preview.currentSituacion === 'Debe';

  els.entryPreview.innerHTML = `
    <div class="preview-line">
      <span>${impactLabel}</span>
      <strong class="tabular">${impactValue}</strong>
    </div>
    <div class="preview-line">
      <span>Saldo resultante</span>
      <span class="tabular">
        <span class="badge ${isDebt ? 'badge-debt' : 'badge-paid'}">${preview.currentSituacion} ${formatCurrency(preview.currentBalance)}</span>
        ${!isDebt ? ` · Quedan ${formatHoursDecimal(preview.currentQuedan)}` : ''}
      </span>
    </div>
  `;
}

function openEntryModal({ studentId = null, type = 'Clase', entry = null } = {}) {
  if (state.students.length === 0) {
    showToast('Primero crea un alumno o grupo');
    openStudentModal();
    return;
  }

  els.entryStudent.innerHTML = state.students
    .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${formatCurrency(s.hourlyRate)}/h)</option>`)
    .join('');

  if (entry) {
    els.modalEntryTitle.textContent = 'Editar movimiento';
    els.entryId.value = entry.id;
    els.entryStudent.value = entry.studentId;
    els.entryDate.value = entry.date;
    els.entryHours.value = entry.hours ?? '';
    els.entryPayment.value = entry.payment ?? '';
    els.entryNote.value = entry.note || '';
    setEntryDraftType(entry.type);
  } else {
    const targetStudentId = studentId || state.selectedStudentId || state.students[0].id;
    const student = getStudentById(targetStudentId) || state.students[0];

    els.modalEntryTitle.textContent = 'Registrar movimiento';
    els.entryId.value = '';
    els.entryStudent.value = student.id;
    els.entryDate.value = getTodayLocalISO();
    els.entryHours.value = student.defaultHours || 2;
    els.entryPayment.value = '';
    els.entryNote.value = '';
    setEntryDraftType(type);
  }

  els.modalEntry.classList.remove('hidden');
}

function closeEntryModal() {
  els.modalEntry.classList.add('hidden');
}

async function handleSaveEntry(event) {
  event.preventDefault();

  const studentId = els.entryStudent.value;
  const date = els.entryDate.value;
  const type = state.entryDraftType;
  const hours = type === 'Clase' ? Number(els.entryHours.value) : null;
  const payment = type === 'Pago' ? Number(els.entryPayment.value) : null;
  const note = els.entryNote.value.trim();

  if (!studentId || !date) {
    showToast('Completa alumno y fecha');
    return;
  }
  if (type === 'Clase' && (!hours || hours <= 0)) {
    showToast('Indica unas horas válidas');
    return;
  }
  if (type === 'Pago' && (!payment || payment <= 0)) {
    showToast('Indica un importe válido');
    return;
  }

  const editingId = els.entryId.value;
  const existing = editingId ? state.entries.find((e) => e.id === editingId) : null;

  let record;
  if (existing) {
    record = {
      ...existing,
      studentId,
      date,
      type,
      hours,
      payment,
      note,
    };
    state.entries = state.entries.map((e) => (e.id === editingId ? record : e));
  } else {
    const maxSeq = state.entries
      .filter((e) => e.studentId === studentId && e.date === date)
      .reduce((max, e) => Math.max(max, Number(e.seq) || 0), 0);

    record = {
      id: generateId('mov'),
      studentId,
      date,
      type,
      hours,
      payment,
      seq: maxSeq + 1,
      note,
      createdAt: new Date().toISOString(),
    };
    state.entries = [...state.entries, record];
  }

  persistLocalSnapshot();
  closeEntryModal();
  render();

  if (isCloudReady()) {
    try {
      await upsertCloudEntry(state.cloudClient, state.cloudUser.id, record);
    } catch (err) {
      showToast(`Guardado local; error en nube: ${err.message}`);
      return;
    }
  }

  showToast(existing ? 'Movimiento actualizado' : `${type} guardado`);
}

async function handleDeleteEntry(entryId) {
  const entry = state.entries.find((e) => e.id === entryId);
  if (!entry) return;
  if (!confirm(`¿Borrar este movimiento (${entry.type} del ${formatDateES(entry.date)})?`)) {
    return;
  }

  state.entries = state.entries.filter((e) => e.id !== entryId);
  persistLocalSnapshot();
  render();

  if (isCloudReady()) {
    try {
      await deleteCloudEntry(state.cloudClient, entryId);
    } catch (err) {
      showToast(`Borrado local; error en nube: ${err.message}`);
      return;
    }
  }

  showToast('Movimiento eliminado');
}

// ---------------- Student Modal ----------------

function openStudentModal(student = null) {
  if (student) {
    els.modalStudentTitle.textContent = 'Editar alumno o grupo';
    els.studentId.value = student.id;
    els.studentName.value = student.name;
    els.studentRate.value = student.hourlyRate;
    els.studentDefaultHours.value = student.defaultHours || 2;
    els.studentNotes.value = student.notes || '';
    els.btnDeleteStudent.classList.remove('hidden');
  } else {
    els.modalStudentTitle.textContent = 'Nuevo alumno o grupo';
    els.studentId.value = '';
    els.studentName.value = '';
    els.studentRate.value = 12;
    els.studentDefaultHours.value = 2;
    els.studentNotes.value = '';
    els.btnDeleteStudent.classList.add('hidden');
  }
  els.modalStudent.classList.remove('hidden');
}

function closeStudentModal() {
  els.modalStudent.classList.add('hidden');
}

async function handleSaveStudent(event) {
  event.preventDefault();

  const name = els.studentName.value.trim();
  const hourlyRate = Number(els.studentRate.value);
  const defaultHours = Number(els.studentDefaultHours.value);
  const notes = els.studentNotes.value.trim();

  if (!name || !hourlyRate || hourlyRate <= 0) {
    showToast('Revisa el nombre y la tarifa');
    return;
  }

  const editingId = els.studentId.value;
  const existing = editingId ? getStudentById(editingId) : null;

  let studentRecord;
  if (existing) {
    studentRecord = {
      ...existing,
      name,
      hourlyRate,
      defaultHours: defaultHours > 0 ? defaultHours : 2,
      notes,
    };
    state.students = state.students.map((s) => (s.id === editingId ? studentRecord : s));
  } else {
    studentRecord = {
      id: generateId('stu'),
      name,
      hourlyRate,
      defaultHours: defaultHours > 0 ? defaultHours : 2,
      notes,
      active: true,
      createdAt: new Date().toISOString(),
    };
    state.students = [...state.students, studentRecord];
  }

  persistLocalSnapshot();
  closeStudentModal();
  render();

  if (isCloudReady()) {
    try {
      await upsertCloudStudent(state.cloudClient, state.cloudUser.id, studentRecord);
    } catch (err) {
      showToast(`Guardado local; error en nube: ${err.message}`);
      return;
    }
  }

  showToast(existing ? 'Alumno actualizado' : 'Alumno añadido');
}

async function handleDeleteStudent() {
  const id = els.studentId.value;
  const student = getStudentById(id);
  if (!student) return;

  if (!confirm(`¿Eliminar a "${student.name}" y todo su historial?`)) {
    return;
  }

  state.students = state.students.filter((s) => s.id !== id);
  state.entries = state.entries.filter((e) => e.studentId !== id);
  if (state.selectedStudentId === id) {
    state.selectedStudentId = null;
  }

  persistLocalSnapshot();
  closeStudentModal();
  render();

  if (isCloudReady()) {
    try {
      await deleteCloudStudent(state.cloudClient, id);
    } catch (err) {
      showToast(`Eliminado local; error en nube: ${err.message}`);
      return;
    }
  }

  showToast('Alumno eliminado');
}

// ---------------- Settings & Cloud ----------------

function refreshSettingsModalUI() {
  const cfg = getCloudConfig();
  els.cloudUrl.value = cfg?.url || '';
  els.cloudKey.value = cfg?.anonKey || '';
  els.btnCloudDisconnect.classList.toggle('hidden', !cfg);

  if (!cfg) {
    els.cloudStatusBox.innerHTML = '<strong>Modo actual: Local</strong><br><span class="help-text">Sin credenciales de Supabase configuradas.</span>';
    els.formCloudAuth.classList.add('hidden');
    els.cloudLoggedActions.classList.add('hidden');
    return;
  }

  if (state.cloudUser) {
    els.cloudStatusBox.innerHTML = `<strong>Conectado a Supabase</strong><br><span class="help-text">Sesión activa: ${escapeHtml(state.cloudUser.email)}</span>`;
    els.formCloudAuth.classList.add('hidden');
    els.cloudLoggedActions.classList.remove('hidden');
  } else {
    els.cloudStatusBox.innerHTML = '<strong>Credenciales guardadas</strong><br><span class="help-text">Inicia sesión o crea tu cuenta para sincronizar.</span>';
    els.formCloudAuth.classList.remove('hidden');
    els.cloudLoggedActions.classList.add('hidden');
  }
}

function openSettingsModal() {
  refreshSettingsModalUI();
  els.modalSettings.classList.remove('hidden');
}

function closeSettingsModal() {
  els.modalSettings.classList.add('hidden');
}

async function initCloudConnection() {
  const cfg = getCloudConfig();
  if (!cfg) {
    state.cloudClient = null;
    state.cloudUser = null;
    return;
  }

  try {
    const client = await getSupabaseClient();
    state.cloudClient = client;
    const { data } = await client.auth.getSession();
    state.cloudUser = data?.session?.user || null;

    if (state.cloudUser) {
      const cloudData = await fetchCloudData(client);
      if (cloudData.students.length > 0 || cloudData.entries.length > 0) {
        state.students = cloudData.students;
        state.entries = cloudData.entries;
        persistLocalSnapshot();
      }
    }
  } catch (err) {
    console.warn('Supabase init error:', err);
    showToast('No se pudo conectar con Supabase; usando datos locales');
  }
}

function downloadTextFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------------- Event Wiring ----------------

function bindEvents() {
  els.btnBack.addEventListener('click', () => {
    state.selectedStudentId = null;
    render();
  });

  els.btnNewStudent.addEventListener('click', () => openStudentModal());
  els.fabAdd.addEventListener('click', () => openEntryModal({ type: 'Clase' }));
  els.btnDetailAddClass.addEventListener('click', () =>
    openEntryModal({ studentId: state.selectedStudentId, type: 'Clase' })
  );
  els.btnDetailAddPay.addEventListener('click', () =>
    openEntryModal({ studentId: state.selectedStudentId, type: 'Pago' })
  );

  // Student cards clicks (delegation)
  els.studentList.addEventListener('click', (event) => {
    const quickBtn = event.target.closest('[data-quick-action]');
    if (quickBtn) {
      event.stopPropagation();
      openEntryModal({
        studentId: quickBtn.dataset.studentId,
        type: quickBtn.dataset.quickAction,
      });
      return;
    }

    const card = event.target.closest('[data-student-id], [data-open-student]');
    if (card) {
      state.selectedStudentId = card.dataset.openStudent || card.dataset.studentId;
      state.filterType = 'all';
      document.querySelectorAll('[data-filter]').forEach((b) => {
        b.classList.toggle('active', b.dataset.filter === 'all');
      });
      render();
    }
  });

  // Detail filters & layout
  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filterType = btn.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderDetail();
    });
  });

  document.querySelectorAll('[data-layout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.historyLayout = btn.dataset.layout;
      document.querySelectorAll('[data-layout]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderDetail();
    });
  });

  // History edit/delete (delegation)
  els.historyContainer.addEventListener('click', (event) => {
    const editBtn = event.target.closest('[data-edit-entry]');
    if (editBtn) {
      const entry = state.entries.find((e) => e.id === editBtn.dataset.editEntry);
      if (entry) openEntryModal({ entry });
      return;
    }

    const delBtn = event.target.closest('[data-delete-entry]');
    if (delBtn) {
      handleDeleteEntry(delBtn.dataset.deleteEntry);
    }
  });

  // Entry modal
  els.toggleTypeClass.addEventListener('click', () => setEntryDraftType('Clase'));
  els.toggleTypePay.addEventListener('click', () => setEntryDraftType('Pago'));
  els.btnCloseEntry.addEventListener('click', closeEntryModal);
  els.btnCancelEntry.addEventListener('click', closeEntryModal);
  els.formEntry.addEventListener('submit', handleSaveEntry);

  els.entryStudent.addEventListener('change', () => {
    const s = getStudentById(els.entryStudent.value);
    if (s && !els.entryId.value && state.entryDraftType === 'Clase') {
      els.entryHours.value = s.defaultHours || 2;
      syncEntryChipHighlights();
    }
    updateEntryPreview();
  });

  [els.entryDate, els.entryHours, els.entryPayment].forEach((input) => {
    input.addEventListener('input', () => {
      syncEntryChipHighlights();
      updateEntryPreview();
    });
  });

  document.querySelectorAll('#hours-chips .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.entryHours.value = btn.dataset.hours;
      syncEntryChipHighlights();
      updateEntryPreview();
    });
  });

  document.querySelectorAll('#payment-chips .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.entryPayment.value = btn.dataset.payment;
      syncEntryChipHighlights();
      updateEntryPreview();
    });
  });

  // Student modal
  els.btnCloseStudent.addEventListener('click', closeStudentModal);
  els.formStudent.addEventListener('submit', handleSaveStudent);
  els.btnDeleteStudent.addEventListener('click', handleDeleteStudent);

  // Settings modal
  els.btnOpenSettings.addEventListener('click', openSettingsModal);
  els.btnCloseSettings.addEventListener('click', closeSettingsModal);

  els.btnExportJson.addEventListener('click', () => {
    const json = exportBackupJSON({ students: state.students, entries: state.entries });
    downloadTextFile(json, `control-clases-backup-${getTodayLocalISO()}.json`, 'application/json');
    showToast('Copia JSON descargada');
  });

  els.btnImportJson.addEventListener('click', () => els.fileImportJson.click());
  els.fileImportJson.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseBackupJSON(text);
      state.students = imported.students;
      state.entries = imported.entries;
      state.selectedStudentId = null;
      persistLocalSnapshot();
      render();
      closeSettingsModal();
      showToast('Copia importada correctamente');
    } catch (err) {
      showToast(err.message || 'Error al importar JSON');
    } finally {
      event.target.value = '';
    }
  });

  els.btnResetSeed.addEventListener('click', () => {
    if (!confirm('¿Restaurar los datos iniciales de "Diego y Enrique" desde el Excel? Se sobrescribirán los datos locales actuales.')) {
      return;
    }
    const seed = resetLocalToSeed();
    state.students = seed.students;
    state.entries = seed.entries;
    state.selectedStudentId = null;
    render();
    closeSettingsModal();
    showToast('Datos iniciales restaurados');
  });

  // Cloud config & auth
  els.formCloudConfig.addEventListener('submit', async (event) => {
    event.preventDefault();
    const url = els.cloudUrl.value.trim();
    const anonKey = els.cloudKey.value.trim();
    if (!url || !anonKey) {
      showToast('Introduce URL y Anon Key');
      return;
    }
    saveCloudConfig({ url, anonKey });
    clearSupabaseClientCache();
    await initCloudConnection();
    refreshSettingsModalUI();
    render();
    showToast('Credenciales guardadas');
  });

  els.btnCloudDisconnect.addEventListener('click', () => {
    saveCloudConfig(null);
    clearSupabaseClientCache();
    state.cloudClient = null;
    state.cloudUser = null;
    refreshSettingsModalUI();
    render();
    showToast('Desconectado de la nube');
  });

  els.formCloudAuth.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const client = state.cloudClient || (await getSupabaseClient());
      const { data, error } = await client.auth.signInWithPassword({
        email: els.authEmail.value.trim(),
        password: els.authPassword.value,
      });
      if (error) throw error;
      state.cloudUser = data.user;
      const cloudData = await fetchCloudData(client);
      if (cloudData.students.length > 0 || cloudData.entries.length > 0) {
        state.students = cloudData.students;
        state.entries = cloudData.entries;
        persistLocalSnapshot();
      }
      refreshSettingsModalUI();
      render();
      showToast('Sesión iniciada');
    } catch (err) {
      showToast(err.message || 'Error al iniciar sesión');
    }
  });

  els.btnAuthSignup.addEventListener('click', async () => {
    try {
      const client = state.cloudClient || (await getSupabaseClient());
      const { data, error } = await client.auth.signUp({
        email: els.authEmail.value.trim(),
        password: els.authPassword.value,
      });
      if (error) throw error;
      if (data.session?.user) {
        state.cloudUser = data.session.user;
        showToast('Cuenta creada y conectada');
      } else {
        showToast('Cuenta creada. Revisa tu correo si pide confirmación.');
      }
      refreshSettingsModalUI();
      render();
    } catch (err) {
      showToast(err.message || 'Error al registrar cuenta');
    }
  });

  els.btnCloudPushLocal.addEventListener('click', async () => {
    if (!isCloudReady()) return;
    try {
      await pushLocalDataToCloud(state.cloudClient, state.cloudUser.id, {
        students: state.students,
        entries: state.entries,
      });
      showToast('Datos locales subidos a Supabase');
    } catch (err) {
      showToast(err.message || 'Error al subir datos');
    }
  });

  els.btnCloudSyncPull.addEventListener('click', async () => {
    if (!isCloudReady()) return;
    try {
      const cloudData = await fetchCloudData(state.cloudClient);
      state.students = cloudData.students;
      state.entries = cloudData.entries;
      persistLocalSnapshot();
      render();
      showToast('Datos actualizados desde la nube');
    } catch (err) {
      showToast(err.message || 'Error al sincronizar');
    }
  });

  els.btnAuthSignout.addEventListener('click', async () => {
    if (!state.cloudClient) return;
    await state.cloudClient.auth.signOut();
    state.cloudUser = null;
    refreshSettingsModalUI();
    render();
    showToast('Sesión cerrada');
  });

  // Close modals when tapping backdrop
  [els.modalEntry, els.modalStudent, els.modalSettings].forEach((backdrop) => {
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        backdrop.classList.add('hidden');
      }
    });
  });
}

// ---------------- Bootstrap ----------------

async function bootstrap() {
  const local = loadLocalData();
  state.students = local.students;
  state.entries = local.entries;

  bindEvents();
  render();

  await initCloudConnection();
  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

bootstrap();
