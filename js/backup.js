/**
 * Backup, Restore, and CSV Export/Import Utilities for Naadan Ruchikal.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const {
    confirmDialog,
    csvEscape,
    downloadOrShareFile,
    generateId,
    openModal,
    parseCSV,
    toLocalISODate,
    toNonNegativeNumber
  } = NR.utils;

  async function exportFullBackupJSON(tryShare = false) {
    const payload = await NR.db.exportFullBackupData();
    const filename = `naadan-ruchikal-backup-${toLocalISODate()}.json`;
    const jsonText = JSON.stringify(payload, null, 2);
    const method = await downloadOrShareFile(filename, jsonText, 'application/json', tryShare);
    return { filename, method, exportedAt: payload.exportedAt };
  }

  async function handleRestoreBackupFile(file) {
    const db = NR.db;
    const text = await file.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      throw new Error('Selected file is not valid JSON.');
    }

    const check = db.validateBackupPayload(parsed);
    if (!check.valid) {
      throw new Error(check.error || 'Invalid backup file structure.');
    }

    return new Promise((resolve, reject) => {
      const modal = openModal({
        title: 'Restore From Backup',
        bodyHtml: `
          <div class="alert alert-warning">
            <strong>Important:</strong> Restoring a backup can replace or update your existing catering records on this phone.
          </div>
          <p style="margin:0 0 12px;">
            Backup contains <strong>${check.stats.orders}</strong> order(s) and <strong>${check.stats.categories}</strong> categories.
          </p>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <label class="card" style="margin:0;padding:10px 12px;cursor:pointer;display:flex;gap:10px;align-items:flex-start;">
              <input type="radio" name="restore-mode" value="merge" checked style="margin-top:3px;" />
              <div>
                <strong>Merge without duplicates (Recommended)</strong>
                <div class="form-hint">Adds missing orders &amp; categories. Existing orders with matching IDs only update if the backup copy is newer.</div>
              </div>
            </label>
            <label class="card" style="margin:0;padding:10px 12px;cursor:pointer;display:flex;gap:10px;align-items:flex-start;border-color:#E3A7A3;">
              <input type="radio" name="restore-mode" value="replace" style="margin-top:3px;" />
              <div>
                <strong style="color:var(--danger);">Replace all existing data</strong>
                <div class="form-hint">Clears current orders and replaces everything with the contents of this backup file.</div>
              </div>
            </label>
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" id="restore-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="restore-proceed">Proceed with Restore</button>
        `
      });

      modal.overlay.querySelector('#restore-cancel')?.addEventListener('click', () => {
        modal.close();
        resolve({ cancelled: true });
      });

      modal.overlay.querySelector('#restore-proceed')?.addEventListener('click', async () => {
        const modeEl = modal.overlay.querySelector('input[name="restore-mode"]:checked');
        const mode = modeEl?.value === 'replace' ? 'replace' : 'merge';

        if (mode === 'replace') {
          const confirmed = await confirmDialog({
            title: 'Confirm Full Replacement?',
            message: `This will permanently overwrite all existing orders on this device with the ${check.stats.orders} order(s) in the backup. Continue?`,
            confirmText: 'Yes, Replace Everything',
            danger: true
          });
          if (!confirmed) return;
        }

        try {
          const result = await db.restoreFullBackupData(parsed, mode);
          modal.close();
          resolve({ cancelled: false, result });
        } catch (err) {
          modal.close();
          reject(err);
        }
      });
    });
  }

  const CSV_HEADERS = [
    'Order ID',
    'Booking Status',
    'Archived',
    'Event Date',
    'Delivery Time',
    'Customer Name',
    'Contact Number',
    'Alt Contact',
    'Event Name',
    'Guest Count',
    'Delivery Address',
    'Special Instructions',
    'Category Name',
    'Category Type',
    'Item Description',
    'Quantity',
    'Unit Cost',
    'Line Total',
    'Production Unit Cost',
    'Production Total',
    'Profit',
    'Margin %',
    'Cooked',
    'Packed',
    'Shipped'
  ];

  async function exportOrdersCSV(tryShare = false) {
    const db = NR.db;
    const [orders, categories] = await Promise.all([db.getAllOrders(), db.getAllCategories()]);
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const rows = [CSV_HEADERS.map(csvEscape).join(',')];

    for (const order of orders) {
      const items = Array.isArray(order.items) ? order.items : [];
      const baseCols = [
        order.id,
        order.status,
        order.archived ? 'Yes' : 'No',
        order.eventDate,
        order.deliveryTime,
        order.customerName,
        order.contactNumber,
        order.altContactNumber,
        order.eventName,
        order.guestCount || 0,
        order.deliveryAddress,
        order.specialInstructions
      ];

      if (items.length === 0) {
        rows.push([...baseCols, '', '', '', 0, 0, 0, 0, 0, 0, '0%', 'No', 'No', 'No'].map(csvEscape).join(','));
        continue;
      }

      for (const item of items) {
        const cat = catMap.get(item.categoryId);
        const fin = NR.utils.calculateItemFinancials(item);
        rows.push(
          [
            ...baseCols,
            cat?.name || 'Other Items',
            cat?.type || 'food',
            item.description,
            fin.qty,
            fin.unitCost,
            fin.quotedTotal,
            fin.productionCost,
            fin.prodTotal,
            fin.profit,
            `${fin.marginPct}%`,
            item.cooked ? 'Yes' : 'No',
            item.packed ? 'Yes' : 'No',
            item.shipped ? 'Yes' : 'No'
          ]
            .map(csvEscape)
            .join(',')
        );
      }
    }

    const csvContent = '\uFEFF' + rows.join('\r\n');
    const filename = `naadan-ruchikal-orders-${toLocalISODate()}.csv`;
    const method = await downloadOrShareFile(filename, csvContent, 'text/csv;charset=utf-8', tryShare);
    return { filename, method, orderCount: orders.length };
  }

  async function importOrdersFromCSVFile(file) {
    const db = NR.db;
    const text = await file.text();
    const table = parseCSV(text);
    if (table.length < 2) {
      throw new Error('CSV file has no data rows to import.');
    }

    const headerRow = table[0].map((h) => h.trim().toLowerCase());
    const colIndex = (name) => headerRow.indexOf(name.toLowerCase());

    const idxOrderId = colIndex('Order ID');
    const idxCustomer = colIndex('Customer Name');

    if (idxCustomer === -1 && idxOrderId === -1) {
      throw new Error('CSV headers do not match Naadan Ruchikal export format (missing Order ID / Customer Name).');
    }

    const existingCategories = await db.getAllCategories();
    const catByName = new Map(existingCategories.map((c) => [c.name.toLowerCase(), c]));
    const existingOrders = await db.getAllOrders();
    const existingOrderIds = new Set(existingOrders.map((o) => o.id));

    const groupedOrders = new Map();

    const valAt = (row, name) => {
      const idx = colIndex(name);
      return idx >= 0 && idx < row.length ? row[idx].trim() : '';
    };

    for (let r = 1; r < table.length; r++) {
      const row = table[r];
      const rawOrderId = idxOrderId >= 0 ? row[idxOrderId]?.trim() : '';
      const customerName = valAt(row, 'Customer Name');
      const eventDate = valAt(row, 'Event Date') || toLocalISODate();
      const eventName = valAt(row, 'Event Name');

      const groupKey = rawOrderId || `csv_${customerName}_${eventDate}_${eventName}`;
      if (!groupedOrders.has(groupKey)) {
        const statusRaw = valAt(row, 'Booking Status').toLowerCase();
        const status = ['confirmed', 'tentative', 'cancelled'].includes(statusRaw) ? statusRaw : 'confirmed';
        groupedOrders.set(groupKey, {
          id: rawOrderId || generateId('ord'),
          status,
          archived: valAt(row, 'Archived').toLowerCase() === 'yes',
          eventDate: /^\d{4}-\d{2}-\d{2}$/.test(eventDate) ? eventDate : toLocalISODate(),
          deliveryTime: valAt(row, 'Delivery Time'),
          customerName,
          contactNumber: valAt(row, 'Contact Number'),
          altContactNumber: valAt(row, 'Alt Contact'),
          eventName,
          guestCount: Number(valAt(row, 'Guest Count')) || 0,
          deliveryAddress: valAt(row, 'Delivery Address'),
          specialInstructions: valAt(row, 'Special Instructions'),
          items: []
        });
      }

      const itemDesc = valAt(row, 'Item Description');
      const catName = valAt(row, 'Category Name');
      const qty = toNonNegativeNumber(valAt(row, 'Quantity'), 0);
      const unitCost = toNonNegativeNumber(valAt(row, 'Unit Cost'), 0);
      const productionCost = toNonNegativeNumber(valAt(row, 'Production Unit Cost'), 0);

      if (itemDesc || catName || qty > 0 || unitCost > 0 || productionCost > 0) {
        let cat = catName ? catByName.get(catName.toLowerCase()) : null;
        if (!cat && catName) {
          const catType = valAt(row, 'Category Type').toLowerCase() === 'supplies' ? 'supplies' : 'food';
          cat = await db.addCategory({ name: catName, type: catType });
          catByName.set(cat.name.toLowerCase(), cat);
        }

        const cooked = valAt(row, 'Cooked').toLowerCase() === 'yes';
        const packed = cooked && valAt(row, 'Packed').toLowerCase() === 'yes';
        const shipped = packed && valAt(row, 'Shipped').toLowerCase() === 'yes';

        groupedOrders.get(groupKey).items.push({
          id: generateId('item'),
          categoryId: cat?.id || 'cat_other_items',
          description: itemDesc,
          quantity: qty,
          unitCost,
          productionCost,
          cooked,
          packed,
          shipped
        });
      }
    }

    const candidates = Array.from(groupedOrders.values());
    const newOnly = candidates.filter((o) => !existingOrderIds.has(o.id));
    const skippedDuplicates = candidates.length - newOnly.length;

    const ok = await confirmDialog({
      title: 'Import Orders from CSV?',
      htmlMessage: `
        <p style="margin:0 0 8px;">Found <strong>${candidates.length}</strong> order(s) in CSV.</p>
        <p style="margin:0;">New orders to import: <strong>${newOnly.length}</strong>${
          skippedDuplicates > 0 ? ` (${skippedDuplicates} already on device will be skipped)` : ''
        }.</p>
      `,
      confirmText: `Import ${newOnly.length} Order(s)`
    });

    if (!ok) return { cancelled: true };

    for (const ord of newOnly) {
      await db.saveOrder(ord);
    }

    return {
      cancelled: false,
      imported: newOnly.length,
      skipped: skippedDuplicates
    };
  }

  NR.backup = {
    exportFullBackupJSON,
    handleRestoreBackupFile,
    exportOrdersCSV,
    importOrdersFromCSVFile
  };
})(typeof window !== 'undefined' ? window : globalThis);
