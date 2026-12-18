import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('PharmaSys New Features Logic', () => {
  it('settles partial and full customer/supplier khata balance without negative overflow', () => {
    const settle = (currentBalance, paidAmount) =>
      Math.max(0, Number(((currentBalance || 0) - (parseFloat(paidAmount) || 0)).toFixed(2)));

    assert.equal(settle(1250.556, 250.55), 1000.01);
    assert.equal(settle(500, 500), 0);
    assert.equal(settle(500, 700), 0);
  });

  it('calculates customer return credit note using discountPercent', () => {
    const items = [
      { id: '1', name: 'Dolo 650', price: 100, quantity: 4, discountPercent: 10, returnQty: 2 },
      { id: '2', name: 'Crocin', price: 50, quantity: 2, discount: 20, returnQty: 1 },
    ];
    const refundTotal = items.reduce((sum, it) => {
      const disc = it.discountPercent ?? it.discount ?? 0;
      const unitPrice = (it.price || 0) * (1 - disc / 100);
      return sum + unitPrice * it.returnQty;
    }, 0);

    // Dolo: 2 * (100 * 0.9) = 180; Crocin: 1 * (50 * 0.8) = 40 -> Total = 220
    assert.equal(refundTotal, 220);
  });

  it('computes purchase bill total and unpaid supplier ledger addition', () => {
    const items = [
      { name: 'Pan 40', qty: 10, buyPrice: 45.5 },
      { name: 'Azee 500', qty: 5, buyPrice: 80 },
    ];
    const billTotal = items.reduce((s, it) => s + (parseInt(it.qty, 10) || 0) * (parseFloat(it.buyPrice) || 0), 0);
    const paid = 500;
    const unpaid = Math.max(0, Number((billTotal - paid).toFixed(2)));

    assert.equal(billTotal, 855);
    assert.equal(unpaid, 355);
  });

  it('detects expired vs near-expiry (within 30 days) medicines', () => {
    const today = new Date('2026-12-17T00:00:00');
    const thirtyDays = new Date(today);
    thirtyDays.setDate(today.getDate() + 30);

    const checkExpiry = (dateStr) => {
      const exp = new Date(dateStr);
      if (exp < today) return 'expired';
      if (exp <= thirtyDays) return 'near';
      return 'ok';
    };

    assert.equal(checkExpiry('2026-12-01'), 'expired');
    assert.equal(checkExpiry('2027-01-05'), 'near');
    assert.equal(checkExpiry('2027-06-01'), 'ok');
  });
});
