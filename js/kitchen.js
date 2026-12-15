/**
 * Kitchen & Packing Operational View for Naadan Ruchikal.
 * Allows direct status updates (Cooking -> Packing -> Dispatch) across active orders.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const {
    computeNextItemStatus,
    escapeHtml,
    formatDisplayDate,
    formatDisplayDateWithDay,
    formatDisplayTime,
    formatQty,
    showToast,
    toLocalISODate
  } = NR.utils;

  const kitchenState = {
    tab: 'cooking',
    todayOnly: false,
    showCompleted: false
  };

  async function renderKitchen(container, { onOpenOrder }) {
    const db = NR.db;
    const [orders, categories] = await Promise.all([
      db.getAllOrders(),
      db.getAllCategories()
    ]);

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const todayISO = toLocalISODate();

    const activeOrders = orders
      .filter((o) => o.status !== 'cancelled' && (!kitchenState.todayOnly || o.eventDate === todayISO))
      .sort((a, b) => {
        const d = (a.eventDate || '').localeCompare(b.eventDate || '');
        if (d !== 0) return d;
        return (a.deliveryTime || '').localeCompare(b.deliveryTime || '');
      });

    let cookingPendingCount = 0;
    let packingPendingCount = 0;
    let dispatchPendingCount = 0;

    for (const ord of activeOrders) {
      for (const item of ord.items || []) {
        const cat = catMap.get(item.categoryId);
        const isFood = (cat?.type || 'food') === 'food';
        if (isFood && !item.cooked) cookingPendingCount++;
        if (item.cooked && !item.packed) packingPendingCount++;
        if (item.packed && !item.shipped) dispatchPendingCount++;
      }
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Kitchen &amp; Packing</h1>
          <p class="page-subtitle">Tap an item button to mark Cooked, Packed, or Shipped</p>
        </div>
        <div class="chip-row" style="margin:0;">
          <button
            type="button"
            id="kitchen-toggle-today"
            class="chip ${kitchenState.todayOnly ? 'is-active' : ''}"
          >${kitchenState.todayOnly ? 'Showing Today Only' : 'All Active Dates'}</button>
          <button
            type="button"
            id="kitchen-toggle-completed"
            class="chip ${kitchenState.showCompleted ? 'is-active' : ''}"
          >${kitchenState.showCompleted ? 'Hide Completed' : 'Show Completed'}</button>
        </div>
      </div>

      <div class="subtabs" role="tablist" aria-label="Kitchen Stages">
        <button type="button" class="subtab ${kitchenState.tab === 'cooking' ? 'is-active' : ''}" data-k-tab="cooking">
          Cooking (${cookingPendingCount})
        </button>
        <button type="button" class="subtab ${kitchenState.tab === 'packing' ? 'is-active' : ''}" data-k-tab="packing">
          Packing (${packingPendingCount})
        </button>
        <button type="button" class="subtab ${kitchenState.tab === 'dispatch' ? 'is-active' : ''}" data-k-tab="dispatch">
          Dispatch (${dispatchPendingCount})
        </button>
      </div>

      <div id="kitchen-list-area">
        ${renderKitchenTabContent(kitchenState.tab, activeOrders, catMap)}
      </div>
    `;

    container.querySelectorAll('[data-k-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        kitchenState.tab = btn.dataset.kTab;
        renderKitchen(container, { onOpenOrder });
      });
    });

    container.querySelector('#kitchen-toggle-today')?.addEventListener('click', () => {
      kitchenState.todayOnly = !kitchenState.todayOnly;
      renderKitchen(container, { onOpenOrder });
    });

    container.querySelector('#kitchen-toggle-completed')?.addEventListener('click', () => {
      kitchenState.showCompleted = !kitchenState.showCompleted;
      renderKitchen(container, { onOpenOrder });
    });

    container.querySelectorAll('[data-open-order]').forEach((btn) => {
      btn.addEventListener('click', () => onOpenOrder(btn.dataset.openOrder));
    });

    container.querySelectorAll('[data-k-update]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const orderId = btn.dataset.orderId;
        const itemId = btn.dataset.itemId;
        const field = btn.dataset.kUpdate;
        const nextVal = btn.dataset.nextVal === 'true';

        const freshOrder = await db.getOrderById(orderId);
        if (!freshOrder) return;

        const idx = (freshOrder.items || []).findIndex((i) => i.id === itemId);
        if (idx === -1) return;

        const targetItem = freshOrder.items[idx];
        const check = computeNextItemStatus(targetItem, field, nextVal);
        if (!check.valid) {
          showToast(check.reason, 'warning');
          return;
        }

        freshOrder.items[idx] = {
          ...targetItem,
          cooked: check.status.cooked,
          packed: check.status.packed,
          shipped: check.status.shipped
        };

        await db.saveOrder(freshOrder);
        showToast(
          `${targetItem.description || 'Item'} marked ${nextVal ? field : `not ${field}`}.`,
          'success'
        );
        renderKitchen(container, { onOpenOrder });
      });
    });
  }

  function renderKitchenTabContent(tab, activeOrders, catMap) {
    if (tab === 'cooking') return renderCookingTab(activeOrders, catMap);
    if (tab === 'packing') return renderPackingTab(activeOrders, catMap);
    return renderDispatchTab(activeOrders, catMap);
  }

  function renderCookingTab(activeOrders, catMap) {
    const dateGroups = new Map();
    const completedRows = [];

    for (const order of activeOrders) {
      const byCatMap = new Map();
      for (const item of order.items || []) {
        const cat = catMap.get(item.categoryId) || { id: item.categoryId, name: 'Other Food', type: 'food', sortOrder: 999 };
        if (cat.type !== 'food') continue;

        if (item.cooked) {
          completedRows.push({ order, cat, item });
          continue;
        }
        if (!byCatMap.has(cat.id)) {
          byCatMap.set(cat.id, { cat, items: [] });
        }
        byCatMap.get(cat.id).items.push(item);
      }

      if (byCatMap.size > 0) {
        const dateKey = order.eventDate || 'No Date';
        if (!dateGroups.has(dateKey)) dateGroups.set(dateKey, []);
        const byCategory = Array.from(byCatMap.values()).sort(
          (a, b) => (a.cat.sortOrder ?? 999) - (b.cat.sortOrder ?? 999)
        );
        dateGroups.get(dateKey).push({ order, byCategory });
      }
    }

    let html = '';

    if (dateGroups.size === 0) {
      html += `
        <section class="card" style="text-align:center;padding:24px 16px;">
          <p class="page-subtitle" style="margin:0;">All food items are marked cooked! Switch to the <strong>Packing</strong> tab to continue.</p>
        </section>
      `;
    } else {
      for (const [dateKey, orderEntries] of dateGroups.entries()) {
        html += `<h2 class="section-heading" style="margin-top:14px;">📅 ${escapeHtml(formatDisplayDateWithDay(dateKey))}</h2>`;
        for (const { order, byCategory } of orderEntries) {
          html += `
            <div class="kitchen-group">
              <div class="kitchen-group__header">
                <div>
                  <strong>${escapeHtml(order.customerName || 'Unnamed Customer')}</strong> —
                  <span>${escapeHtml(order.eventName || 'Catering Event')}</span>
                  <span class="badge badge--${escapeHtml(order.status)}" style="margin-left:6px;">${escapeHtml(order.status)}</span>
                  <div class="form-hint">🕒 Delivery: ${escapeHtml(formatDisplayTime(order.deliveryTime))} • 👥 ${order.guestCount || 0} guests</div>
                </div>
                <button type="button" class="btn btn-secondary btn-xs" data-open-order="${escapeHtml(order.id)}">Open Order</button>
              </div>
              ${byCategory
                .map(
                  ({ cat, items }) => `
                <div class="kitchen-cat-header">${escapeHtml(cat.name)}</div>
                ${items
                  .map(
                    (item) => `
                  <div class="kitchen-item-row">
                    <div class="kitchen-item-row__info">
                      <div class="kitchen-item-row__name">${escapeHtml(item.description || 'Unnamed dish')}</div>
                      <div class="kitchen-item-row__meta">
                        Qty: <strong class="tabular">${formatQty(item.quantity)}</strong> •
                        ${escapeHtml(formatDisplayDate(order.eventDate))} (${escapeHtml(formatDisplayTime(order.deliveryTime))}) •
                        Pending Cooking
                      </div>
                    </div>
                    <button
                      type="button"
                      class="kitchen-action-btn"
                      data-k-update="cooked"
                      data-next-val="true"
                      data-order-id="${escapeHtml(order.id)}"
                      data-item-id="${escapeHtml(item.id)}"
                    >☐ Mark Cooked</button>
                  </div>
                `
                  )
                  .join('')}
              `
                )
                .join('')}
            </div>
          `;
        }
      }
    }

    if (kitchenState.showCompleted && completedRows.length > 0) {
      html += renderCompletedSection('Cooked Items (Completed)', completedRows, 'cooked', false);
    }

    return html;
  }

  function renderPackingTab(activeOrders, catMap) {
    const orderEntries = [];
    const completedRows = [];

    for (const order of activeOrders) {
      const byCatMap = new Map();
      for (const item of order.items || []) {
        const cat = catMap.get(item.categoryId) || { id: item.categoryId, name: 'Other', type: 'food', sortOrder: 999 };
        if (!item.cooked) continue;
        if (item.packed) {
          completedRows.push({ order, cat, item });
          continue;
        }
        if (!byCatMap.has(cat.id)) byCatMap.set(cat.id, { cat, items: [] });
        byCatMap.get(cat.id).items.push(item);
      }
      if (byCatMap.size > 0) {
        orderEntries.push({
          order,
          byCategory: Array.from(byCatMap.values()).sort(
            (a, b) => (a.cat.sortOrder ?? 999) - (b.cat.sortOrder ?? 999)
          )
        });
      }
    }

    let html = '';
    if (orderEntries.length === 0) {
      html += `
        <section class="card" style="text-align:center;padding:24px 16px;">
          <p class="page-subtitle" style="margin:0;">No cooked items waiting to be packed right now.</p>
        </section>
      `;
    } else {
      for (const { order, byCategory } of orderEntries) {
        html += `
          <div class="kitchen-group">
            <div class="kitchen-group__header">
              <div>
                <strong>${escapeHtml(order.customerName || 'Unnamed Customer')}</strong> —
                <span>${escapeHtml(order.eventName || 'Catering Event')}</span>
                <span class="badge badge--${escapeHtml(order.status)}" style="margin-left:6px;">${escapeHtml(order.status)}</span>
                <div class="form-hint">📅 ${escapeHtml(formatDisplayDate(order.eventDate))} • 🕒 ${escapeHtml(formatDisplayTime(order.deliveryTime))}</div>
              </div>
              <button type="button" class="btn btn-secondary btn-xs" data-open-order="${escapeHtml(order.id)}">Open Order</button>
            </div>
            ${byCategory
              .map(
                ({ cat, items }) => `
              <div class="kitchen-cat-header">${escapeHtml(cat.name)}</div>
              ${items
                .map(
                  (item) => `
                <div class="kitchen-item-row">
                  <div class="kitchen-item-row__info">
                    <div class="kitchen-item-row__name">${escapeHtml(item.description || 'Unnamed item')}</div>
                    <div class="kitchen-item-row__meta">
                      Qty: <strong class="tabular">${formatQty(item.quantity)}</strong> • Cooked ✓ • Pending Packing
                    </div>
                  </div>
                  <button
                    type="button"
                    class="kitchen-action-btn"
                    data-k-update="packed"
                    data-next-val="true"
                    data-order-id="${escapeHtml(order.id)}"
                    data-item-id="${escapeHtml(item.id)}"
                  >☐ Mark Packed</button>
                </div>
              `
                )
                .join('')}
            `
              )
              .join('')}
          </div>
        `;
      }
    }

    if (kitchenState.showCompleted && completedRows.length > 0) {
      html += renderCompletedSection('Packed Items (Completed)', completedRows, 'packed', false);
    }

    return html;
  }

  function renderDispatchTab(activeOrders, catMap) {
    const orderEntries = [];
    const completedRows = [];

    for (const order of activeOrders) {
      const itemsPendingDispatch = [];
      for (const item of order.items || []) {
        const cat = catMap.get(item.categoryId) || { id: item.categoryId, name: 'Other', type: 'food', sortOrder: 999 };
        if (!item.packed) continue;
        if (item.shipped) {
          completedRows.push({ order, cat, item });
        } else {
          itemsPendingDispatch.push({ cat, item });
        }
      }
      if (itemsPendingDispatch.length > 0) {
        orderEntries.push({ order, items: itemsPendingDispatch });
      }
    }

    let html = '';
    if (orderEntries.length === 0) {
      html += `
        <section class="card" style="text-align:center;padding:24px 16px;">
          <p class="page-subtitle" style="margin:0;">No packed items waiting for dispatch right now.</p>
        </section>
      `;
    } else {
      for (const { order, items } of orderEntries) {
        html += `
          <div class="kitchen-group">
            <div class="kitchen-group__header">
              <div>
                <strong>${escapeHtml(order.customerName || 'Unnamed Customer')}</strong> —
                <span>${escapeHtml(order.eventName || 'Catering Event')}</span>
                <span class="badge badge--${escapeHtml(order.status)}" style="margin-left:6px;">${escapeHtml(order.status)}</span>
                <div class="form-hint">
                  📅 ${escapeHtml(formatDisplayDate(order.eventDate))} • 🕒 ${escapeHtml(formatDisplayTime(order.deliveryTime))}
                  ${order.deliveryAddress ? `<br/>📍 ${escapeHtml(order.deliveryAddress)}` : ''}
                </div>
              </div>
              <button type="button" class="btn btn-secondary btn-xs" data-open-order="${escapeHtml(order.id)}">Open Order</button>
            </div>
            ${items
              .map(
                ({ cat, item }) => `
              <div class="kitchen-item-row">
                <div class="kitchen-item-row__info">
                  <div class="kitchen-item-row__name">${escapeHtml(item.description || 'Unnamed item')}</div>
                  <div class="kitchen-item-row__meta">
                    ${escapeHtml(cat.name)} • Qty: <strong class="tabular">${formatQty(item.quantity)}</strong> • Packed ✓ • Pending Dispatch
                  </div>
                </div>
                <button
                  type="button"
                  class="kitchen-action-btn"
                  data-k-update="shipped"
                  data-next-val="true"
                  data-order-id="${escapeHtml(order.id)}"
                  data-item-id="${escapeHtml(item.id)}"
                >☐ Mark Shipped</button>
              </div>
            `
              )
              .join('')}
          </div>
        `;
      }
    }

    if (kitchenState.showCompleted && completedRows.length > 0) {
      html += renderCompletedSection('Dispatched / Shipped Items (Completed)', completedRows, 'shipped', true);
    }

    return html;
  }

  function renderCompletedSection(title, rows, field, showAddress) {
    return `
      <section class="card" style="margin-top:16px;background:var(--green-soft);border-color:#93C7A8;">
        <h3 class="section-heading" style="color:var(--green-dark);">${escapeHtml(title)} (${rows.length})</h3>
        ${rows
          .map(
            ({ order, cat, item }) => `
          <div class="kitchen-item-row" style="padding:8px 0;">
            <div class="kitchen-item-row__info">
              <div class="kitchen-item-row__name">✓ ${escapeHtml(item.description || 'Unnamed item')}</div>
              <div class="kitchen-item-row__meta">
                ${escapeHtml(order.customerName || 'Unnamed')} (${escapeHtml(formatDisplayDate(order.eventDate))}) •
                ${escapeHtml(cat.name)} • Qty: ${formatQty(item.quantity)}
                ${showAddress && order.deliveryAddress ? ` • 📍 ${escapeHtml(order.deliveryAddress)}` : ''}
              </div>
            </div>
            <button
              type="button"
              class="btn btn-secondary btn-xs"
              data-k-update="${field}"
              data-next-val="false"
              data-order-id="${escapeHtml(order.id)}"
              data-item-id="${escapeHtml(item.id)}"
            >Undo</button>
          </div>
        `
          )
          .join('')}
      </section>
    `;
  }

  NR.kitchen = {
    renderKitchen
  };
})(typeof window !== 'undefined' ? window : globalThis);
