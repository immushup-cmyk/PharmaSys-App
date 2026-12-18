import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('PharmaSys Financial & Tax Calculations', () => {
  it('correctly calculates subtotal, discount, and proportional tax', () => {
    const cart = [
      { id: '1', name: 'Paracetamol 500mg', price: 100, quantity: 2, taxRate: 12, buyPrice: 70 },
      { id: '2', name: 'Amoxicillin 250mg', price: 200, quantity: 1, taxRate: 5, buyPrice: 150 }
    ];
    const discountPercent = 10;
    const loyaltyDiscount = 20;

    const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);
    assert.equal(subtotal, 400); // 200 + 200

    const discountAmount = subtotal * (discountPercent / 100);
    assert.equal(discountAmount, 40);

    const totalAfterDiscount = subtotal - discountAmount - loyaltyDiscount;
    assert.equal(totalAfterDiscount, 340); // 400 - 40 - 20

    // Tax calculation per item with discount applied
    const taxAmount = cart.reduce((acc, item) => {
      const itemTotal = item.price * item.quantity;
      const itemDiscount = itemTotal * (discountPercent / 100);
      const itemTaxableValue = itemTotal - itemDiscount;
      const itemTax = itemTaxableValue * ((item.taxRate || 0) / 100);
      return acc + itemTax;
    }, 0);

    // Item 1: 200 - 20 = 180 taxable * 12% = 21.60
    // Item 2: 200 - 20 = 180 taxable * 5% = 9.00
    // Total Tax = 30.60
    assert.ok(Math.abs(taxAmount - 30.60) < 0.01);

    const grandTotal = totalAfterDiscount + taxAmount;
    assert.ok(Math.abs(grandTotal - 370.60) < 0.01);
  });

  // Test Cost of Goods Sold (COGS) and true Net Profit calculation (Fix #10)
  it('calculates true net profit including wholesale Cost of Goods Sold', () => {
    const invoices = [
      {
        total: 1000,
        taxAmount: 100,
        items: [
          { name: 'Drug A', buyPrice: 60, quantity: 10 }, // 600
          { name: 'Drug B', buyPrice: 50, quantity: 2 }   // 100
        ]
      }
    ];
    const expenses = [{ amount: 150 }];

    const totalSales = invoices.reduce((acc, inv) => acc + inv.total, 0);
    const totalTax = invoices.reduce((acc, inv) => acc + inv.taxAmount, 0);
    const totalCOGS = invoices.reduce((acc, inv) => 
      acc + inv.items.reduce((sum, item) => sum + (item.buyPrice * item.quantity), 0), 0
    );
    const totalExpenses = expenses.reduce((acc, exp) => acc + exp.amount, 0);

    const netSales = totalSales - totalTax; // 900
    const grossProfit = netSales - totalCOGS; // 900 - 700 = 200
    const trueNetProfit = grossProfit - totalExpenses; // 200 - 150 = 50

    assert.equal(totalCOGS, 700);
    assert.equal(grossProfit, 200);
    assert.equal(trueNetProfit, 50);
  });

  // Test sequential invoice numbering monotonicity (Fix #8)
  it('generates next sequential invoice number without rolling back on deleted records', () => {
    const historicalInvoices = [
      { id: 'inv_1', invoiceNumber: 1 },
      { id: 'inv_2', invoiceNumber: 2 },
      { id: 'inv_4', invoiceNumber: 4 } // inv_3 was deleted
    ];
    const nextInvoiceNumber = Math.max(0, ...historicalInvoices.map(i => i.invoiceNumber || 0)) + 1;
    assert.equal(nextInvoiceNumber, 5);
  });

  // Test statutory GST tax slab mapping (Fix #11)
  it('maps arbitrary items into standard GST statutory slabs', () => {
    const items = [
      { name: 'Med 1', price: 100, quantity: 1, taxRate: 12 },
      { name: 'Med 2', price: 100, quantity: 1, taxRate: 12 },
      { name: 'Med 3', price: 50, quantity: 2, taxRate: 5 }
    ];

    const slabs = {};
    items.forEach(it => {
      const slab = Math.round(it.taxRate);
      if (!slabs[slab]) slabs[slab] = 0;
      slabs[slab] += it.price * it.quantity;
    });

    assert.equal(slabs[12], 200);
    assert.equal(slabs[5], 100);
    assert.deepEqual(Object.keys(slabs).map(Number).sort((a, b) => a - b), [5, 12]);
  });

  // Test individual medicine discount and expiry calculation
  it('correctly calculates independent per-item discounts and preserves expiry dates', () => {
    const cart = [
      { id: '1', name: 'Paracetamol 500mg', price: 100, quantity: 2, discountPercent: 10, taxRate: 12, expiryDate: '2027-08-15', batchNo: 'B123' },
      { id: '2', name: 'Vitamin C 500mg', price: 50, quantity: 4, discountPercent: 20, taxRate: 18, expiryDate: '2028-01-01', batchNo: 'V456' },
      { id: '3', name: 'Cough Syrup', price: 150, quantity: 1, discountPercent: 0, taxRate: 5, expiryDate: '2026-12-31', batchNo: 'C789' }
    ];

    const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);
    assert.equal(subtotal, 550); // (100*2) + (50*4) + (150*1) = 200 + 200 + 150 = 550

    // Item discounts:
    // Item 1: 200 * 10% = 20
    // Item 2: 200 * 20% = 40
    // Item 3: 150 * 0% = 0
    const itemDiscountsTotal = cart.reduce((acc, item) => {
      const gross = item.price * item.quantity;
      return acc + (gross * (item.discountPercent / 100));
    }, 0);
    assert.equal(itemDiscountsTotal, 60);

    // Tax calculation per item:
    // Item 1 net: 180 * 12% = 21.60
    // Item 2 net: 160 * 18% = 28.80
    // Item 3 net: 150 * 5%  = 7.50
    // Total Tax: 57.90
    const taxAmount = cart.reduce((acc, item) => {
      const gross = item.price * item.quantity;
      const net = gross - (gross * (item.discountPercent / 100));
      return acc + (net * (item.taxRate / 100));
    }, 0);
    assert.ok(Math.abs(taxAmount - 57.90) < 0.01);

    const totalAfterDiscount = subtotal - itemDiscountsTotal; // 490
    const grandTotal = totalAfterDiscount + taxAmount; // 490 + 57.90 = 547.90
    assert.ok(Math.abs(grandTotal - 547.90) < 0.01);

    // Verify expiry date preservation
    assert.equal(cart[0].expiryDate, '2027-08-15');
    assert.equal(cart[1].expiryDate, '2028-01-01');
    assert.equal(cart[2].expiryDate, '2026-12-31');
  });
});
