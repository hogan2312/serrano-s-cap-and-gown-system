// Pure label document/PDF generation. Kept separate from page state and UI.
import type { Student } from "./students.types";
import { escapeHtml } from "./students.utils";

export type LabelDocumentContext = {
  gownColor: string;
  schoolName: string;
  sectionName: string;
};

export function createLabelsDocument(rows: Student[], context: LabelDocumentContext, options?: { blankCount?: number }) {
    const gownColor = escapeHtml(context.gownColor ?? "BLACK");
    const schoolName = escapeHtml(context.schoolName ?? "");
    const sectionName = escapeHtml(context.sectionName ?? "");
    const blankCount = options?.blankCount ?? 0;
    const isBlank = blankCount > 0;
    const entries = isBlank
      ? Array.from({ length: blankCount }, () => null)
      : rows;
    const rowCount = Math.max(1, Math.ceil(entries.length / 4));
    const tableRows = Array.from({ length: rowCount }, (_, rowIndex) => {
      const slice = entries.slice(rowIndex * 4, rowIndex * 4 + 4);
      const cells = slice
        .map((item, idxInRow) => {
          const number = rowIndex * 4 + idxInRow + 1;
          if (isBlank) {
            return `<td><article class="label label--blank">
            <div class="hdr"><span class="brand">SERRANO'S CAP &amp; GOWN</span><span class="pill">${gownColor} GOWN</span></div>
            <div class="blank-lines">
              <div>SCHOOL: <span class="line"></span></div>
              <div>SECTION: <span class="line"></span></div>
              <div class="blank-name">NAME: <span class="line line--bold"></span></div>
            </div>
            <div class="foot"><span>GOWN SIZE:</span><span class="line line--size"></span></div>
          </article></td>`;
          }
          const student = item as Student;
          return `<td><article class="label">
          <div class="hdr"><span class="brand">SERRANO'S CAP &amp; GOWN</span><span class="pill">${gownColor} GOWN</span></div>
          <div class="meta"><div class="school">${schoolName}</div><div class="section">${sectionName}</div></div>
          <div class="name"><span class="num">${number}.</span> ${escapeHtml(student.full_name)}</div>
          <div class="foot"><span>GOWN SIZE</span><strong>${escapeHtml(student.gown_size)}</strong></div>
        </article></td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    }).join("");

    return `<!doctype html><html><head><meta charset="utf-8"><title>SCAG Labels</title><style>
      @page{size:13in 8.5in landscape;margin:.25in}
      html,body{margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff}
      table{width:100%;border-collapse:collapse;table-layout:fixed;border:1.25pt solid #000}
      td{padding:0;vertical-align:top;border:.9pt solid #000;height:1.5in}
      .label{height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;background:#fff}
      .hdr{display:flex;align-items:center;justify-content:space-between;padding:1.4mm 2.2mm;background:#efefef;border-bottom:.6pt solid #333}
      .brand{font-size:6.8pt;font-weight:800;text-transform:uppercase}
      .pill{font-size:6.4pt;font-weight:800}
      .meta{padding:1.4mm 2.4mm 1mm;border-bottom:.5pt solid #bbb}
      .school{font-size:7.2pt;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .section{font-size:6.8pt;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .name{padding:1.6mm 2.4mm;font-size:11pt;font-weight:800;line-height:1.15;overflow-wrap:anywhere}
      .foot{display:flex;align-items:center;justify-content:space-between;padding:1.3mm 2.4mm;border-top:.6pt solid #333}
      .foot span{font-size:7pt;font-weight:700;color:#333}
      .foot strong{font-size:14pt;font-weight:900}
      .blank-lines{padding:1.6mm 2.4mm;font-size:6.8pt;font-weight:700;display:flex;flex-direction:column;gap:2.2mm}
      .blank-lines .line{display:inline-block;border-bottom:.6pt solid #777;width:72%}
      .blank-lines .line--bold{border-bottom:.8pt solid #000;width:76%}
      .line--size{display:inline-block;border-bottom:.7pt solid #666;width:62%}
      </style></head><body><table>${tableRows}</table></body></html>`;
  }

export function createLabelsPdf(rows: Student[], context: LabelDocumentContext, options?: { blankCount?: number }) {
    const pageW = 936,
      pageH = 612,
      marginX = 20,
      marginY = 20;
    const cols = 4;
    const isBlank = (options?.blankCount ?? 0) > 0;
    const totalCells = isBlank ? (options?.blankCount ?? 8) : rows.length;
    const rowCount = Math.max(1, Math.ceil(totalCells / cols));
    const cellW = (pageW - marginX * 2) / cols;
    const cellH = Math.min(118.4, (pageH - marginY * 2) / rowCount);
    const esc = (v: string) =>
      v.replace(/[\\()]/g, (m) => `\\${m}`).replace(/[^\x20-\x7e]/g, " ");
    const rect = (
      x: number,
      y: number,
      w: number,
      h: number,
      fill: string,
      stroke?: string,
      lw = 0.9,
    ) =>
      `${lw} w ${fill} ${stroke ? `${stroke} ` : ""}${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${stroke ? "B" : "f"}\n`;
    const txt = (
      s: string,
      x: number,
      y: number,
      size: number,
      bold: boolean,
      color = "0 0 0 rg",
    ) =>
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${color} 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${esc(s)}) Tj ET\n`;

    const objects: string[] = [];
    const add = (body: string) => {
      objects.push(body);
      return objects.length;
    };
    const catalogId = add("");
    const pagesId = add("");
    const fontRegularId = add(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    );
    const fontBoldId = add(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    );
    const gownColor = `${context.gownColor ?? "BLACK"} GOWN`;
    const schoolName = context.schoolName ?? "";
    const sectionName = context.sectionName ?? "";

    let stream = rect(
      marginX,
      pageH - marginY - cellH * rowCount,
      pageW - marginX * 2,
      cellH * rowCount,
      "1 1 1 rg",
      "0 0 0 RG",
      1.25,
    );
    for (let index = 0; index < totalCells; index++) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = marginX + col * cellW;
      const y = pageH - marginY - (row + 1) * cellH;
      stream += rect(x, y, cellW, cellH, "1 1 1 rg", "0 0 0 RG", 0.9);
      stream += rect(
        x,
        y + cellH - 18,
        cellW,
        18,
        "0.94 0.94 0.94 rg",
        "0.2 0.2 0.2 RG",
        0.6,
      );
      stream += txt("SERRANO'S CAP & GOWN", x + 7, y + cellH - 12.5, 6.8, true);
      stream += txt(
        gownColor,
        x + cellW - 7 - gownColor.length * 3.8,
        y + cellH - 12.5,
        6.8,
        true,
      );
      stream += `0.2 0.2 0.2 RG 0.6 w ${x.toFixed(2)} ${(y + 22).toFixed(2)} m ${(x + cellW).toFixed(2)} ${(y + 22).toFixed(2)} l S\n`;
      if (isBlank) {
        stream += txt("SCHOOL:", x + 7, y + cellH - 29, 6.4, true);
        stream += `0.53 0.53 0.53 RG 0.5 w ${(x + 41).toFixed(2)} ${(y + cellH - 30).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 30).toFixed(2)} l S\n`;
        stream += txt("SECTION:", x + 7, y + cellH - 43, 6.4, true);
        stream += `0.53 0.53 0.53 RG 0.5 w ${(x + 45).toFixed(2)} ${(y + cellH - 44).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 44).toFixed(2)} l S\n`;
        stream += txt("NAME:", x + 7, y + cellH - 60, 6.4, true);
        stream += `0 0 0 RG 0.7 w ${(x + 35).toFixed(2)} ${(y + cellH - 62).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 62).toFixed(2)} l S\n`;
        stream += txt(
          "GOWN SIZE:",
          x + 7,
          y + 7.5,
          7.0,
          true,
          "0.2 0.2 0.2 rg",
        );
        stream += `0.4 0.4 0.4 RG 0.6 w ${(x + 55).toFixed(2)} ${(y + 7).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + 7).toFixed(2)} l S\n`;
      } else {
        const student = rows[index];
        stream += txt(
          schoolName.slice(0, 38),
          x + 7,
          y + cellH - 30,
          7.0,
          true,
        );
        stream += txt(
          sectionName.slice(0, 40),
          x + 7,
          y + cellH - 40,
          6.8,
          false,
          "0.2 0.2 0.2 rg",
        );
        stream += `0.73 0.73 0.73 RG 0.5 w ${(x + 7).toFixed(2)} ${(y + cellH - 46).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 46).toFixed(2)} l S\n`;
        stream += txt(
          `${index + 1}. ${student.full_name}`.slice(0, 28),
          x + 7,
          y + cellH - 62,
          11,
          true,
        );
        stream += txt("GOWN SIZE", x + 7, y + 7.5, 7.0, true, "0.2 0.2 0.2 rg");
        const sizeStr = String(student.gown_size);
        stream += txt(
          sizeStr,
          x + cellW - 7 - sizeStr.length * 8.2,
          y + 6,
          14,
          true,
        );
      }
    }

    const streamId = add(
      `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}endstream`,
    );
    const pageId = add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`;

    let pdf = "%PDF-1.4\n%SCAG\n";
    const offsets: number[] = [0];
    objects.forEach((object, index) => {
      offsets.push(new TextEncoder().encode(pdf).length);
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xrefOffset = new TextEncoder().encode(pdf).length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
      .slice(1)
      .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
      .join(
        "",
      )}trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return new Blob([pdf], { type: "application/pdf" });
  }
