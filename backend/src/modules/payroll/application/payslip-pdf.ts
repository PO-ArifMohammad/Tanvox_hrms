import PDFDocument from 'pdfkit';
import type { Readable } from 'node:stream';

export interface PayslipPdfData {
  company: { name: string; address?: string | null; pfRegNo?: string | null; esiRegNo?: string | null };
  period: string;
  employee: { code: string; name: string; designation: string; department: string; pan?: string | null; uan?: string | null; bankAccount?: string | null; joinedOn: string };
  slip: {
    daysInMonth: number; paidDays: number; lopDays: number; basic: number; hra: number; specialAllowance: number; conveyance: number;
    otherAllowance: number; bonus: number; gross: number; pfEmployee: number; esiEmployee: number; professionalTax: number; tds: number;
    otherDeductions: number; totalDeductions: number; reimbursements: number; net: number; taxRegime: string;
  };
}

/** "Rupees Seventy Two Thousand One Hundred Eighty Only" — Indian numbering (lakh, crore). */
export function amountInWords(n: number): string {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`);
  const three = (x: number) => (x >= 100 ? `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? ` ${two(x % 100)}` : ''}` : two(x));
  if (n === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (rest) parts.push(three(rest));
  return `Rupees ${parts.join(' ')} Only`;
}

const inr = (n: number) => `Rs. ${n.toLocaleString('en-IN')}`;

export function renderPayslipPdf(d: PayslipPdfData): Readable {
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Payslip ${d.period} — ${d.employee.name}` } });
  const ink = '#1c1b17';
  const ledger = '#1F4D3D';
  const rule = '#d9d3c4';
  const left = 48;
  const width = doc.page.width - 96;

  doc.fillColor(ledger).font('Helvetica-Bold').fontSize(16).text(d.company.name, left, 48);
  doc.fillColor('#5b6b6e').font('Helvetica').fontSize(9);
  if (d.company.address) doc.text(d.company.address);
  const regs = [d.company.pfRegNo && `PF: ${d.company.pfRegNo}`, d.company.esiRegNo && `ESI: ${d.company.esiRegNo}`].filter(Boolean).join('   ');
  if (regs) doc.text(regs);
  doc.moveDown(0.6).fillColor(ink).font('Helvetica-Bold').fontSize(12).text(`Payslip for ${d.period}`);
  doc.moveTo(left, doc.y + 6).lineTo(left + width, doc.y + 6).strokeColor(rule).stroke();
  doc.moveDown(1);

  const info: Array<[string, string]> = [
    ['Employee', d.employee.name], ['Employee ID', d.employee.code],
    ['Designation', d.employee.designation], ['Department', d.employee.department],
    ['Date of joining', d.employee.joinedOn], ['PAN', d.employee.pan ?? '—'],
    ['UAN', d.employee.uan ?? '—'], ['Bank A/C', d.employee.bankAccount ? `XXXX${d.employee.bankAccount.slice(-4)}` : '—'],
    ['Days in month', String(d.slip.daysInMonth)], ['Paid days', String(d.slip.paidDays)],
    ['LOP days', String(d.slip.lopDays)], ['Tax regime', d.slip.taxRegime === 'NEW' ? 'New regime' : 'Old regime'],
  ];
  doc.fontSize(9);
  const colW = width / 2;
  let y = doc.y;
  info.forEach(([k, v], i) => {
    const x = left + (i % 2) * colW;
    if (i % 2 === 0 && i > 0) y += 16;
    doc.fillColor('#5b6b6e').font('Helvetica').text(k, x, y, { width: 110 });
    doc.fillColor(ink).font('Helvetica-Bold').text(v, x + 110, y, { width: colW - 120 });
  });
  y += 30;

  const earnings: Array<[string, number]> = [
    ['Basic', d.slip.basic], ['House Rent Allowance', d.slip.hra], ['Special Allowance', d.slip.specialAllowance],
    ...(d.slip.conveyance ? [['Conveyance', d.slip.conveyance] as [string, number]] : []),
    ...(d.slip.otherAllowance ? [['Other Allowance', d.slip.otherAllowance] as [string, number]] : []),
    ...(d.slip.bonus ? [['Bonus', d.slip.bonus] as [string, number]] : []),
  ];
  const deductions: Array<[string, number]> = [
    ['Provident Fund', d.slip.pfEmployee], ['ESI', d.slip.esiEmployee], ['Professional Tax', d.slip.professionalTax],
    ['Income Tax (TDS)', d.slip.tds], ...(d.slip.otherDeductions ? [['Other Deductions', d.slip.otherDeductions] as [string, number]] : []),
  ];

  const table = (title: string, rows: Array<[string, number]>, total: [string, number], x: number) => {
    let ty = y;
    doc.rect(x, ty, colW - 8, 20).fill('#efeadf');
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(9).text(title, x + 8, ty + 6);
    ty += 24;
    doc.font('Helvetica');
    for (const [k, v] of rows) {
      doc.fillColor(ink).text(k, x + 8, ty).text(inr(v), x, ty, { width: colW - 16, align: 'right' });
      ty += 16;
    }
    return { ty, total, x };
  };
  const a = table('Earnings', earnings, ['Gross Earnings', d.slip.gross], left);
  const b = table('Deductions', deductions, ['Total Deductions', d.slip.totalDeductions], left + colW + 8);
  const totalY = Math.max(a.ty, b.ty) + 4;
  for (const t of [a, b]) {
    doc.moveTo(t.x, totalY).lineTo(t.x + colW - 8, totalY).strokeColor(rule).stroke();
    doc.font('Helvetica-Bold').fillColor(ink).text(t.total[0], t.x + 8, totalY + 6).text(inr(t.total[1]), t.x, totalY + 6, { width: colW - 16, align: 'right' });
  }

  let ny = totalY + 34;
  if (d.slip.reimbursements) {
    doc.font('Helvetica').fillColor(ink).text('Expense reimbursements (non-taxable)', left + 8, ny).text(inr(d.slip.reimbursements), left, ny, { width: width - 8, align: 'right' });
    ny += 20;
  }
  doc.rect(left, ny, width, 34).fill(ledger);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(12).text('Net Pay', left + 12, ny + 11).text(inr(d.slip.net), left, ny + 11, { width: width - 12, align: 'right' });
  doc.fillColor(ink).font('Helvetica-Oblique').fontSize(9).text(amountInWords(d.slip.net), left, ny + 44);
  doc.fillColor('#8a8a80').font('Helvetica').fontSize(8).text('This is a computer-generated payslip and does not require a signature.', left, doc.page.height - 80, { width, align: 'center' });

  doc.end();
  return doc as unknown as Readable;
}
