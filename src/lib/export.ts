import * as ExcelJS from "exceljs";

export interface ExportCell {
  value: number | null;
  status: string;
}

export interface ExportRow {
  studentName: string;
  email: string;
  general: number | null;
  cells: Record<string, ExportCell>;
}

export interface ExportInput {
  classLabel: string;
  assessments: { id: string; heading: string }[];
  rows: ExportRow[];
}

/** Neutralize spreadsheet formula injection in student-controlled text. */
export function sanitizeCell(s: string): string {
  return /^[=+@-]/.test(s) || s.startsWith("\t") || s.startsWith("\r") ? `'${s}` : s;
}

/** Build the teacher XLSX workbook: one sheet, students × assessments. */
export async function buildStudentsWorkbook(input: ExportInput): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Nuqta";
  const ws = wb.addWorksheet("Students");
  ws.columns = [
    { header: "Student", key: "student", width: 26 },
    { header: "Email", key: "email", width: 30 },
    { header: "General", key: "general", width: 12 },
    ...input.assessments.flatMap((a) => [
      { header: `${a.heading} — mark`, key: `${a.id}-value`, width: 14 },
      { header: `${a.heading} — status`, key: `${a.id}-status`, width: 14 },
    ]),
  ];
  for (const r of input.rows) {
    const obj: Record<string, unknown> = {
      student: sanitizeCell(r.studentName),
      email: sanitizeCell(r.email),
      general: r.general,
    };
    for (const a of input.assessments) {
      const cell = r.cells[a.id];
      obj[`${a.id}-value`] = cell?.value ?? null;
      obj[`${a.id}-status`] = cell?.status ?? "missing";
    }
    ws.addRow(obj);
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}
