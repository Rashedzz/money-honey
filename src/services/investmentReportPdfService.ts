import {
  PaperAssetUnion,
  FDRAsset,
  DPSAsset,
  SanchaypatraAsset,
  computeRemainingMonths,
} from './paperAssetsManager';

export type InvestmentReportFilterType = 'FDR' | 'DPS' | 'SANCHAYPATRA' | 'ALL';

export interface InvestmentReportTableRow {
  si: number;
  id: string;
  assetType: 'FDR' | 'DPS' | 'Sanchaypatra';
  instrumentNo: string;
  bank: string;
  branch: string;
  amount: number;
  amountSubLabel?: string;
  dateOfOpening: string;
  dateOfClosing: string;
  remainingMonthsText: string;
  remainingMonthsNumeric: number;
  isMatured: boolean;
  profitPercentText: string;
  profitRateNumeric: number;
  sourceTaxPercent: number;
  profitDepositSchedule: string;
  netPayoutPerCycle: number;
  monthlyNetEquivalent: number;
  remarks: string;
  rawAsset: PaperAssetUnion;
}

export interface InvestmentReportSummary {
  reportTitle: string;
  numberColumnHeader: string;
  filterType: InvestmentReportFilterType;
  rows: InvestmentReportTableRow[];
  totalPrincipal: number;
  weightedAvgRate: number;
  totalMonthlyNetProfit: number;
  totalAnnualNetProfit: number;
  maturedCount: number;
  closingSoonCount: number; // <= 3 months
}

