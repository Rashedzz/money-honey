import { TransactionManager, CASH_IN_HAND_ID } from './transactionManager';
import {
  getAiAssistantConfig,
  parseBangladeshSmsOrStatement,
} from './aiAssistantService';
import { predictSmartCategory } from '../finance/monetaryIntelligenceEngine';

export interface ScannedConfirmationDraft {
  id: string;
  selected: boolean;
  kind: 'expense' | 'income';
  title: string;
  amount: number;
  category: string;
  accountId: string;
  accountLabel: string;
  date: string;
  notes: string;
  receiptImageUri?: string;
  rawExtractedText?: string;
  sourceLabel: string;
}

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function normalizeDigits(str: string): string {
  return (str || '').replace(/[০-৯]/g, (d) => BENGALI_DIGITS[d] || d);
}

function matchBestAccount(hintText: string): { id: string; label: string } {
  const accounts = TransactionManager.getAccountsWithCash();
  const q = (hintText || '').toLowerCase();

  for (const acc of accounts) {
    const bName = (acc.bankName || '').toLowerCase();
    const firstWord = bName.split(/[\s-]+/)[0];
    if (firstWord && firstWord.length >= 3 && q.includes(firstWord)) {
      return { id: acc.id, label: acc.bankName };
    }
  }

  if (/\b(bkash|বিকাশ)\b/i.test(q)) {
    const m = accounts.find((a) => a.bankName.toLowerCase().includes('bkash'));
    if (m) return { id: m.id, label: m.bankName };
  }
  if (/\b(nagad|নগদ)\b/i.test(q)) {
    const m = accounts.find((a) => a.bankName.toLowerCase().includes('nagad'));
    if (m) return { id: m.id, label: m.bankName };
  }
  if (/\b(bank|a\/c|account|card|visa|mastercard|citytouch|astha|skybanking|nexus|sonali|brac|city|ebl|dbbl|islami)\b/i.test(q)) {
    const bank = accounts.find(
      (a) => a.id !== CASH_IN_HAND_ID && a.accountType !== 'Physical Cash'
    );
    if (bank) return { id: bank.id, label: bank.bankName };
  }

  const cash = TransactionManager.getCashInHandAccount();
  return { id: cash.id, label: cash.bankName };
}

function extractIsoDate(text: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const norm = normalizeDigits(text);

  const iso = norm.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  const dmy = norm.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
  if (dmy) {
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    const m = parseInt(dmy[2], 10);
    const d = parseInt(dmy[1], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${yr}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Match "23 Dec 2026" or "Dec 23, 2026"
  const months: Record<string, string> = {
    jan: '01',
    feb: '02',
    mar: '03',
    apr: '04',
    may: '05',
    jun: '06',
    jul: '07',
    aug: '08',
    sep: '09',
    oct: '10',
    nov: '11',
    dec: '12',
  };
  const named = norm.match(
    /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[,.\s]+(20\d{2})\b/i
  );
  if (named) {
    const mm = months[named[2].slice(0, 3).toLowerCase()];
    if (mm) return `${named[3]}-${mm}-${named[1].padStart(2, '0')}`;
  }

  return today;
}

/**
 * Compresses an uploaded image on Web Canvas for fast OCR & compact thumbnail attachment (~50KB).
 */
export async function prepareImageForOcrAndStorage(
  rawDataUrl: string
): Promise<{ ocrDataUrl: string; storageThumbUrl: string }> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ocrDataUrl: rawDataUrl, storageThumbUrl: rawDataUrl };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        // 1. High-clarity 1400px canvas for OCR accuracy
        const maxOcr = 1400;
        const scaleOcr = Math.min(1, maxOcr / Math.max(img.width || 1, img.height || 1));
        const c1 = document.createElement('canvas');
        c1.width = Math.max(1, Math.round(img.width * scaleOcr));
        c1.height = Math.max(1, Math.round(img.height * scaleOcr));
        const ctx1 = c1.getContext('2d');
        if (ctx1) {
          ctx1.fillStyle = '#FFFFFF';
          ctx1.fillRect(0, 0, c1.width, c1.height);
          ctx1.filter = 'contrast(1.18)';
          ctx1.drawImage(img, 0, 0, c1.width, c1.height);
        }
        const ocrDataUrl = c1.toDataURL('image/jpeg', 0.88);

        // 2. Compact 640px thumbnail for localStorage receipt attachment
        const maxThumb = 640;
        const scaleThumb = Math.min(1, maxThumb / Math.max(img.width || 1, img.height || 1));
        const c2 = document.createElement('canvas');
        c2.width = Math.max(1, Math.round(img.width * scaleThumb));
        c2.height = Math.max(1, Math.round(img.height * scaleThumb));
        const ctx2 = c2.getContext('2d');
        if (ctx2) {
          ctx2.fillStyle = '#FFFFFF';
          ctx2.fillRect(0, 0, c2.width, c2.height);
          ctx2.drawImage(img, 0, 0, c2.width, c2.height);
        }
        const storageThumbUrl = c2.toDataURL('image/jpeg', 0.68);

        resolve({ ocrDataUrl, storageThumbUrl });
      } catch (e) {
        resolve({ ocrDataUrl: rawDataUrl, storageThumbUrl: rawDataUrl });
      }
    };
    img.onerror = () => resolve({ ocrDataUrl: rawDataUrl, storageThumbUrl: rawDataUrl });
    img.src = rawDataUrl;
  });
}

