import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractLinesFromPdfItems, parseMedicinesFromLines } from '../lib/pdfParser.js';

describe('PDF Medicine Import Parser', () => {
  it('groups positioned PDF items into tab-delimited table rows', () => {
    const items = [
      { str: 'Medicine Name', transform: [1, 0, 0, 1, 20, 700] },
      { str: 'Qty', transform: [1, 0, 0, 1, 220, 700] },
      { str: 'MRP', transform: [1, 0, 0, 1, 300, 700] },
      { str: 'Dolo 650mg', transform: [1, 0, 0, 1, 20, 680] },
      { str: '50', transform: [1, 0, 0, 1, 220, 680] },
      { str: '32.50', transform: [1, 0, 0, 1, 300, 680] },
    ];
    const lines = extractLinesFromPdfItems(items);
    assert.equal(lines.length, 2);
    assert.equal(lines[0], 'Medicine Name\tQty\tMRP');
    assert.equal(lines[1], 'Dolo 650mg\t50\t32.50');
  });

  it('parses medicines from header-mapped PDF lines', () => {
    const lines = [
      'Medicine Name\tCompany\tQty\tMRP\tBuy Price\tExp\tBatch',
      'Paracetamol 500mg\tCipla\t100\t25.00\t18.50\t08/2027\tBT102',
      'Grand Total\t\t100\t2500.00',
    ];
    const meds = parseMedicinesFromLines(lines);
    assert.equal(meds.length, 1);
    assert.deepEqual(meds[0], {
      name: 'Paracetamol 500mg',
      company: 'Cipla',
      category: 'All Drugs',
      stock: 100,
      mrp: 25,
      price: 25,
      buyPrice: 18.5,
      expiryDate: '08/2027',
      batchNo: 'BT102',
    });
  });

  it('parses medicines from headerless supplier bill lines', () => {
    const lines = [
      '1\tAzithromycin 500mg\tSun Pharma\t30\t110.00\t85.00\t12/2026\tAZ99',
    ];
    const meds = parseMedicinesFromLines(lines);
    assert.equal(meds.length, 1);
    assert.equal(meds[0].name, 'Azithromycin 500mg');
    assert.equal(meds[0].company, 'Sun Pharma');
    assert.equal(meds[0].stock, 30);
    assert.equal(meds[0].mrp, 110);
    assert.equal(meds[0].buyPrice, 85);
    assert.equal(meds[0].expiryDate, '12/2026');
    assert.equal(meds[0].batchNo, 'AZ99');
  });

  it('parses medicines from single-spaced OCR bill photo lines', () => {
    const lines = [
      '1 Dolo 650mg 20 32.50 08/2027 BT88',
      'Crocin Advance 50 25.00 12/2026',
    ];
    const meds = parseMedicinesFromLines(lines);
    assert.equal(meds.length, 2);
    assert.equal(meds[0].name, 'Dolo 650mg');
    assert.equal(meds[0].stock, 20);
    assert.equal(meds[0].mrp, 32.5);
    assert.equal(meds[0].expiryDate, '08/2027');
    assert.equal(meds[0].batchNo, 'BT88');
    assert.equal(meds[1].name, 'Crocin Advance');
    assert.equal(meds[1].stock, 50);
    assert.equal(meds[1].mrp, 25);
  });
});