function sanitizePdfAscii(input: string): string {
  if (!input) return '';
  // Replace Taka symbol for Type-1 Helvetica WinAnsi compatibility
  let s = input.replace(/৳/g, 'Tk ').replace(/[•·]/g, '-').replace(/[—–]/g, '-');
  // Map common Bangla Sanchaypatra names if present
  if (/[^\x20-\x7E]/.test(s)) {
    if (s.includes('৩-মাস') || s.includes('সঞ্চয়পত্র')) {
      s = s.replace(/[^\x20-\x7E]+/g, '3-Month Profit Sanchaypatra ').trim();
    } else {
      s = s.replace(/[^\x20-\x7E]/g, '').trim();
    }
  }
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function truncateText(str: string, maxLen: number): string {
  if (!str) return '';
  if (str.length <= maxLen) return str;
  return `${str.slice(0, Math.max(1, maxLen - 2))}..`;
}

export class InvestmentReportPdfService {
  public static buildReport(
    assets: PaperAssetUnion[],
    filterType: InvestmentReportFilterType
  ): InvestmentReportSummary {
    const filtered = assets.filter((a) => {
      if (filterType === 'FDR') return a.type === 'FDR';
      if (filterType === 'DPS') return a.type === 'DPS';
      if (filterType === 'SANCHAYPATRA') return a.type === 'Sanchaypatra';
      return true;
    });

    // Sort by Date of Opening ascending (chronological register order)
    const sorted = [...filtered].sort((a, b) => {
      const da = a.type === 'Sanchaypatra' ? a.activationDate : a.openingDate;
      const db = b.type === 'Sanchaypatra' ? b.activationDate : b.openingDate;
      return (da || '').localeCompare(db || '');
    });

    const rows: InvestmentReportTableRow[] = sorted.map((item, idx) => {
      const rem = computeRemainingMonths(item.maturityDate);

      if (item.type === 'FDR') {
        const f = item as FDRAsset;
        const intervals =
          f.payoutInterval === 'Monthly' ? 12 : f.payoutInterval === '3 Months' ? 4 : 1;
        const grossYr = f.amount * ((f.profitRateYearly || 0) / 100);
        const netYr = grossYr * (1 - (f.sourceTaxPercent || 0) / 100);
        const netCycle =
          f.payoutInterval === 'At Maturity'
            ? Math.round((netYr * (f.tenorMonths || 12)) / 12)
            : Math.round(netYr / intervals);
        const monthlyEq = Math.round(netYr / 12);

        const defaultRemarkParts: string[] = [];
        if (f.remarks && f.remarks.trim()) defaultRemarkParts.push(f.remarks.trim());
        if (f.linkedAccountNo && f.linkedAccountNo !== 'N/A') {
          defaultRemarkParts.push(`A/C: ${f.linkedAccountNo}`);
        }
        defaultRemarkParts.push(rem.isMatured ? 'Ready for Encashment/Renewal' : `${f.tenorMonths || 12}M Tenor`);

        return {
          si: idx + 1,
          id: f.id,
          assetType: 'FDR',
          instrumentNo: f.fdrNumber || f.id,
          bank: f.bankName || 'Commercial Bank',
          branch: f.address || '',
          amount: f.amount || 0,
          dateOfOpening: f.openingDate || '—',
          dateOfClosing: f.maturityDate || '—',
          remainingMonthsText: rem.monthsText,
          remainingMonthsNumeric: rem.numericMonths,
          isMatured: rem.isMatured,
          profitPercentText: `${Number(f.profitRateYearly || 0).toFixed(2)}% (Tax ${f.sourceTaxPercent || 0}%)`,
          profitRateNumeric: f.profitRateYearly || 0,
          sourceTaxPercent: f.sourceTaxPercent || 0,
          profitDepositSchedule: `${f.payoutInterval} (+৳${netCycle.toLocaleString('en-IN')})`,
          netPayoutPerCycle: netCycle,
          monthlyNetEquivalent: monthlyEq,
          remarks: defaultRemarkParts.join(' • '),
          rawAsset: item,
        };
      }

      if (item.type === 'DPS') {
        const d = item as DPSAsset;
        const estProfit = Math.max(0, (d.projectedMaturityAmount || 0) - (d.totalDepositedSoFar || 0));
        const monthlyEq = Math.round(
          ((d.totalDepositedSoFar || 0) * ((d.profitRateYearly || 0) / 100)) / 12
        );
        const defaultRemarkParts: string[] = [];
        if (d.remarks && d.remarks.trim()) defaultRemarkParts.push(d.remarks.trim());
        defaultRemarkParts.push(`EMI ৳${(d.monthlyEmi || 0).toLocaleString('en-IN')}/mo (Day ${d.depositDayOfMonth || 10})`);
        if (d.linkedAccountNo && d.linkedAccountNo !== 'N/A') {
          defaultRemarkParts.push(`A/C: ${d.linkedAccountNo}`);
        }

        return {
          si: idx + 1,
          id: d.id,
          assetType: 'DPS',
          instrumentNo: d.dpsNumber || d.id,
          bank: d.bankName || 'Commercial Bank',
          branch: d.address || '',
          amount: d.totalDepositedSoFar || 0,
          amountSubLabel: `EMI ৳${(d.monthlyEmi || 0).toLocaleString('en-IN')}/mo`,
          dateOfOpening: d.openingDate || '—',
          dateOfClosing: d.maturityDate || '—',
          remainingMonthsText: rem.monthsText,
          remainingMonthsNumeric: rem.numericMonths,
          isMatured: rem.isMatured,
          profitPercentText: `${Number(d.profitRateYearly || 0).toFixed(2)}% (${d.tenorYears}Y)`,
          profitRateNumeric: d.profitRateYearly || 0,
          sourceTaxPercent: 5,
          profitDepositSchedule: `At Maturity (৳${Math.round(d.projectedMaturityAmount || 0).toLocaleString('en-IN')})`,
          netPayoutPerCycle: estProfit,
          monthlyNetEquivalent: monthlyEq,
          remarks: defaultRemarkParts.join(' • '),
          rawAsset: item,
        };
      }

      const sp = item as SanchaypatraAsset;
      const intervals =
        sp.payoutInterval === 'Monthly' ? 12 : sp.payoutInterval === '3 Months' ? 4 : 1;
      const grossYr = sp.amount * ((sp.profitRateYearly || 0) / 100);
      const netYr = grossYr * (1 - (sp.sourceTaxPercent || 0) / 100);
      const netCycle = Math.round(sp.netProfitPerInterval || netYr / intervals);
      const monthlyEq = Math.round(sp.monthlyProfit || netYr / 12);

      const defaultRemarkParts: string[] = [];
      if (sp.remarks && sp.remarks.trim()) defaultRemarkParts.push(sp.remarks.trim());
      if (sp.linkedAccountNo && sp.linkedAccountNo !== 'N/A') {
        defaultRemarkParts.push(`Credit A/C: ${sp.linkedAccountNo}`);
      }
      defaultRemarkParts.push(rem.isMatured ? 'Matured Certificate' : 'Govt NSD Sovereign');

      return {
        si: idx + 1,
        id: sp.id,
        assetType: 'Sanchaypatra',
        instrumentNo: sp.certificateNumber || sp.id,
        bank: sp.bankName || sp.institution || 'Sonali Bank PLC',
        branch: sp.address || '',
        amount: sp.amount || 0,
        dateOfOpening: sp.activationDate || '—',
        dateOfClosing: sp.maturityDate || '—',
        remainingMonthsText: rem.monthsText,
        remainingMonthsNumeric: rem.numericMonths,
        isMatured: rem.isMatured,
        profitPercentText: `${Number(sp.profitRateYearly || 0).toFixed(2)}% (Tax ${sp.sourceTaxPercent || 0}%)`,
        profitRateNumeric: sp.profitRateYearly || 0,
        sourceTaxPercent: sp.sourceTaxPercent || 0,
        profitDepositSchedule: `${sp.payoutInterval} (+৳${netCycle.toLocaleString('en-IN')})`,
        netPayoutPerCycle: netCycle,
        monthlyNetEquivalent: monthlyEq,
        remarks: defaultRemarkParts.join(' • '),
        rawAsset: item,
      };
    });

    const totalPrincipal = rows.reduce((s, r) => s + r.amount, 0);
    const weightedRateSum = rows.reduce((s, r) => s + r.amount * r.profitRateNumeric, 0);
    const weightedAvgRate =
      totalPrincipal > 0 ? Math.round((weightedRateSum / totalPrincipal) * 100) / 100 : 0;
    const totalMonthlyNetProfit = rows.reduce((s, r) => s + r.monthlyNetEquivalent, 0);
    const totalAnnualNetProfit = totalMonthlyNetProfit * 12;
    const maturedCount = rows.filter((r) => r.isMatured).length;
    const closingSoonCount = rows.filter(
      (r) => !r.isMatured && r.remainingMonthsNumeric <= 3
    ).length;

    const reportTitle =
      filterType === 'FDR'
        ? 'Fixed Deposit Receipt (FDR) Investment Statement'
        : filterType === 'DPS'
        ? 'Monthly Deposit Pension Scheme (DPS) Statement'
        : filterType === 'SANCHAYPATRA'
        ? 'Government Sanchaypatra Investment Statement'
        : 'Consolidated Financial Investments Report (FDR, DPS & Sanchaypatra)';

    const numberColumnHeader =
      filterType === 'FDR'
        ? 'FDR No'
        : filterType === 'DPS'
        ? 'DPS No'
        : filterType === 'SANCHAYPATRA'
        ? 'Certificate No'
        : 'FDR / Cert No';

    return {
      reportTitle,
      numberColumnHeader,
      filterType,
      rows,
      totalPrincipal,
      weightedAvgRate,
      totalMonthlyNetProfit,
      totalAnnualNetProfit,
      maturedCount,
      closingSoonCount,
    };
  }

  /**
   * Generates a real binary PDF-1.4 A4 Landscape file (842 x 595 pt) with zero external dependencies
   * and triggers an immediate `.pdf` file download on mobile & desktop browsers.
   */
  public static downloadDirectPdf(summary: InvestmentReportSummary, ownerName = 'Account Holder'): void {
    if (typeof window === 'undefined' || !window.document) return;

    const pageW = 842; // A4 Landscape width
    const pageH = 595; // A4 Landscape height
    const marginX = 28;
    const tableW = pageW - marginX * 2; // 786 pt

    // 10 exact requested columns totaling 786 pt
    const cols = [
      { key: 'si', title: 'Si', w: 26 },
      { key: 'no', title: summary.numberColumnHeader, w: 88 },
      { key: 'bank', title: 'Bank', w: 108 },
      { key: 'amt', title: 'Amount (BDT)', w: 82 },
      { key: 'open', title: 'Date of Opening', w: 68 },
      { key: 'close', title: 'Date of Closing', w: 68 },
      { key: 'rem', title: 'Remaining Months', w: 74 },
      { key: 'rate', title: 'Profit %', w: 72 },
      { key: 'dep', title: 'Profit Deposit', w: 98 },
      { key: 'remk', title: 'Remarks', w: 102 },
    ];

    const rowsPerPage = 16;
    const rowChunks: InvestmentReportTableRow[][] = [];
    if (summary.rows.length === 0) {
      rowChunks.push([]);
    } else {
      for (let i = 0; i < summary.rows.length; i += rowsPerPage) {
        rowChunks.push(summary.rows.slice(i, i + rowsPerPage));
      }
    }

    const generatedAt = new Date().toISOString().slice(0, 10);
    const pageStreams: string[] = [];

    rowChunks.forEach((chunk, pageIdx) => {
      const cmds: string[] = [];

      // Top Navy Banner
      cmds.push('0.059 0.090 0.165 rg');
      cmds.push(`${marginX} ${pageH - 72} ${tableW} 46 re f`);

      // Banner Title
      cmds.push('1 1 1 rg');
      cmds.push(`BT /F2 14 Tf ${marginX + 12} ${pageH - 46} Td (${sanitizePdfAscii(summary.reportTitle)}) Tj ET`);
      cmds.push(`BT /F1 8.5 Tf ${marginX + 12} ${pageH - 61} Td (${sanitizePdfAscii(`Money-Honey Executive Wealth Vault  |  Holder: ${ownerName}  |  Generated: ${generatedAt}  |  Page ${pageIdx + 1} of ${rowChunks.length}`)}) Tj ET`);

      // KPI Summary Strip on Page 1
      let cursorY = pageH - 88;
      if (pageIdx === 0) {
        cmds.push('0.945 0.961 0.976 rg');
        cmds.push(`${marginX} ${cursorY - 26} ${tableW} 26 re f`);
        cmds.push('0.796 0.835 0.882 RG 0.7 w');
        cmds.push(`${marginX} ${cursorY - 26} ${tableW} 26 re S`);

        cmds.push('0.059 0.090 0.165 rg');
        const kpiLine = `Total Holdings: ${summary.rows.length}   |   Total Principal: Tk ${summary.totalPrincipal.toLocaleString('en-IN')}   |   Weighted Profit Rate: ${summary.weightedAvgRate.toFixed(2)}%   |   Net Monthly Profit: +Tk ${summary.totalMonthlyNetProfit.toLocaleString('en-IN')}/mo   |   Net Annual Profit: +Tk ${summary.totalAnnualNetProfit.toLocaleString('en-IN')}/yr`;
        cmds.push(`BT /F2 8.5 Tf ${marginX + 10} ${cursorY - 16} Td (${sanitizePdfAscii(kpiLine)}) Tj ET`);
        cursorY -= 36;
      }

      // Table Header Row
      const headerH = 22;
      cmds.push('0.118 0.161 0.231 rg');
      cmds.push(`${marginX} ${cursorY - headerH} ${tableW} ${headerH} re f`);

      cmds.push('1 1 1 rg');
      let colX = marginX;
      cols.forEach((c) => {
        cmds.push(`BT /F2 7.8 Tf ${colX + 4} ${cursorY - 14} Td (${sanitizePdfAscii(c.title)}) Tj ET`);
        colX += c.w;
      });
      cursorY -= headerH;

      // Table Body Rows
      const rowH = 22;
      if (chunk.length === 0) {
        cmds.push('0.98 0.98 0.99 rg');
        cmds.push(`${marginX} ${cursorY - 30} ${tableW} 30 re f`);
        cmds.push('0.3 0.35 0.42 rg');
        cmds.push(`BT /F1 9 Tf ${marginX + 14} ${cursorY - 18} Td (No records enlisted in this category yet.) Tj ET`);
        cursorY -= 30;
      } else {
        chunk.forEach((r, rIdx) => {
          if (rIdx % 2 === 1) {
            cmds.push('0.973 0.980 0.988 rg');
            cmds.push(`${marginX} ${cursorY - rowH} ${tableW} ${rowH} re f`);
          }
          // Row border
          cmds.push('0.886 0.910 0.941 RG 0.5 w');
          cmds.push(`${marginX} ${cursorY - rowH} ${tableW} ${rowH} re S`);

          const cellTexts = [
            String(r.si),
            truncateText(
              summary.filterType === 'ALL' ? `${r.assetType}: ${r.instrumentNo}` : r.instrumentNo,
              17
            ),
            truncateText(r.bank, 20),
            `Tk ${r.amount.toLocaleString('en-IN')}`,
            r.dateOfOpening,
            r.dateOfClosing,
            truncateText(r.remainingMonthsText, 14),
            truncateText(r.profitPercentText, 14),
            truncateText(r.profitDepositSchedule.replace(/৳/g, 'Tk '), 19),
            truncateText(r.remarks.replace(/৳/g, 'Tk '), 20),
          ];

          cmds.push('0.059 0.090 0.165 rg');
          let x = marginX;
          cellTexts.forEach((txt, cIdx) => {
            const font = cIdx === 1 || cIdx === 3 ? '/F2' : '/F1';
            cmds.push(`BT ${font} 7.4 Tf ${x + 4} ${cursorY - 14} Td (${sanitizePdfAscii(txt)}) Tj ET`);
            x += cols[cIdx].w;
          });

          // Vertical cell dividers
          cmds.push('0.886 0.910 0.941 RG 0.4 w');
          let vx = marginX;
          cols.forEach((c) => {
            cmds.push(`${vx} ${cursorY} m ${vx} ${cursorY - rowH} l S`);
            vx += c.w;
          });
          cmds.push(`${marginX + tableW} ${cursorY} m ${marginX + tableW} ${cursorY - rowH} l S`);

          cursorY -= rowH;
        });
      }

      // Grand Total Footer on Final Page
      if (pageIdx === rowChunks.length - 1 && summary.rows.length > 0) {
        const totalH = 24;
        cmds.push('0.941 0.992 0.957 rg');
        cmds.push(`${marginX} ${cursorY - totalH} ${tableW} ${totalH} re f`);
        cmds.push('0.086 0.639 0.290 RG 0.9 w');
        cmds.push(`${marginX} ${cursorY - totalH} ${tableW} ${totalH} re S`);

        cmds.push('0.059 0.090 0.165 rg');
        cmds.push(`BT /F2 8.2 Tf ${marginX + 6} ${cursorY - 15} Td (GRAND TOTAL (${summary.rows.length} Records)) Tj ET`);

        const amtColX = marginX + cols[0].w + cols[1].w + cols[2].w;
        cmds.push(`BT /F2 8.2 Tf ${amtColX + 4} ${cursorY - 15} Td (${sanitizePdfAscii(`Tk ${summary.totalPrincipal.toLocaleString('en-IN')}`)}) Tj ET`);

        const rateColX = amtColX + cols[3].w + cols[4].w + cols[5].w + cols[6].w;
        cmds.push(`BT /F2 8.0 Tf ${rateColX + 4} ${cursorY - 15} Td (${sanitizePdfAscii(`Avg ${summary.weightedAvgRate.toFixed(2)}%`)}) Tj ET`);

        const depColX = rateColX + cols[7].w;
        cmds.push('0.082 0.502 0.239 rg');
        cmds.push(`BT /F2 8.0 Tf ${depColX + 4} ${cursorY - 15} Td (${sanitizePdfAscii(`+Tk ${summary.totalMonthlyNetProfit.toLocaleString('en-IN')}/mo net`)}) Tj ET`);
      }

      // Bottom Audit Note
      cmds.push('0.392 0.455 0.545 rg');
      cmds.push(`BT /F1 7.5 Tf ${marginX} 18 Td (Certified Personal Financial Investment Register - Generated by Money-Honey Wealth Architecture) Tj ET`);

      pageStreams.push(cmds.join('\n'));
    });

    // Assemble valid PDF-1.4 objects
    // Obj 1: Catalog, Obj 2: Pages, Obj 3: Font Helvetica (/F1), Obj 4: Font Helvetica-Bold (/F2)
    // For each page i: Page Obj = 5 + i*2, Content Stream Obj = 6 + i*2
    const objects: string[] = [];
    const pageObjNums: number[] = [];

    objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
    objects[3] = '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n';
    objects[4] = '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n';

    pageStreams.forEach((stream, idx) => {
      const pageObjId = 5 + idx * 2;
      const contentObjId = 6 + idx * 2;
      pageObjNums.push(pageObjId);

      objects[pageObjId] = `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`;
      objects[contentObjId] = `${contentObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
    });

    objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    const maxObj = 4 + pageStreams.length * 2;
    for (let id = 1; id <= maxObj; id++) {
      offsets[id] = pdf.length;
      pdf += objects[id];
    }

    const xrefStart = pdf.length;
    pdf += `xref\n0 ${maxObj + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let id = 1; id <= maxObj; id++) {
      pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${maxObj + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

    const blob = new Blob([pdf], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const tag = summary.filterType === 'ALL' ? 'All_Investments' : summary.filterType;
    a.download = `MoneyHoney_${tag}_Report_${generatedAt}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /**
   * Opens a crisp A4 Landscape Print / Save-as-PDF preview with full Unicode (৳ & Bangla) support
   */
  public static printA4Report(summary: InvestmentReportSummary, ownerName = 'Account Holder'): void {
    if (typeof window === 'undefined') return;
    const generatedDate = new Date().toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${summary.reportTitle}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0F172A;
      background: #FFFFFF;
      padding: 20px;
      font-variant-numeric: tabular-nums;
    }
    .top-bar {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #0F172A;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .title { font-size: 20px; font-weight: 800; color: #0F172A; }
    .sub { font-size: 12px; color: #475569; margin-top: 3px; font-weight: 600; }
    .kpi-row {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpi {
      flex: 1;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 10px 12px;
    }
    .kpi-lbl { font-size: 10px; font-weight: 800; color: #475569; text-transform: uppercase; }
    .kpi-val { font-size: 17px; font-weight: 900; color: #0F172A; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th {
      background: #0F172A;
      color: #FFFFFF;
      text-align: left;
      padding: 9px 8px;
      font-weight: 800;
      border: 1px solid #0F172A;
    }
    td {
      padding: 8px;
      border: 1px solid #CBD5E1;
      vertical-align: top;
    }
    tr:nth-child(even) td { background: #F8FAFC; }
    tfoot td {
      background: #F0FDF4 !important;
      font-weight: 900;
      border-top: 2px solid #16A34A;
      color: #0F172A;
    }
    .right { text-align: right; }
    .green { color: #15803D; font-weight: 800; }
    .no-print { margin-bottom: 14px; display: flex; gap: 10px; }
    .btn {
      background: #0F172A; color: #FFF; border: none; border-radius: 6px;
      padding: 8px 16px; font-weight: 700; cursor: pointer; font-size: 13px;
    }
    @media print { .no-print { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>
  <div class="top-bar">
    <div>
      <div class="title">${summary.reportTitle}</div>
      <div class="sub">Prepared for: ${ownerName} • Money-Honey Executive Wealth Vault</div>
    </div>
    <div style="text-align:right;font-size:11.5px;color:#475569;">
      <div><strong>Generated:</strong> ${generatedDate}</div>
      <div><strong>Total Records:</strong> ${summary.rows.length}</div>
    </div>
  </div>
  <div class="kpi-row">
    <div class="kpi">
      <div class="kpi-lbl">Total Principal / Deposited</div>
      <div class="kpi-val">৳ ${summary.totalPrincipal.toLocaleString('en-IN')}</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Weighted Avg Profit %</div>
      <div class="kpi-val">${summary.weightedAvgRate.toFixed(2)}% p.a.</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Net Monthly Profit</div>
      <div class="kpi-val" style="color:#15803D;">+৳ ${summary.totalMonthlyNetProfit.toLocaleString('en-IN')}/mo</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Net Annual Profit</div>
      <div class="kpi-val" style="color:#15803D;">+৳ ${summary.totalAnnualNetProfit.toLocaleString('en-IN')}/yr</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Si</th>
        ${summary.filterType === 'ALL' ? '<th>Type</th>' : ''}
        <th>${summary.numberColumnHeader}</th>
        <th>Bank</th>
        <th class="right">Amount</th>
        <th>Date of Opening</th>
        <th>Date of Closing</th>
        <th>Remaining Months</th>
        <th>Profit %</th>
        <th>Profit Deposit</th>
        <th>Remarks</th>
      </tr>
    </thead>
    <tbody>
      ${
        summary.rows.length === 0
          ? `<tr><td colspan="${summary.filterType === 'ALL' ? 11 : 10}" style="text-align:center;padding:20px;">No records found in this category.</td></tr>`
          : summary.rows
              .map(
                (r) => `<tr>
          <td>${r.si}</td>
          ${summary.filterType === 'ALL' ? `<td><strong>${r.assetType}</strong></td>` : ''}
          <td><strong>${r.instrumentNo}</strong></td>
          <td><strong>${r.bank}</strong>${r.branch ? `<br/><span style="font-size:10px;color:#64748B;">${r.branch}</span>` : ''}</td>
          <td class="right"><strong>৳ ${r.amount.toLocaleString('en-IN')}</strong>${r.amountSubLabel ? `<br/><span style="font-size:10px;color:#64748B;">${r.amountSubLabel}</span>` : ''}</td>
          <td>${r.dateOfOpening}</td>
          <td>${r.dateOfClosing}</td>
          <td><strong>${r.remainingMonthsText}</strong></td>
          <td>${r.profitPercentText}</td>
          <td class="green">${r.profitDepositSchedule}</td>
          <td>${r.remarks}</td>
        </tr>`
              )
              .join('')
      }
    </tbody>
    ${
      summary.rows.length > 0
        ? `<tfoot>
      <tr>
        <td colspan="${summary.filterType === 'ALL' ? 4 : 3}">GRAND TOTAL (${summary.rows.length} Instruments)</td>
        <td class="right">৳ ${summary.totalPrincipal.toLocaleString('en-IN')}</td>
        <td colspan="3">Closing within 3M: ${summary.closingSoonCount} • Matured: ${summary.maturedCount}</td>
        <td>Avg ${summary.weightedAvgRate.toFixed(2)}%</td>
        <td class="green">+৳ ${summary.totalMonthlyNetProfit.toLocaleString('en-IN')}/mo net</td>
        <td>+৳ ${summary.totalAnnualNetProfit.toLocaleString('en-IN')}/yr net</td>
      </tr>
    </tfoot>`
        : ''
    }
  </table>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=1120,height=780');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 450);
    } else {
      window.print();
    }
  }

  /**
   * Downloads CSV spreadsheet compatible with Excel / Google Sheets
   */
  public static downloadCsv(summary: InvestmentReportSummary): void {
    if (typeof window === 'undefined' || !window.document) return;
    const headers = [
      'Si',
      'Type',
      summary.numberColumnHeader,
      'Bank',
      'Branch',
      'Amount (BDT)',
      'Date of Opening',
      'Date of Closing',
      'Remaining Months',
      'Profit %',
      'Profit Deposit',
      'Net Monthly Profit (BDT)',
      'Remarks',
    ];
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(esc).join(','),
      ...summary.rows.map((r) =>
        [
          r.si,
          r.assetType,
          r.instrumentNo,
          r.bank,
          r.branch,
          r.amount,
          r.dateOfOpening,
          r.dateOfClosing,
          r.remainingMonthsText,
          r.profitPercentText,
          r.profitDepositSchedule,
          r.monthlyNetEquivalent,
          r.remarks,
        ]
          .map(esc)
          .join(',')
      ),
      [
        '',
        'TOTAL',
        `${summary.rows.length} Records`,
        '',
        '',
        summary.totalPrincipal,
        '',
        '',
        '',
        `Avg ${summary.weightedAvgRate.toFixed(2)}%`,
        '',
        summary.totalMonthlyNetProfit,
        `Annual Net: BDT ${summary.totalAnnualNetProfit}`,
      ]
        .map(esc)
        .join(','),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MoneyHoney_${summary.filterType}_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
