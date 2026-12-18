const HEADER_KEYWORDS = /^(s\.?\s*no|sr\.?\s*no|sl\.?\s*no|name|medicine|item|product|particulars|description|company|mfg|manufacturer|category|qty|quantity|stock|mrp|price|rate|buy|cost|exp|expiry|batch)/i;
const SKIP_LINE_REGEX = /^(total|grand\s*total|sub\s*total|net\s*amount|gst|cgst|sgst|igst|tax|discount|invoice|bill\s*no|date\s*:|page\s*\d+|thank\s*you|terms|signature|authorized)/i;
const EXPIRY_REGEX = /\b(\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}(?:[/-]\d{1,2})?|[A-Za-z]{3}[/-]\d{2,4})\b/;

/**
 * Group PDF text items into visual lines, using tabs when horizontal gap is wide.
 */
export function extractLinesFromPdfItems(items) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const positioned = items
    .filter(item => item.str && item.str.trim() !== '')
    .map(item => ({
      str: item.str.trim(),
      x: item.transform ? item.transform[4] : (item.x || 0),
      y: item.transform ? item.transform[5] : (item.y || 0),
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const rows = [];
  for (const item of positioned) {
    const existingRow = rows.find(r => Math.abs(r.y - item.y) <= 4);
    if (existingRow) {
      existingRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows.map(row => {
    row.items.sort((a, b) => a.x - b.x);
    let line = '';
    for (let i = 0; i < row.items.length; i++) {
      const curr = row.items[i];
      if (i > 0) {
        const prev = row.items[i - 1];
        const gap = curr.x - prev.x;
        const approxEnd = prev.x + prev.str.length * 4.5;
        line += (curr.x - approxEnd > 10 || gap > 45) ? '\t' : ' ';
      }
      line += curr.str;
    }
    return line.trim();
  }).filter(Boolean);
}

function detectHeaderColumns(cols) {
  const lower = cols.map(c => c.toLowerCase());
  const findIdx = (patterns) => lower.findIndex(c => patterns.some(p => c.includes(p)));

  const nameIdx = findIdx(['medicine', 'item', 'product', 'particular', 'description', 'name']);
  const qtyIdx = findIdx(['qty', 'quantity', 'stock', 'units']);
  const mrpIdx = findIdx(['mrp', 'sell', 'price']);
  const buyIdx = findIdx(['buy', 'purchase', 'cost', 'ptr', 'rate']);

  if (nameIdx === -1 || (qtyIdx === -1 && mrpIdx === -1 && buyIdx === -1)) {
    return null;
  }

  return {
    nameIdx,
    companyIdx: findIdx(['company', 'mfg', 'manufacturer', 'brand']),
    catIdx: findIdx(['category', 'type', 'group']),
    qtyIdx,
    mrpIdx: mrpIdx !== -1 ? mrpIdx : buyIdx,
    buyIdx: buyIdx !== -1 && buyIdx !== mrpIdx ? buyIdx : -1,
    expIdx: findIdx(['exp', 'expiry']),
    batchIdx: findIdx(['batch', 'lot']),
  };
}

function splitRowColumns(line) {
  if (line.includes('\t')) return line.split(/\t+/).map(s => s.trim()).filter(Boolean);
  if (line.includes('|')) return line.split(/\|+/).map(s => s.trim()).filter(Boolean);
  if (/\s{2,}/.test(line)) return line.split(/\s{2,}/).map(s => s.trim()).filter(Boolean);
  if (line.includes(',')) return line.split(',').map(s => s.trim()).filter(Boolean);

  // Fallback for OCR single-spaced lines: group leading medicine words, then split trailing tokens
  const tokens = line.split(/\s+/).filter(Boolean);
  if (tokens.length < 3) return tokens;

  let start = 0;
  if (/^\d+[.)]?$/.test(tokens[0])) start = 1;

  const nameTokens = [];
  const restTokens = [];
  let inTrailing = false;
  for (let i = start; i < tokens.length; i++) {
    const t = tokens[i];
    const isNumericOrDate = /^(?:₹|rs\.?)?\d+(?:\.\d{1,2})?$/i.test(t) || EXPIRY_REGEX.test(t);
    if (!inTrailing && isNumericOrDate && nameTokens.length >= 1 && !/^(mg|ml|gm|mcg|iu)$/i.test(tokens[i + 1] || '')) {
      inTrailing = true;
    }
    if (inTrailing) restTokens.push(t);
    else nameTokens.push(t);
  }

  if (nameTokens.length > 0 && restTokens.length > 0) {
    return [nameTokens.join(' '), ...restTokens];
  }
  return tokens;
}

/**
 * Parse medicine records from extracted PDF text lines.
 */
export function parseMedicinesFromLines(lines) {
  const results = [];
  let headerMap = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.length < 3) continue;

    const cols = splitRowColumns(line);
    if (cols.length < 2) continue;

    if (!headerMap) {
      const detected = detectHeaderColumns(cols);
      if (detected) {
        headerMap = detected;
        continue;
      }
    }

    if (SKIP_LINE_REGEX.test(cols[0]) || HEADER_KEYWORDS.test(cols[0])) {
      if (cols[0].toLowerCase().includes('name') || cols[0].toLowerCase().includes('s.no') || SKIP_LINE_REGEX.test(cols[0])) {
        continue;
      }
    }

    if (headerMap) {
      const name = (cols[headerMap.nameIdx] || '').trim();
      if (!name || /^\d+$/.test(name) || SKIP_LINE_REGEX.test(name)) continue;

      const mrpVal = headerMap.mrpIdx >= 0 ? parseFloat((cols[headerMap.mrpIdx] || '').replace(/[^0-9.]/g, '')) || 0 : 0;
      const buyVal = headerMap.buyIdx >= 0 ? parseFloat((cols[headerMap.buyIdx] || '').replace(/[^0-9.]/g, '')) || 0 : 0;
      const stockVal = headerMap.qtyIdx >= 0 ? parseInt((cols[headerMap.qtyIdx] || '').replace(/[^0-9]/g, ''), 10) || 0 : 0;

      results.push({
        name,
        company: headerMap.companyIdx >= 0 ? (cols[headerMap.companyIdx] || '').trim() : '',
        category: headerMap.catIdx >= 0 ? (cols[headerMap.catIdx] || 'All Drugs').trim() : 'All Drugs',
        stock: stockVal,
        mrp: mrpVal,
        price: mrpVal || buyVal,
        buyPrice: buyVal,
        expiryDate: headerMap.expIdx >= 0 ? (cols[headerMap.expIdx] || '').trim() : '',
        batchNo: headerMap.batchIdx >= 0 ? (cols[headerMap.batchIdx] || '').trim() : '',
      });
      continue;
    }

    let startIdx = 0;
    if (/^\d+[.)]?$/.test(cols[0]) && cols.length >= 3) {
      startIdx = 1;
    }

    const name = cols[startIdx];
    if (!name || /^\d+(\.\d+)?$/.test(name) || SKIP_LINE_REGEX.test(name)) continue;

    let company = '';
    let stock = 0;
    const prices = [];
    let expiryDate = '';
    let batchNo = '';

    for (let i = startIdx + 1; i < cols.length; i++) {
      const val = cols[i];
      if (!expiryDate && EXPIRY_REGEX.test(val) && val.length <= 12) {
        expiryDate = val;
      } else if (/^\d+$/.test(val) && stock === 0) {
        stock = parseInt(val, 10);
      } else if (/^(?:₹|rs\.?\s*)?\d+(?:\.\d{1,2})?$/i.test(val)) {
        const num = parseFloat(val.replace(/[^0-9.]/g, ''));
        if (!isNaN(num)) prices.push(num);
      } else if (!batchNo && /^[A-Za-z0-9-]{3,14}$/.test(val) && /\d/.test(val) && /[A-Za-z]/.test(val)) {
        batchNo = val;
      } else if (!company && /[A-Za-z]{2,}/.test(val)) {
        company = val;
      }
    }

    if (prices.length === 0 && stock === 0 && !expiryDate) continue;

    const mrp = prices.length >= 2 ? Math.max(prices[0], prices[1]) : (prices[0] || 0);
    const buyPrice = prices.length >= 2 ? Math.min(prices[0], prices[1]) : 0;

    results.push({
      name,
      company,
      category: 'All Drugs',
      stock,
      mrp,
      price: mrp,
      buyPrice,
      expiryDate,
      batchNo,
    });
  }

  return results;
}
