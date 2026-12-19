/**
 * Shared utility, formatting, date, calculation, and UI helpers
 * for Naadan Ruchikal Catering Order Management PWA.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const APP_VERSION = '1.0.3';

  function generateId(prefix = 'id') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
    const rand = Math.random().toString(36).slice(2, 10);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(amount) {
    const num = Number(amount);
    const safe = Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
    const hasDecimals = Math.abs(safe % 1) > 0.001;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2
    }).format(safe);
  }

  function formatQty(qty) {
    const num = Number(qty);
    if (!Number.isFinite(num)) return '0';
    const rounded = Math.round(num * 1000) / 1000;
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 3
    }).format(rounded);
  }

  function toNonNegativeNumber(val, fallback = 0) {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return fallback;
    return Math.round(num * 1000) / 1000;
  }

  function toLocalISODate(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseLocalISODate(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const dt = new Date(year, month, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== month || dt.getDate() !== day) {
      return null;
    }
    return dt;
  }

  function formatDisplayDate(isoDate) {
    const dt = parseLocalISODate(isoDate);
    if (!dt) return isoDate || 'No date';
    return dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatDisplayDateWithDay(isoDate) {
    const dt = parseLocalISODate(isoDate);
    if (!dt) return isoDate || 'No date';
    return dt.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatDisplayTime(timeStr) {
    if (!timeStr) return 'Time TBD';
    const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
    if (!match) return timeStr;
    let hours = Number(match[1]);
    const mins = match[2];
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours}:${mins} ${ampm}`;
  }

  function formatTimestamp(isoTimestamp) {
    if (!isoTimestamp) return 'Never';
    const dt = new Date(isoTimestamp);
    if (Number.isNaN(dt.getTime())) return 'Never';
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getDateRangeBounds(filterType, customStart = '', customEnd = '', refDate = new Date()) {
    const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    const todayISO = toLocalISODate(today);

    if (filterType === 'today') {
      return { start: todayISO, end: todayISO };
    }
    if (filterType === 'week') {
      const day = today.getDay();
      const diffToMon = day === 0 ? -6 : 1 - day;
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() + diffToMon);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      return { start: toLocalISODate(weekStart), end: toLocalISODate(weekEnd) };
    }
    if (filterType === 'month') {
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return { start: toLocalISODate(monthStart), end: toLocalISODate(monthEnd) };
    }
    if (filterType === 'custom') {
      return {
        start: customStart || null,
        end: customEnd || null
      };
    }
    return { start: null, end: null };
  }

  function isDateInRange(eventDate, start, end) {
    if (!start && !end) return true;
    if (!eventDate) return false;
    if (start && eventDate < start) return false;
    if (end && eventDate > end) return false;
    return true;
  }

  function computeNextItemStatus(currentItem, field, nextValue) {
    const cooked = Boolean(currentItem?.cooked);
    const packed = Boolean(currentItem?.packed);
    const shipped = Boolean(currentItem?.shipped);

    if (field === 'cooked') {
      if (nextValue) {
        return { valid: true, reason: '', status: { cooked: true, packed, shipped } };
      }
      return { valid: true, reason: '', status: { cooked: false, packed: false, shipped: false } };
    }

    if (field === 'packed') {
      if (nextValue && !cooked) {
        return {
          valid: false,
          reason: 'Mark item as Cooked before marking it Packed.',
          status: { cooked, packed, shipped }
        };
      }
      if (nextValue) {
        return { valid: true, reason: '', status: { cooked: true, packed: true, shipped } };
      }
      return { valid: true, reason: '', status: { cooked, packed: false, shipped: false } };
    }

    if (field === 'shipped') {
      if (nextValue && !packed) {
        return {
          valid: false,
          reason: cooked
            ? 'Mark item as Packed before marking it Shipped.'
            : 'Mark item as Cooked and Packed before marking it Shipped.',
          status: { cooked, packed, shipped }
        };
      }
      return { valid: true, reason: '', status: { cooked, packed, shipped: Boolean(nextValue) } };
    }

    return { valid: false, reason: 'Unknown status field.', status: { cooked, packed, shipped } };
  }

  function calculateItemFinancials(item) {
    const qty = toNonNegativeNumber(item?.quantity, 0);
    const unitCost = toNonNegativeNumber(item?.unitCost, 0);
    const productionCost = toNonNegativeNumber(item?.productionCost, 0);
    const quotedTotal = Math.round(qty * unitCost * 100) / 100;
    const prodTotal = Math.round(qty * productionCost * 100) / 100;
    const profit = Math.round((quotedTotal - prodTotal) * 100) / 100;
    const marginPct = quotedTotal > 0 ? Math.round((profit / quotedTotal) * 1000) / 10 : 0;
    return { qty, unitCost, productionCost, quotedTotal, prodTotal, profit, marginPct };
  }

  function calculateOrderSummary(order, categoriesInput) {
    const catMap = categoriesInput instanceof Map
      ? categoriesInput
      : new Map((categoriesInput || []).map((c) => [c.id, c]));

    const items = Array.isArray(order?.items) ? order.items : [];

    let foodEntryCount = 0;
    let foodTotalQty = 0;
    let foodCookedQty = 0;
    let foodPackedQty = 0;
    let foodShippedQty = 0;
    let foodTotalValue = 0;
    let foodProductionCost = 0;

    let suppliesEntryCount = 0;
    let suppliesTotalQty = 0;
    let suppliesCookedQty = 0;
    let suppliesPackedQty = 0;
    let suppliesShippedQty = 0;
    let suppliesTotalValue = 0;
    let suppliesProductionCost = 0;

    const suppliesByBucket = {
      plates: 0,
      glasses: 0,
      tissues: 0,
      water: 0,
      other: 0
    };

    const categoryTotalsMap = new Map();

    for (const item of items) {
      const { qty, quotedTotal: lineTotal, prodTotal: lineProdTotal } = calculateItemFinancials(item);
      const cat = catMap.get(item.categoryId);
      const type = cat?.type === 'supplies' ? 'supplies' : 'food';
      const catName = cat?.name || 'Uncategorised';
      const sortOrder = cat?.sortOrder ?? 999;

      if (!categoryTotalsMap.has(item.categoryId)) {
        categoryTotalsMap.set(item.categoryId, {
          categoryId: item.categoryId,
          name: catName,
          type,
          sortOrder,
          itemCount: 0,
          totalQty: 0,
          totalValue: 0,
          totalProductionCost: 0,
          totalProfit: 0,
          marginPct: 0
        });
      }
      const catBucket = categoryTotalsMap.get(item.categoryId);
      catBucket.itemCount += 1;
      catBucket.totalQty = Math.round((catBucket.totalQty + qty) * 1000) / 1000;
      catBucket.totalValue = Math.round((catBucket.totalValue + lineTotal) * 100) / 100;
      catBucket.totalProductionCost = Math.round((catBucket.totalProductionCost + lineProdTotal) * 100) / 100;
      catBucket.totalProfit = Math.round((catBucket.totalValue - catBucket.totalProductionCost) * 100) / 100;
      catBucket.marginPct = catBucket.totalValue > 0
        ? Math.round((catBucket.totalProfit / catBucket.totalValue) * 1000) / 10
        : 0;

      if (type === 'food') {
        foodEntryCount += 1;
        foodTotalQty += qty;
        if (item.cooked) foodCookedQty += qty;
        if (item.packed) foodPackedQty += qty;
        if (item.shipped) foodShippedQty += qty;
        foodTotalValue += lineTotal;
        foodProductionCost += lineProdTotal;
      } else {
        suppliesEntryCount += 1;
        suppliesTotalQty += qty;
        if (item.cooked) suppliesCookedQty += qty;
        if (item.packed) suppliesPackedQty += qty;
        if (item.shipped) suppliesShippedQty += qty;
        suppliesTotalValue += lineTotal;
        suppliesProductionCost += lineProdTotal;

        const lower = catName.toLowerCase();
        if (item.categoryId === 'cat_plates' || lower.includes('plate')) {
          suppliesByBucket.plates += qty;
        } else if (item.categoryId === 'cat_glasses' || lower.includes('glass') || lower.includes('cup')) {
          suppliesByBucket.glasses += qty;
        } else if (item.categoryId === 'cat_tissues' || lower.includes('tissue') || lower.includes('napkin')) {
          suppliesByBucket.tissues += qty;
        } else if (item.categoryId === 'cat_water' || lower.includes('water')) {
          suppliesByBucket.water += qty;
        } else {
          suppliesByBucket.other += qty;
        }
      }
    }

    const roundQty = (v) => Math.round(v * 1000) / 1000;
    const roundMoney = (v) => Math.round(v * 100) / 100;

    foodTotalQty = roundQty(foodTotalQty);
    foodCookedQty = roundQty(foodCookedQty);
    foodPackedQty = roundQty(foodPackedQty);
    foodShippedQty = roundQty(foodShippedQty);

    const pendingCookingQty = roundQty(Math.max(0, foodTotalQty - foodCookedQty));
    const pendingPackingQty = roundQty(Math.max(0, foodTotalQty - foodPackedQty));
    const pendingDispatchQty = roundQty(Math.max(0, foodTotalQty - foodShippedQty));

    const pct = (part, total) => (total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0);

    const categoryBreakdown = Array.from(categoryTotalsMap.values()).sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );

    const totalOrderValue = roundMoney(foodTotalValue + suppliesTotalValue);
    const totalProductionCost = roundMoney(foodProductionCost + suppliesProductionCost);
    const totalProfit = roundMoney(totalOrderValue - totalProductionCost);
    const profitMarginPct = totalOrderValue > 0
      ? Math.round((totalProfit / totalOrderValue) * 1000) / 10
      : 0;

    return {
      foodEntryCount,
      foodTotalQty,
      foodCookedQty,
      pendingCookingQty,
      foodPackedQty,
      pendingPackingQty,
      foodShippedQty,
      pendingDispatchQty,
      cookingPct: pct(foodCookedQty, foodTotalQty),
      packingPct: pct(foodPackedQty, foodTotalQty),
      dispatchPct: pct(foodShippedQty, foodTotalQty),
      foodTotalValue: roundMoney(foodTotalValue),
      foodProductionCost: roundMoney(foodProductionCost),
      foodProfit: roundMoney(foodTotalValue - foodProductionCost),
      suppliesEntryCount,
      suppliesTotalQty: roundQty(suppliesTotalQty),
      suppliesCookedQty: roundQty(suppliesCookedQty),
      suppliesPackedQty: roundQty(suppliesPackedQty),
      suppliesShippedQty: roundQty(suppliesShippedQty),
      suppliesTotalValue: roundMoney(suppliesTotalValue),
      suppliesProductionCost: roundMoney(suppliesProductionCost),
      suppliesProfit: roundMoney(suppliesTotalValue - suppliesProductionCost),
      suppliesByBucket: {
        plates: roundQty(suppliesByBucket.plates),
        glasses: roundQty(suppliesByBucket.glasses),
        tissues: roundQty(suppliesByBucket.tissues),
        water: roundQty(suppliesByBucket.water),
        other: roundQty(suppliesByBucket.other)
      },
      categoryBreakdown,
      totalOrderValue,
      totalProductionCost,
      totalProfit,
      profitMarginPct
    };
  }

  async function downloadOrShareFile(filename, content, mimeType, tryShare = false) {
    const blob = new Blob([content], { type: mimeType });

    if (tryShare && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([blob], filename, { type: mimeType });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: filename,
            text: 'Naadan Ruchikal Backup Export'
          });
          return 'shared';
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          throw err;
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  }

  function showToast(message, variant = 'info', durationMs = 3200) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast--${variant}`;
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('toast--visible');
    });

    setTimeout(() => {
      toast.classList.remove('toast--visible');
      setTimeout(() => toast.remove(), 250);
    }, durationMs);
  }

  function confirmDialog(opts) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal-dialog" role="alertdialog" aria-modal="true" aria-labelledby="modal-confirm-title">
          <div class="modal-header">
            <h3 id="modal-confirm-title" class="modal-title">${escapeHtml(opts.title)}</h3>
          </div>
          <div class="modal-body">
            ${opts.htmlMessage ? opts.htmlMessage : `<p class="modal-text">${escapeHtml(opts.message)}</p>`}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="cancel">${escapeHtml(opts.cancelText || 'Cancel')}</button>
            <button type="button" class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm">${escapeHtml(opts.confirmText || 'Confirm')}</button>
          </div>
        </div>
      `;

      const cleanup = (result) => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(result);
      };

      const onKey = (e) => {
        if (e.key === 'Escape') cleanup(false);
      };
      document.addEventListener('keydown', onKey);

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) cleanup(false);
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        cleanup(btn.dataset.action === 'confirm');
      });

      document.body.appendChild(overlay);
      const confirmBtn = overlay.querySelector('[data-action="confirm"]');
      if (confirmBtn) confirmBtn.focus();
    });
  }

  function openModal(opts) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-dialog ${opts.wide ? 'modal-dialog--wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">${escapeHtml(opts.title)}</h3>
          <button type="button" class="icon-btn" data-close-modal aria-label="Close">✕</button>
        </div>
        <div class="modal-body">
          ${opts.bodyHtml}
        </div>
        ${opts.footerHtml ? `<div class="modal-footer">${opts.footerHtml}</div>` : ''}
      </div>
    `;

    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
    };

    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay || e.target.closest('[data-close-modal]')) {
        close();
      }
    });

    document.body.appendChild(overlay);
    return { overlay, close };
  }

  function csvEscape(value) {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function parseCSV(text) {
    const rows = [];
    let currentRow = [];
    let currentField = '';
    let inQuotes = false;
    const clean = text.replace(/^\uFEFF/, '');

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentField += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentField += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          currentRow.push(currentField);
          currentField = '';
        } else if (ch === '\r' && next === '\n') {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = '';
        } else {
          currentField += ch;
        }
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField);
      rows.push(currentRow);
    }

    return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  }

  function cloneData(obj) {
    if (typeof structuredClone === 'function') {
      return structuredClone(obj);
    }
    return JSON.parse(JSON.stringify(obj));
  }

  NR.utils = {
    APP_VERSION,
    generateId,
    escapeHtml,
    formatINR,
    formatQty,
    toNonNegativeNumber,
    toLocalISODate,
    parseLocalISODate,
    formatDisplayDate,
    formatDisplayDateWithDay,
    formatDisplayTime,
    formatTimestamp,
    getDateRangeBounds,
    isDateInRange,
    computeNextItemStatus,
    calculateItemFinancials,
    calculateOrderSummary,
    downloadOrShareFile,
    showToast,
    confirmDialog,
    openModal,
    csvEscape,
    parseCSV,
    cloneData
  };
})(typeof window !== 'undefined' ? window : globalThis);