/**
 * Dynamically loads Tesseract.js v5 in browser if not already loaded.
 */
async function loadBrowserTesseract(): Promise<any | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const w = window as any;
  if (w.Tesseract) return w.Tesseract;

  return new Promise((resolve) => {
    const existing = document.getElementById('mh-tesseract-ocr-script');
    if (existing) {
      setTimeout(() => resolve(w.Tesseract || null), 1200);
      return;
    }
    const script = document.createElement('script');
    script.id = 'mh-tesseract-ocr-script';
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.onload = () => resolve(w.Tesseract || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

/**
 * Parses raw OCR text from a Receipt, POS Slip, bKash/Nagad Screenshot, or Bank Slip
 * into one or more ScannedConfirmationDraft items.
 */
export function parseOcrTextIntoDrafts(
  rawOcrText: string,
  receiptThumbUri?: string,
  sourceLabel = 'Scanned Snapshot / Receipt'
): ScannedConfirmationDraft[] {
  const norm = normalizeDigits(rawOcrText || '').trim();
  if (!norm) return [];

  // First check if the OCR text contains standard SMS / CSV lines
  const smsMatches = parseBangladeshSmsOrStatement(norm);
  if (smsMatches.length > 0) {
    return smsMatches.map((d, i) => ({
      id: `SCAN-SMS-${Date.now()}-${i}`,
      selected: true,
      kind: d.kind,
      title: d.title,
      amount: d.amount,
      category: d.category,
      accountId: d.accountId,
      accountLabel: d.accountLabel,
      date: d.date,
      notes: `${sourceLabel}${d.sourceLine ? ` • ${d.sourceLine.slice(0, 60)}` : ''}`,
      receiptImageUri: receiptThumbUri,
      rawExtractedText: norm.slice(0, 400),
      sourceLabel,
    }));
  }

  // Otherwise parse as a POS Receipt / App Payment Screenshot / Bank Slip
  const lines = norm
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 2);

  const fullLower = norm.toLowerCase();
  const isIncome =
    /\b(received\s*money|cash\s*in|credited|deposit\s*slip|salary\s*slip|payment\s*received|profit\s*credited)\b|পেয়েছেন|জমা/.test(
      fullLower
    ) &&
    !/\b(make\s*payment|send\s*money|cash\s*out|paid|total\s*payable|bill|invoice|debited)\b/.test(
      fullLower
    );
  const kind: 'expense' | 'income' = isIncome ? 'income' : 'expense';

  // Find Amount: prioritize lines mentioning Total / Net Payable / Amount / Paid / Tk / BDT / ৳
  let bestAmount = 0;
  let bestScore = -1;

  for (const line of lines) {
    // Ignore lines that are pure phone numbers (013..019 + 8 digits), dates, or TrxID/Account numbers
    const cleanedLine = line
      .replace(/\b01[3-9]\d{8}\b/g, ' ')
      .replace(/\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}\b/g, ' ');

    const isPriorityTotal = /\b(grand\s*total|net\s*total|net\s*payable|total\s*payable|total\s*amount|amount\s*paid|paid\s*amount|total|amount|payable)\b/i.test(
      cleanedLine
    );
    const hasCurrency = /(?:৳|bdt|tk\.?|taka|টাকা)/i.test(cleanedLine);
    const isSubOrChange = /\b(change|vat|tax|discount|fee|charge|balance|available)\b/i.test(
      cleanedLine
    );

    const numMatches = cleanedLine.match(/\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?/g);
    if (!numMatches) continue;

    for (const rawNum of numMatches) {
      const val = parseFloat(rawNum.replace(/,/g, ''));
      if (!isFinite(val) || val < 5 || val > 50000000) continue;
      // Skip bare 4-digit year numbers like 2025/2026 unless currency or total keyword is on the line
      if ((val === 2024 || val === 2025 || val === 2026 || val === 2027) && !hasCurrency && !isPriorityTotal) {
        continue;
      }
      // Skip long 9+ digit integers without commas/decimals (likely reference/account IDs)
      if (!rawNum.includes(',') && !rawNum.includes('.') && rawNum.length >= 8) continue;

      let score = 1;
      if (isPriorityTotal) score += 10;
      if (hasCurrency) score += 7;
      if (rawNum.includes('.') || rawNum.includes(',')) score += 3;
      if (isSubOrChange && !isPriorityTotal) score -= 5;

      if (score > bestScore || (score === bestScore && val > bestAmount && isPriorityTotal)) {
        bestScore = score;
        bestAmount = Math.round(val);
      }
    }
  }

  // Extract Merchant / Title
  let merchantTitle = '';
  const knownBrands = [
    'Shwapno',
    'Meena Bazar',
    'Agora',
    'Unimart',
    'Chaldal',
    'Aarong',
    'DESCO',
    'DPDC',
    'NESCO',
    'Titas Gas',
    'Dhaka WASA',
    'bKash Payment',
    'Nagad Payment',
    'Rocket Payment',
    'Lazz Pharma',
    'Tamanna Pharmacy',
    'Arogga',
    'Square Hospital',
    'Evercare Hospital',
    'Ibn Sina',
    'Popular Diagnostic',
    'Foodpanda',
    'Pathao',
    'Uber',
    'Grameenphone',
    'Robi',
    'Banglalink',
    'Bata',
    'Apex',
    'Sultan\'s Dine',
    'Kacchi Bhai',
  ];
  for (const brand of knownBrands) {
    if (fullLower.includes(brand.toLowerCase())) {
      merchantTitle = brand;
      break;
    }
  }

  if (!merchantTitle) {
    // Look for "Merchant:", "To:", "Receiver:", or first meaningful alphabetic header line
    const toMatch = norm.match(/(?:merchant|receiver|paid\s*to|recipient|store|shop)\s*[:\-]\s*([A-Za-z0-9 &.,'-]{3,40})/i);
    if (toMatch) {
      merchantTitle = toMatch[1].trim();
    } else {
      const candidateLine = lines.find(
        (l) =>
          /[A-Za-z]{3,}/.test(l) &&
          l.length >= 4 &&
          l.length <= 44 &&
          !/\b(receipt|invoice|welcome|thank|date|time|trxid|transaction|successful|screenshot|balance)\b/i.test(
            l
          )
      );
      merchantTitle = candidateLine || (kind === 'income' ? 'Scanned Income Slip' : 'Scanned Receipt Expense');
    }
  }

  const date = extractIsoDate(norm);
  const acc = matchBestAccount(norm);
  const catPred = predictSmartCategory(`${merchantTitle} ${norm.slice(0, 120)}`, kind);

  return [
    {
      id: `SCAN-IMG-${Date.now()}`,
      selected: true,
      kind,
      title: merchantTitle.slice(0, 56),
      amount: bestAmount,
      category: catPred.categoryName,
      accountId: acc.id,
      accountLabel: acc.label,
      date,
      notes: `${sourceLabel} (OCR Auto-Read)`,
      receiptImageUri: receiptThumbUri,
      rawExtractedText: norm.slice(0, 500),
      sourceLabel,
    },
  ];
}

/**
 * Full Multimodal Vision + Browser Tesseract OCR Pipeline.
 * Reads text & numbers from uploaded pictures, screenshots, or camera scans!
 */
export async function scanImageSnapshotToDrafts(
  rawImageDataUrl: string,
  onProgress?: (statusText: string) => void
): Promise<{
  drafts: ScannedConfirmationDraft[];
  extractedText: string;
  storageThumbUrl: string;
  engineUsed: string;
}> {
  onProgress?.('Optimizing snapshot clarity...');
  const { ocrDataUrl, storageThumbUrl } = await prepareImageForOcrAndStorage(rawImageDataUrl);

  const cfg = getAiAssistantConfig();
  const base64Body = ocrDataUrl.includes(',') ? ocrDataUrl.split(',')[1] : ocrDataUrl;

  // 1. Try Gemini Multimodal Vision if user configured Gemini Direct Key
  if (cfg.enabledCloudAi && cfg.provider === 'gemini_direct' && cfg.apiKey.trim()) {
    try {
      onProgress?.('Reading snapshot with Gemini Vision AI...');
      const model = cfg.modelName || 'gemini-2.5-flash';
      const prompt =
        'Extract all financial transactions from this receipt, bill, or mobile banking screenshot. ' +
        'Return ONLY valid JSON array: [{"kind":"expense"|"income","title":"Merchant or Source","amount":1234,"date":"YYYY-MM-DD","accountHint":"bKash/Bank/Cash"}].';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          cfg.apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType: 'image/jpeg', data: base64Body } },
                ],
              },
            ],
            generationConfig: { temperature: 0.1 },
          }),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const rawReply: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const jsonMatch = rawReply.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const arr = JSON.parse(jsonMatch[0]);
          if (Array.isArray(arr) && arr.length > 0) {
            const drafts: ScannedConfirmationDraft[] = arr.map((item: any, idx: number) => {
              const k: 'expense' | 'income' = item.kind === 'income' ? 'income' : 'expense';
              const acc = matchBestAccount(item.accountHint || item.title || '');
              const pred = predictSmartCategory(item.title || '', k);
              return {
                id: `VISION-${Date.now()}-${idx}`,
                selected: true,
                kind: k,
                title: String(item.title || 'Scanned Entry').slice(0, 56),
                amount: Math.max(0, Math.round(Number(item.amount) || 0)),
                category: pred.categoryName,
                accountId: acc.id,
                accountLabel: acc.label,
                date:
                  typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
                    ? item.date
                    : new Date().toISOString().slice(0, 10),
                notes: 'Extracted via Gemini Vision OCR',
                receiptImageUri: storageThumbUrl,
                rawExtractedText: rawReply.slice(0, 400),
                sourceLabel: 'Gemini Vision Scan',
              };
            });
            return {
              drafts,
              extractedText: rawReply,
              storageThumbUrl,
              engineUsed: `Gemini Vision (${model})`,
            };
          }
        }
      }
    } catch (e) {}
  }

  // 2. Built-in Zero-Config Browser OCR (Tesseract.js)
  onProgress?.('Loading Smart OCR Reader...');
  const Tesseract = await loadBrowserTesseract();
  if (Tesseract && typeof Tesseract.recognize === 'function') {
    try {
      const result = await Tesseract.recognize(ocrDataUrl, 'eng', {
        logger: (m: any) => {
          if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
            onProgress?.(`Reading snapshot text... ${Math.round(m.progress * 100)}%`);
          }
        },
      });
      const text: string = result?.data?.text || '';
      const drafts = parseOcrTextIntoDrafts(text, storageThumbUrl, 'Snapshot OCR Scan');
      if (drafts.length > 0) {
        return {
          drafts,
          extractedText: text.trim(),
          storageThumbUrl,
          engineUsed: 'Built-in Snapshot OCR Engine',
        };
      }
    } catch (e) {}
  }

  // 3. Offline / Unreadable Fallback: Still create an editable confirmation card with attached snapshot!
  const cash = TransactionManager.getCashInHandAccount();
  const fallbackPred = predictSmartCategory('', 'expense');
  return {
    drafts: [
      {
        id: `SCAN-MANUAL-${Date.now()}`,
        selected: true,
        kind: 'expense',
        title: 'Scanned Receipt / Slip',
        amount: 0,
        category: fallbackPred.categoryName,
        accountId: cash.id,
        accountLabel: cash.bankName,
        date: new Date().toISOString().slice(0, 10),
        notes: 'Snapshot attached — verify amount & confirm',
        receiptImageUri: storageThumbUrl,
        sourceLabel: 'Snapshot Attached',
      },
    ],
    extractedText: '',
    storageThumbUrl,
    engineUsed: 'Snapshot Confirmation Mode',
  };
}

/**
 * Parses 1 or many pasted SMS messages / Bank Alert notifications / CSV lines
 * into Editable ScannedConfirmationDraft items for user confirmation.
 */
export function parseSmsTextToConfirmationDrafts(
  rawSmsText: string
): ScannedConfirmationDraft[] {
  const actions = parseBangladeshSmsOrStatement(rawSmsText);
  if (actions.length > 0) {
    return actions.map((d, idx) => ({
      id: `SMS-${Date.now()}-${idx}`,
      selected: true,
      kind: d.kind,
      title: d.title,
      amount: d.amount,
      category: d.category,
      accountId: d.accountId,
      accountLabel: d.accountLabel,
      date: d.date,
      notes: d.sourceLine ? `SMS: ${d.sourceLine.slice(0, 75)}` : d.notes || 'SMS / Bank Alert',
      rawExtractedText: d.sourceLine,
      sourceLabel: 'SMS / Bank Alert',
    }));
  }

  // Fallback general OCR/freeform parser if user pasted non-standard SMS or WhatsApp bill text
  return parseOcrTextIntoDrafts(rawSmsText, undefined, 'Pasted Message');
}
