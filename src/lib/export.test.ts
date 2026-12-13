import { describe, expect, it } from "vitest";
import * as ExcelJS from "exceljs";
import { buildStudentsWorkbook } from "./export";

async function readRows(buf: Buffer): Promise<unknown[][]> {
  const wb = new ExcelJS.Workbook();
  await (wb.xlsx.load as (b: unknown) => Promise<ExcelJS.Workbook>)(buf);
  const ws = wb.getWorksheet("Students");
  if (!ws) throw new Error("Students sheet missing");
  const rows: unknown[][] = [];
  ws.eachRow((row) => rows.push(row.values as unknown[]));
  return rows;
}

describe("buildStudentsWorkbook", () => {
  it("writes header + student rows with marks and statuses", async () => {
    const buf = await buildStudentsWorkbook({
      classLabel: "DB-01",
      assessments: [{ id: "a1", heading: "Algorithms · TD 1" }],
      rows: [
        {
          studentName: "Student One",
          email: "yacine@example.com",
          general: 12.5,
          cells: { a1: { value: 13, status: "verified" } },
        },
        {
          studentName: "Lina Meziane",
          email: "lina@example.com",
          general: null,
          cells: { a1: { value: null, status: "missing" } },
        },
      ],
    });
    const rows = await readRows(buf);
    const header = rows[0].slice(1) as string[];
    expect(header[0]).toBe("Student");
    expect(header[1]).toBe("Email");
    expect(header[2]).toBe("General");
    expect(header[3]).toContain("Algorithms · TD 1");
    const r1 = rows[1].slice(1);
    expect(r1[0]).toBe("Student One");
    expect(r1[2]).toBe(12.5);
    expect(r1[3]).toBe(13);
    expect(r1[4]).toBe("verified");
    const r2 = rows[2].slice(1);
    expect(r2[0]).toBe("Lina Meziane");
    expect(r2[4]).toBe("missing");
  });

  it("neutralizes spreadsheet formula injection in student-controlled cells", async () => {
    const buf = await buildStudentsWorkbook({
      classLabel: "DB-01",
      assessments: [],
      rows: [
        {
          studentName: "=HYPERLINK(\"https://evil.example\",\"click\")",
          email: "+cmd@example.com",
          general: null,
          cells: {},
        },
      ],
    });
    const rows = await readRows(buf);
    const r = rows[1].slice(1) as string[];
    expect(r[0].startsWith("'=")).toBe(true);
    expect(r[1].startsWith("'+")).toBe(true);
  });

  it("produces a valid workbook with headers only when there are no rows", async () => {
    const buf = await buildStudentsWorkbook({
      classLabel: "DB-01",
      assessments: [],
      rows: [],
    });
    const rows = await readRows(buf);
    expect(rows).toHaveLength(1);
    expect((rows[0].slice(1) as string[])[0]).toBe("Student");
  });
});
