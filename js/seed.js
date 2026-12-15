/**
 * Initial dataset extracted directly from:
 * "Contabilidad Clases Diego y Enrique.xlsx" (sheet "Hoja 2", Tarifa = 12 EUR/h)
 */

export const SEED_STUDENT_ID = 'student-diego-enrique';

export function createSeedData() {
  const student = {
    id: SEED_STUDENT_ID,
    name: 'Diego y Enrique',
    hourlyRate: 12,
    defaultHours: 2,
    notes: 'Importado desde Contabilidad Clases Diego y Enrique.xlsx',
    active: true,
    createdAt: '2026-09-07T10:00:00.000Z',
  };

  const rawRows = [
    { date: '2026-09-07', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-09-09', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-09-09', type: 'Pago', payment: 160, hours: null },
    { date: '2026-09-11', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-09-22', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-09-25', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-10-02', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-10-09', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-10-16', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-10-23', type: 'Pago', payment: 200, hours: null },
    { date: '2026-10-23', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-10-30', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-11-06', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-11-13', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-11-20', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-11-27', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-12-04', type: 'Clase', payment: null, hours: 2 },
    { date: '2026-12-11', type: 'Clase', payment: null, hours: 2 },
  ];

  const entries = rawRows.map((row, index) => ({
    id: `seed-de-${index + 1}`,
    studentId: SEED_STUDENT_ID,
    date: row.date,
    type: row.type,
    payment: row.payment,
    hours: row.hours,
    seq: index + 1,
    note: '',
    createdAt: `${row.date}T12:${String(index).padStart(2, '0')}:00.000Z`,
  }));

  return {
    students: [student],
    entries,
  };
}
