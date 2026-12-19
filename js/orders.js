/**
 * Orders List, Order Editor, Item Management, Conflict Warnings & Print Documents
 * for Naadan Ruchikal Catering Order Management PWA.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const {
    calculateItemFinancials,
    calculateOrderSummary,
    cloneData,
    computeNextItemStatus,
    confirmDialog,
    escapeHtml,
    formatDisplayDate,
    formatDisplayTime,
    formatINR,
    formatQty,
    generateId,
    openModal,
    showToast,
    toLocalISODate,
    toNonNegativeNumber
  } = NR.utils;

  const listState = {
    tab: 'active',
    search: '',
    date: '',
    status: 'all',
    sort: 'date_asc'
  };

  async function renderOrdersList(container, { onOpenOrder, onNewOrder }) {
    const db = NR.db;
    const [orders, categories] = await Promise.all([
      db.getAllOrders(),
      db.getAllCategories()
    ]);
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const activeOrders = orders.filter((o) => !o.archived);
    const archivedOrders = orders.filter((o) => Boolean(o.archived));
    const pool = listState.tab === 'archived' ? archivedOrders : activeOrders;

    const q = listState.search.trim().toLowerCase();
    const filtered = pool.filter((o) => {
      if (listState.status !== 'all' && o.status !== listState.status) return false;
      if (listState.date && o.eventDate !== listState.date) return false;
      if (q) {
        const hay = `${o.customerName || ''} ${o.eventName || ''} ${o.contactNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const enriched = filtered.map((order) => ({
      order,
      summary: calculateOrderSummary(order, catMap)
    }));

    enriched.sort((a, b) => {
      if (listState.sort === 'date_desc') {
        const d = (b.order.eventDate || '').localeCompare(a.order.eventDate || '');
        if (d !== 0) return d;
        return (b.order.deliveryTime || '').localeCompare(a.order.deliveryTime || '');
      }
      if (listState.sort === 'value_desc') {
        return b.summary.totalOrderValue - a.summary.totalOrderValue;
      }
      const d = (a.order.eventDate || '').localeCompare(b.order.eventDate || '');
      if (d !== 0) return d;
      return (a.order.deliveryTime || '').localeCompare(b.order.deliveryTime || '');
    });

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Catering Orders</h1>
          <p class="page-subtitle">All orders stored safely on this phone</p>
        </div>
        <button type="button" id="orders-add-btn" class="btn btn-primary">
          + Add New Order
        </button>
      </div>

      <div class="subtabs subtabs--two" role="tablist">
        <button type="button" class="subtab ${listState.tab === 'active' ? 'is-active' : ''}" data-orders-tab="active">
          Active Orders (${activeOrders.length})
        </button>
        <button type="button" class="subtab ${listState.tab === 'archived' ? 'is-active' : ''}" data-orders-tab="archived">
          Archived Orders (${archivedOrders.length})
        </button>
      </div>

      <section class="card">
        <div class="form-grid form-grid--2">
          <div class="form-group">
            <label class="form-label" for="orders-search">Search Customer or Event</label>
            <input
              type="search"
              id="orders-search"
              class="form-control"
              placeholder="Type customer or event name..."
              value="${escapeHtml(listState.search)}"
            />
          </div>
          <div class="form-group">
            <label class="form-label" for="orders-date-filter">Filter by Event Date</label>
            <div style="display:flex;gap:6px;">
              <input
                type="date"
                id="orders-date-filter"
                class="form-control"
                value="${escapeHtml(listState.date)}"
              />
              ${
                listState.date
                  ? `<button type="button" id="orders-clear-date" class="btn btn-secondary btn-sm">Clear</button>`
                  : ''
              }
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="orders-status-filter">Booking Status</label>
            <select id="orders-status-filter" class="form-control">
              <option value="all" ${listState.status === 'all' ? 'selected' : ''}>All Statuses</option>
              <option value="confirmed" ${listState.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
              <option value="tentative" ${listState.status === 'tentative' ? 'selected' : ''}>Tentative</option>
              <option value="cancelled" ${listState.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="orders-sort">Sort Orders</label>
            <select id="orders-sort" class="form-control">
              <option value="date_asc" ${listState.sort === 'date_asc' ? 'selected' : ''}>Event Date (Chronological)</option>
              <option value="date_desc" ${listState.sort === 'date_desc' ? 'selected' : ''}>Event Date (Newest First)</option>
              <option value="value_desc" ${listState.sort === 'value_desc' ? 'selected' : ''}>Highest Order Value</option>
            </select>
          </div>
        </div>
      </section>

      <div id="orders-list-results">
        ${
          enriched.length === 0
            ? `
          <section class="card" style="text-align:center;padding:28px 16px;">
            <p class="page-subtitle" style="margin-bottom:12px;">
              ${
                pool.length === 0
                  ? listState.tab === 'archived'
                    ? 'No archived orders yet. Older orders you archive stay stored here safely.'
                    : 'No catering orders yet. Tap "+ Add New Order" to create your first booking.'
                  : 'No orders match the current search or filters.'
              }
            </p>
            ${
              listState.tab === 'active' && pool.length === 0
                ? `<button type="button" id="orders-empty-add" class="btn btn-primary">+ Add First Order</button>`
                : ''
            }
          </section>
        `
            : enriched
                .map(({ order, summary }) => renderOrderListCard(order, summary))
                .join('')
        }
      </div>
    `;

    container.querySelector('#orders-add-btn')?.addEventListener('click', () => onNewOrder());
    container.querySelector('#orders-empty-add')?.addEventListener('click', () => onNewOrder());

    container.querySelectorAll('[data-orders-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        listState.tab = btn.dataset.ordersTab;
        renderOrdersList(container, { onOpenOrder, onNewOrder });
      });
    });

    const searchInput = container.querySelector('#orders-search');
    searchInput?.addEventListener('input', () => {
      listState.search = searchInput.value;
      renderOrdersList(container, { onOpenOrder, onNewOrder }).then(() => {
        const el = container.querySelector('#orders-search');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    });

    container.querySelector('#orders-date-filter')?.addEventListener('change', (e) => {
      listState.date = e.target.value;
      renderOrdersList(container, { onOpenOrder, onNewOrder });
    });

    container.querySelector('#orders-clear-date')?.addEventListener('click', () => {
      listState.date = '';
      renderOrdersList(container, { onOpenOrder, onNewOrder });
    });

    container.querySelector('#orders-status-filter')?.addEventListener('change', (e) => {
      listState.status = e.target.value;
      renderOrdersList(container, { onOpenOrder, onNewOrder });
    });

    container.querySelector('#orders-sort')?.addEventListener('change', (e) => {
      listState.sort = e.target.value;
      renderOrdersList(container, { onOpenOrder, onNewOrder });
    });

    container.querySelectorAll('[data-order-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.orderAction;
        const orderId = btn.dataset.orderId;
        const targetOrder = orders.find((o) => o.id === orderId);
        if (!targetOrder) return;

        if (action === 'open') {
          onOpenOrder(orderId);
        } else if (action === 'duplicate') {
          const copy = {
            ...cloneData(targetOrder),
            id: generateId('ord'),
            customerName: targetOrder.customerName ? `${targetOrder.customerName} (Copy)` : 'Copied Order',
            status: 'confirmed',
            archived: false,
            items: (targetOrder.items || []).map((item) => ({
              ...item,
              id: generateId('item'),
              cooked: false,
              packed: false,
              shipped: false
            })),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          await db.saveOrder(copy);
          showToast('Order duplicated. Opening copy...', 'success');
          onOpenOrder(copy.id);
        } else if (action === 'cancel') {
          const ok = await confirmDialog({
            title: 'Cancel Booking?',
            message: `Mark "${targetOrder.customerName || 'this order'}" (${formatDisplayDate(targetOrder.eventDate)}) as Cancelled? It will remain in historical records without counting toward active totals.`,
            confirmText: 'Mark Cancelled',
            danger: true
          });
          if (!ok) return;
          await db.saveOrder({ ...targetOrder, status: 'cancelled' });
          showToast('Order marked as Cancelled.', 'warning');
          renderOrdersList(container, { onOpenOrder, onNewOrder });
        } else if (action === 'archive') {
          await db.saveOrder({ ...targetOrder, archived: !targetOrder.archived });
          showToast(targetOrder.archived ? 'Order moved to Active Orders.' : 'Order moved to Archived Orders.', 'success');
          renderOrdersList(container, { onOpenOrder, onNewOrder });
        } else if (action === 'delete') {
          const ok = await confirmDialog({
            title: 'Delete Order Permanently?',
            message: `Permanently delete order for "${targetOrder.customerName || 'Unnamed Customer'}" on ${formatDisplayDate(targetOrder.eventDate)}? This cannot be undone.`,
            confirmText: 'Delete Order',
            danger: true
          });
          if (!ok) return;
          await db.deleteOrder(orderId);
          showToast('Order deleted.', 'info');
          renderOrdersList(container, { onOpenOrder, onNewOrder });
        }
      });
    });
  }

  function renderOrderListCard(order, summary) {
    const cancelledClass = order.status === 'cancelled' ? 'order-card--cancelled' : '';
    return `
      <article class="order-card ${cancelledClass}">
        <div class="order-card__head">
          <div>
            <h3 class="order-card__title">${escapeHtml(order.customerName || 'Unnamed Customer')}</h3>
            <p class="order-card__event">${escapeHtml(order.eventName || 'Catering Event')}</p>
          </div>
          <span class="badge badge--${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
        </div>

        <div class="order-card__meta">
          <span>📅 ${escapeHtml(formatDisplayDate(order.eventDate))}</span>
          <span>🕒 ${escapeHtml(formatDisplayTime(order.deliveryTime))}</span>
          <span>👥 ${order.guestCount || 0} guests</span>
          ${order.contactNumber ? `<span>📞 ${escapeHtml(order.contactNumber)}</span>` : ''}
        </div>

        <div class="order-card__metrics" style="grid-template-columns:repeat(3,1fr);">
          <div>
            <div class="stat-tile__label">Total Food Qty</div>
            <div class="tabular" style="font-weight:800;">${formatQty(summary.foodTotalQty)}</div>
          </div>
          <div>
            <div class="stat-tile__label">Quoted Value</div>
            <div class="tabular" style="font-weight:800;color:var(--maroon-dark);">${formatINR(summary.totalOrderValue)}</div>
          </div>
          <div>
            <div class="stat-tile__label">Est. Profit</div>
            <div class="tabular" style="font-weight:800;color:${summary.totalProfit < 0 ? 'var(--danger)' : 'var(--green-dark)'};">
              ${formatINR(summary.totalProfit)} <span style="font-size:0.75rem;font-weight:600;">(${summary.profitMarginPct}%)</span>
            </div>
          </div>
        </div>

        <div class="progress-group">
          <div>
            <div class="progress-row__head">
              <span>Cooking</span>
              <span class="tabular">${summary.cookingPct}% (${formatQty(summary.foodCookedQty)}/${formatQty(summary.foodTotalQty)})</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill progress-fill--cooked" style="width:${summary.cookingPct}%"></div>
            </div>
          </div>
          <div>
            <div class="progress-row__head">
              <span>Packing</span>
              <span class="tabular">${summary.packingPct}% (${formatQty(summary.foodPackedQty)}/${formatQty(summary.foodTotalQty)})</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill progress-fill--packed" style="width:${summary.packingPct}%"></div>
            </div>
          </div>
          <div>
            <div class="progress-row__head">
              <span>Dispatch</span>
              <span class="tabular">${summary.dispatchPct}% (${formatQty(summary.foodShippedQty)}/${formatQty(summary.foodTotalQty)})</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill progress-fill--shipped" style="width:${summary.dispatchPct}%"></div>
            </div>
          </div>
        </div>

        <div class="order-card__actions">
          <button type="button" class="btn btn-primary btn-sm" data-order-action="open" data-order-id="${escapeHtml(order.id)}">
            Open / Edit
          </button>
          <button type="button" class="btn btn-secondary btn-sm" data-order-action="duplicate" data-order-id="${escapeHtml(order.id)}">
            Duplicate
          </button>
          ${
            order.status !== 'cancelled'
              ? `<button type="button" class="btn btn-outline btn-sm" data-order-action="cancel" data-order-id="${escapeHtml(order.id)}">Cancel</button>`
              : ''
          }
          <button type="button" class="btn btn-secondary btn-sm" data-order-action="archive" data-order-id="${escapeHtml(order.id)}">
            ${order.archived ? 'Unarchive' : 'Archive'}
          </button>
          <button type="button" class="btn btn-danger-outline btn-sm" data-order-action="delete" data-order-id="${escapeHtml(order.id)}">
            Delete
          </button>
        </div>
      </article>
    `;
  }

  async function renderOrderEditor(container, { orderId = null, presetDate = '', onBack, onOpenOrder }) {
    const db = NR.db;
    let categories = await db.getAllCategories();
    let order;
    const isNew = !orderId;
    let hasPersisted = !isNew;

    if (orderId) {
      order = await db.getOrderById(orderId);
      if (!order) {
        showToast('Order not found.', 'error');
        onBack();
        return;
      }
      order = db.normalizeOrder(order);
    } else {
      order = db.normalizeOrder({
        id: generateId('ord'),
        status: 'confirmed',
        eventDate: presetDate || toLocalISODate(),
        items: []
      });
    }

    const expandedCats = new Set();
    for (const item of order.items) {
      expandedCats.add(item.categoryId);
    }
    if (order.items.length === 0) {
      expandedCats.add('cat_breads');
      expandedCats.add('cat_rice');
    }

    let saveTimer = null;
    const persistOrder = async (immediate = false) => {
      clearTimeout(saveTimer);
      if (immediate) {
        hasPersisted = true;
        order = await db.saveOrder(order);
        return;
      }
      saveTimer = setTimeout(async () => {
        hasPersisted = true;
        order = await db.saveOrder(order);
      }, 180);
    };

    const flushPendingSave = async () => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
        hasPersisted = true;
        order = await db.saveOrder(order);
      }
    };

    const buildEditor = async () => {
      categories = await db.getAllCategories();
      const catMap = new Map(categories.map((c) => [c.id, c]));
      const summary = calculateOrderSummary(order, catMap);
      const commitments = await db.evaluateDateCommitments(
        order.eventDate,
        order.id,
        order.guestCount,
        order.status
      );

      const foodCats = categories.filter((c) => c.type === 'food');
      const supplyCats = categories.filter((c) => c.type === 'supplies');

      container.innerHTML = `
        <div class="page-header">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <button type="button" id="editor-back-btn" class="btn btn-secondary btn-sm">← Back</button>
            <div>
              <h1 class="page-title">${isNew && !hasPersisted ? 'New Catering Order' : escapeHtml(order.customerName || 'Catering Order')}</h1>
              <p class="page-subtitle">Changes save automatically to local storage</p>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="editor-print-btn" class="btn btn-gold btn-sm">🖨️ Print / PDF</button>
            ${
              hasPersisted
                ? `<button type="button" id="editor-dup-btn" class="btn btn-secondary btn-sm">Duplicate</button>
                   <button type="button" id="editor-del-btn" class="btn btn-danger-outline btn-sm">Delete</button>`
                : ''
            }
          </div>
        </div>

        <div id="editor-warnings-slot">${renderCommitmentsWarningsHtml(commitments)}</div>

        <section class="card">
          <h2 class="section-heading">A. Customer Information</h2>
          <div class="form-grid form-grid--2">
            <div class="form-group">
              <label class="form-label" for="ord-customer-name">Customer Name *</label>
              <input type="text" id="ord-customer-name" class="form-control" placeholder="e.g. Rajesh Nair" value="${escapeHtml(order.customerName)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="ord-contact">Contact Number *</label>
              <input type="tel" id="ord-contact" class="form-control" placeholder="e.g. 9876543210" value="${escapeHtml(order.contactNumber)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="ord-alt-contact">Alternative Contact Number (Optional)</label>
              <input type="tel" id="ord-alt-contact" class="form-control" placeholder="Optional phone number" value="${escapeHtml(order.altContactNumber)}" />
            </div>
          </div>
        </section>

        <section class="card">
          <h2 class="section-heading">B. Event Information</h2>
          <div class="form-grid form-grid--2">
            <div class="form-group">
              <label class="form-label" for="ord-event-name">Event Name / Occasion</label>
              <input type="text" id="ord-event-name" class="form-control" placeholder="e.g. Housewarming Sadya / Engagement" value="${escapeHtml(order.eventName)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="ord-event-date">Event Date *</label>
              <input type="date" id="ord-event-date" class="form-control" value="${escapeHtml(order.eventDate)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="ord-delivery-time">Delivery Time</label>
              <input type="time" id="ord-delivery-time" class="form-control" value="${escapeHtml(order.deliveryTime)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="ord-guests">Number of Guests</label>
              <input type="number" min="0" step="1" inputmode="numeric" id="ord-guests" class="form-control" value="${order.guestCount || ''}" placeholder="0" />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label class="form-label" for="ord-address">Delivery Address</label>
              <textarea id="ord-address" class="form-control" placeholder="House / Hall name, landmark, street, locality">${escapeHtml(order.deliveryAddress)}</textarea>
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label class="form-label" for="ord-instructions">Special Instructions</label>
              <textarea id="ord-instructions" class="form-control" placeholder="Spice level, serving time notes, allergy notes, packaging details...">${escapeHtml(order.specialInstructions)}</textarea>
            </div>
          </div>
        </section>

        <section class="card">
          <h2 class="section-heading">C. Booking Status</h2>
          <div class="subtabs" role="radiogroup" aria-label="Booking Status">
            <button type="button" class="subtab ${order.status === 'confirmed' ? 'is-active' : ''}" data-set-status="confirmed">
              Confirmed
            </button>
            <button type="button" class="subtab ${order.status === 'tentative' ? 'is-active' : ''}" data-set-status="tentative">
              Tentative
            </button>
            <button type="button" class="subtab ${order.status === 'cancelled' ? 'is-active' : ''}" data-set-status="cancelled">
              Cancelled
            </button>
          </div>
          ${
            order.status === 'cancelled'
              ? `<p class="form-hint" style="color:var(--danger);font-weight:600;">This booking is cancelled. It stays in history but does not count toward active operations or daily capacity.</p>`
              : `<p class="form-hint">Confirmed bookings count directly toward kitchen prep and daily capacity.</p>`
          }
        </section>

        <section style="margin-bottom:16px;">
          <div class="page-header" style="margin-bottom:10px;">
            <div>
              <h2 class="section-heading" style="margin:0;">D. Menu &amp; Supplies</h2>
              <p class="page-subtitle">Tap any category to expand, or tap + Add Item</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" id="btn-expand-all" class="btn btn-secondary btn-xs">Expand All</button>
              <button type="button" id="btn-collapse-all" class="btn btn-secondary btn-xs">Collapse All</button>
              <button type="button" id="btn-inline-add-cat" class="btn btn-outline btn-xs">+ Custom Category</button>
            </div>
          </div>

          <h3 class="form-label" style="margin:10px 0 6px;font-size:0.86rem;">Food Categories</h3>
          <div id="food-categories-list">
            ${foodCats.map((cat) => renderCategoryAccordion(cat, order, expandedCats.has(cat.id))).join('')}
          </div>

          <h3 class="form-label" style="margin:16px 0 6px;font-size:0.86rem;">Supplies Categories</h3>
          <div id="supply-categories-list">
            ${supplyCats.map((cat) => renderCategoryAccordion(cat, order, expandedCats.has(cat.id))).join('')}
          </div>
        </section>

        <section id="order-summary-slot" class="card card--highlight">
          ${renderOrderSummaryHtml(summary)}
        </section>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" id="editor-save-done-btn" class="btn btn-primary btn-lg btn-block">
            Save &amp; Return to Orders
          </button>
        </div>
      `;

      attachEditorEvents();
    };

    const refreshWarnings = async () => {
      const slot = container.querySelector('#editor-warnings-slot');
      if (!slot) return;
      const commitments = await db.evaluateDateCommitments(
        order.eventDate,
        order.id,
        order.guestCount,
        order.status
      );
      slot.innerHTML = renderCommitmentsWarningsHtml(commitments);
    };

    const refreshSummaryAndCategoryHeader = (categoryId = null) => {
      const catMap = new Map(categories.map((c) => [c.id, c]));
      const summary = calculateOrderSummary(order, catMap);

      const summarySlot = container.querySelector('#order-summary-slot');
      if (summarySlot) {
        summarySlot.innerHTML = renderOrderSummaryHtml(summary);
      }

      if (categoryId) {
        const catBox = container.querySelector(`[data-category-box="${categoryId}"]`);
        if (catBox) {
          const catItems = order.items.filter((i) => i.categoryId === categoryId);
          const catTotal = catItems.reduce(
            (sum, i) => sum + toNonNegativeNumber(i.quantity, 0) * toNonNegativeNumber(i.unitCost, 0),
            0
          );
          const countEl = catBox.querySelector('[data-cat-count]');
          const valEl = catBox.querySelector('[data-cat-total]');
          if (countEl) countEl.textContent = `${catItems.length} item${catItems.length === 1 ? '' : 's'}`;
          if (valEl) valEl.textContent = formatINR(catTotal);
        }
      }
    };

    const attachEditorEvents = () => {
      const goBack = async () => {
        await flushPendingSave();
        onBack();
      };

      container.querySelector('#editor-back-btn')?.addEventListener('click', goBack);
      container.querySelector('#editor-save-done-btn')?.addEventListener('click', async () => {
        await persistOrder(true);
        showToast('Order saved locally.', 'success');
        onBack();
      });

      container.querySelector('#editor-print-btn')?.addEventListener('click', async () => {
        await flushPendingSave();
        openPrintModal(order, categories);
      });

      container.querySelector('#editor-dup-btn')?.addEventListener('click', async () => {
        await flushPendingSave();
        const copy = {
          ...cloneData(order),
          id: generateId('ord'),
          customerName: order.customerName ? `${order.customerName} (Copy)` : 'Copied Order',
          status: 'confirmed',
          archived: false,
          items: order.items.map((item) => ({
            ...item,
            id: generateId('item'),
            cooked: false,
            packed: false,
            shipped: false
          })),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        await db.saveOrder(copy);
        showToast('Order duplicated.', 'success');
        onOpenOrder(copy.id);
      });

      container.querySelector('#editor-del-btn')?.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Delete Order Permanently?',
          message: `Delete order for "${order.customerName || 'Unnamed Customer'}" on ${formatDisplayDate(order.eventDate)}?`,
          confirmText: 'Delete Order',
          danger: true
        });
        if (!ok) return;
        clearTimeout(saveTimer);
        await db.deleteOrder(order.id);
        showToast('Order deleted.', 'info');
        onBack();
      });

      const bindField = (selector, prop, { immediate = false, transform = (v) => v, onAfter } = {}) => {
        const el = container.querySelector(selector);
        if (!el) return;
        el.addEventListener(immediate ? 'change' : 'input', async () => {
          order[prop] = transform(el.value);
          await persistOrder(immediate);
          if (onAfter) await onAfter();
        });
        if (!immediate) {
          el.addEventListener('blur', () => flushPendingSave());
        }
      };

      bindField('#ord-customer-name', 'customerName', {
        onAfter: () => {
          const titleEl = container.querySelector('.page-title');
          if (titleEl) titleEl.textContent = order.customerName.trim() || 'Catering Order';
        }
      });
      bindField('#ord-contact', 'contactNumber');
      bindField('#ord-alt-contact', 'altContactNumber');
      bindField('#ord-event-name', 'eventName');
      bindField('#ord-event-date', 'eventDate', { immediate: true, onAfter: refreshWarnings });
      bindField('#ord-delivery-time', 'deliveryTime', { immediate: true });
      bindField('#ord-guests', 'guestCount', {
        transform: (v) => (v === '' ? 0 : Math.max(0, Math.round(Number(v) || 0))),
        onAfter: refreshWarnings
      });
      bindField('#ord-address', 'deliveryAddress');
      bindField('#ord-instructions', 'specialInstructions');

      container.querySelectorAll('[data-set-status]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const nextStatus = btn.dataset.setStatus;
          if (order.status === nextStatus) return;
          order.status = nextStatus;
          await persistOrder(true);
          container.querySelectorAll('[data-set-status]').forEach((b) => {
            b.classList.toggle('is-active', b.dataset.setStatus === nextStatus);
          });
          await refreshWarnings();
          showToast(`Booking status set to ${nextStatus}.`, 'info');
        });
      });

      container.querySelector('#btn-expand-all')?.addEventListener('click', () => {
        categories.forEach((c) => expandedCats.add(c.id));
        buildEditor();
      });
      container.querySelector('#btn-collapse-all')?.addEventListener('click', () => {
        expandedCats.clear();
        buildEditor();
      });

      container.querySelector('#btn-inline-add-cat')?.addEventListener('click', () => {
        openAddCategoryModal(async (newCat) => {
          expandedCats.add(newCat.id);
          await buildEditor();
          showToast(`Category "${newCat.name}" added.`, 'success');
        });
      });

      container.querySelectorAll('[data-toggle-cat]').forEach((header) => {
        header.addEventListener('click', (e) => {
          if (e.target.closest('[data-add-item-cat]')) return;
          const catId = header.dataset.toggleCat;
          if (expandedCats.has(catId)) expandedCats.delete(catId);
          else expandedCats.add(catId);
          const box = header.closest('[data-category-box]');
          const body = box?.querySelector('.category-box__body');
          if (body) {
            const isNowExpanded = expandedCats.has(catId);
            body.classList.toggle('hidden', !isNowExpanded);
            header.classList.toggle('is-collapsed', !isNowExpanded);
            const chevron = header.querySelector('[data-chevron]');
            if (chevron) chevron.textContent = isNowExpanded ? '▾' : '▸';
          }
        });
      });

      container.querySelectorAll('[data-add-item-cat]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const catId = btn.dataset.addItemCat;
          const newItem = {
            id: generateId('item'),
            categoryId: catId,
            description: '',
            quantity: 1,
            unitCost: 0,
            productionCost: 0,
            cooked: false,
            packed: false,
            shipped: false
          };
          order.items.push(newItem);
          expandedCats.add(catId);
          await persistOrder(true);
          await buildEditor();
          const descInput = container.querySelector(`[data-item-id="${newItem.id}"] [data-item-field="description"]`);
          if (descInput) descInput.focus();
        });
      });

      container.querySelectorAll('[data-item-id]').forEach((rowEl) => {
        const itemId = rowEl.dataset.itemId;
        const findItem = () => order.items.find((i) => i.id === itemId);

        rowEl.querySelectorAll('[data-item-field]').forEach((inputEl) => {
          const field = inputEl.dataset.itemField;

          if (inputEl.type === 'checkbox') {
            inputEl.addEventListener('change', async () => {
              const item = findItem();
              if (!item) return;
              const check = computeNextItemStatus(item, field, inputEl.checked);
              if (!check.valid) {
                inputEl.checked = Boolean(item[field]);
                const label = inputEl.closest('.status-check');
                if (label) {
                  label.classList.add('is-shake');
                  setTimeout(() => label.classList.remove('is-shake'), 320);
                }
                showToast(check.reason, 'warning');
                return;
              }
              item.cooked = check.status.cooked;
              item.packed = check.status.packed;
              item.shipped = check.status.shipped;
              syncItemRowStatusUI(rowEl, item);
              refreshSummaryAndCategoryHeader(item.categoryId);
              await persistOrder(true);
            });
          } else {
            inputEl.addEventListener('input', () => {
              const item = findItem();
              if (!item) return;
              if (field === 'description') {
                item.description = inputEl.value;
              } else if (field === 'quantity') {
                item.quantity = toNonNegativeNumber(inputEl.value, 0);
              } else if (field === 'unitCost') {
                item.unitCost = toNonNegativeNumber(inputEl.value, 0);
              } else if (field === 'productionCost') {
                item.productionCost = toNonNegativeNumber(inputEl.value, 0);
              }
              const fin = calculateItemFinancials(item);
              const totalEl = rowEl.querySelector('[data-item-line-total]');
              if (totalEl) totalEl.textContent = formatINR(fin.quotedTotal);
              const marginEl = rowEl.querySelector('[data-item-line-margin]');
              if (marginEl) {
                marginEl.className = `item-entry__margin ${getMarginClass(fin.profit, fin.prodTotal)}`;
                marginEl.textContent = formatLineMarginText(fin);
              }
              refreshSummaryAndCategoryHeader(item.categoryId);
              persistOrder(false);
            });
            inputEl.addEventListener('blur', () => flushPendingSave());
          }
        });

        rowEl.querySelector('[data-item-action="duplicate"]')?.addEventListener('click', async () => {
          const idx = order.items.findIndex((i) => i.id === itemId);
          if (idx === -1) return;
          const src = order.items[idx];
          const clone = {
            ...src,
            id: generateId('item'),
            cooked: false,
            packed: false,
            shipped: false
          };
          order.items.splice(idx + 1, 0, clone);
          await persistOrder(true);
          await buildEditor();
          showToast('Item duplicated.', 'success');
        });

        rowEl.querySelector('[data-item-action="delete"]')?.addEventListener('click', async () => {
          const item = findItem();
          if (!item) return;
          const label = item.description.trim() || 'this blank item';
          const ok = await confirmDialog({
            title: 'Delete Item?',
            message: `Remove "${label}" from this order?`,
            confirmText: 'Delete Item',
            danger: true
          });
          if (!ok) return;
          order.items = order.items.filter((i) => i.id !== itemId);
          await persistOrder(true);
          await buildEditor();
          showToast('Item removed.', 'info');
        });
      });
    };

    await buildEditor();
  }

  function syncItemRowStatusUI(rowEl, item) {
    const isCompleted = item.cooked && item.packed && item.shipped;
    rowEl.classList.toggle('item-entry--completed', isCompleted);

    const badge = rowEl.querySelector('[data-completed-badge]');
    if (badge) badge.classList.toggle('hidden', !isCompleted);

    const setCheck = (field, checked, locked) => {
      const input = rowEl.querySelector(`[data-item-field="${field}"]`);
      if (!input) return;
      input.checked = checked;
      const lbl = input.closest('.status-check');
      if (lbl) {
        lbl.classList.toggle('is-checked', checked);
        lbl.classList.toggle('is-locked', locked);
      }
    };

    setCheck('cooked', item.cooked, false);
    setCheck('packed', item.packed, !item.cooked);
    setCheck('shipped', item.shipped, !item.packed);
  }

  function renderCategoryAccordion(category, order, isExpanded) {
    const items = order.items.filter((i) => i.categoryId === category.id);
    const catTotal = items.reduce(
      (s, i) => s + toNonNegativeNumber(i.quantity, 0) * toNonNegativeNumber(i.unitCost, 0),
      0
    );

    return `
      <div class="category-box" data-category-box="${escapeHtml(category.id)}">
        <div
          class="category-box__header ${isExpanded ? '' : 'is-collapsed'}"
          data-toggle-cat="${escapeHtml(category.id)}"
          role="button"
          tabindex="0"
          aria-expanded="${isExpanded ? 'true' : 'false'}"
        >
          <div class="category-box__title-wrap">
            <span data-chevron>${isExpanded ? '▾' : '▸'}</span>
            <span class="category-box__title">${escapeHtml(category.name)}</span>
            <span class="badge badge--${category.type}">${category.type}</span>
          </div>
          <div class="category-box__summary">
            <span data-cat-count class="form-hint">${items.length} item${items.length === 1 ? '' : 's'}</span>
            <span data-cat-total class="tabular">${formatINR(catTotal)}</span>
            <button
              type="button"
              class="btn btn-primary btn-xs"
              data-add-item-cat="${escapeHtml(category.id)}"
            >+ Add Item</button>
          </div>
        </div>

        <div class="category-box__body ${isExpanded ? '' : 'hidden'}">
          ${
            items.length === 0
              ? `<p class="form-hint" style="margin:4px 0 8px;">No items in ${escapeHtml(category.name)} yet.</p>`
              : `
            <div class="item-grid-header" aria-hidden="true">
              <div>Item Description</div>
              <div class="item-grid-header__nums">
                <div>Qty</div>
                <div>Quoted ₹</div>
                <div>Prod Cost ₹</div>
                <div style="text-align:right;">Total &amp; Margin</div>
              </div>
              <div class="item-grid-header__statuses">
                <div>Cooked</div>
                <div>Packed</div>
                <div>Shipped</div>
              </div>
              <div style="text-align:right;">Actions</div>
            </div>
            ${items.map((item) => renderItemEntryHtml(item)).join('')}
          `
          }
          <button
            type="button"
            class="btn btn-outline btn-sm btn-block"
            data-add-item-cat="${escapeHtml(category.id)}"
            style="margin-top:4px;"
          >+ Add Item to ${escapeHtml(category.name)}</button>
        </div>
      </div>
    `;
  }

  function getMarginClass(profit, prodTotal) {
    if (profit < 0) return 'item-entry__margin--neg';
    if (profit > 0 && prodTotal > 0) return 'item-entry__margin--pos';
    if (profit > 0) return 'item-entry__margin--pos';
    return 'item-entry__margin--neutral';
  }

  function formatLineMarginText(fin) {
    const sign = fin.profit > 0 ? '+' : '';
    return `Cost: ${formatINR(fin.prodTotal)} • Profit: ${sign}${formatINR(fin.profit)} (${fin.marginPct}%)`;
  }

  function renderItemEntryHtml(item) {
    const fin = calculateItemFinancials(item);
    const isCompleted = item.cooked && item.packed && item.shipped;

    const checkHtml = (field, label, checked, locked) => `
      <label class="status-check ${checked ? 'is-checked' : ''} ${locked ? 'is-locked' : ''}" title="${escapeHtml(label)}">
        <input type="checkbox" data-item-field="${field}" ${checked ? 'checked' : ''} />
        <span class="status-check__text">${escapeHtml(label)}</span>
      </label>
    `;

    return `
      <div class="item-entry ${isCompleted ? 'item-entry--completed' : ''}" data-item-id="${escapeHtml(item.id)}">
        <div>
          <span class="item-entry__field-label">Item Description</span>
          <input
            type="text"
            class="form-control"
            data-item-field="description"
            placeholder="e.g. Appam, Chicken Biryani..."
            value="${escapeHtml(item.description)}"
          />
        </div>

        <div class="item-entry__numbers">
          <div>
            <span class="item-entry__field-label">Qty</span>
            <input
              type="number"
              min="0"
              step="any"
              inputmode="decimal"
              class="form-control tabular"
              data-item-field="quantity"
              value="${item.quantity === 0 ? '0' : item.quantity}"
            />
          </div>
          <div>
            <span class="item-entry__field-label">Quoted Price (₹)</span>
            <input
              type="number"
              min="0"
              step="any"
              inputmode="decimal"
              class="form-control tabular"
              data-item-field="unitCost"
              value="${item.unitCost === 0 ? '0' : item.unitCost}"
            />
          </div>
          <div>
            <span class="item-entry__field-label">Material / Prod Cost (₹)</span>
            <input
              type="number"
              min="0"
              step="any"
              inputmode="decimal"
              class="form-control tabular"
              data-item-field="productionCost"
              value="${fin.productionCost === 0 ? '0' : fin.productionCost}"
            />
          </div>
          <div class="item-entry__total-box">
            <span class="item-entry__field-label">Quoted Total &amp; Margin</span>
            <span class="item-entry__total-val" data-item-line-total>${formatINR(fin.quotedTotal)}</span>
            <span class="item-entry__margin ${getMarginClass(fin.profit, fin.prodTotal)}" data-item-line-margin>
              ${formatLineMarginText(fin)}
            </span>
          </div>
        </div>

        <div class="item-entry__statuses">
          ${checkHtml('cooked', 'Cooked', item.cooked, false)}
          ${checkHtml('packed', 'Packed', item.packed, !item.cooked)}
          ${checkHtml('shipped', 'Shipped', item.shipped, !item.packed)}
        </div>

        <div class="item-entry__actions">
          <span class="badge badge--completed item-entry__completed-badge ${isCompleted ? '' : 'hidden'}" data-completed-badge>
            Completed
          </span>
          <div class="item-entry__action-btns" style="margin-left:auto;">
            <button type="button" class="btn btn-secondary btn-xs" data-item-action="duplicate" title="Duplicate item">Copy</button>
            <button type="button" class="btn btn-danger-outline btn-xs" data-item-action="delete" title="Delete item">Delete</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderOrderSummaryHtml(summary) {
    return `
      <h2 class="section-heading">Consolidated Order Summary</h2>

      <div class="form-grid form-grid--2" style="margin-bottom:14px;">
        <div class="card" style="margin:0;">
          <h3 class="section-heading" style="font-size:0.9rem;">FOOD SUMMARY</h3>
          <p style="margin:0 0 8px;font-size:0.88rem;">
            Total food item entries: <strong class="tabular">${summary.foodEntryCount}</strong><br />
            Total food quantity: <strong class="tabular">${formatQty(summary.foodTotalQty)}</strong>
          </p>
          <ul style="margin:0 0 10px;padding-left:18px;font-size:0.86rem;">
            <li>Cooked: <strong class="tabular">${formatQty(summary.foodCookedQty)}</strong> (Pending: ${formatQty(summary.pendingCookingQty)})</li>
            <li>Packed: <strong class="tabular">${formatQty(summary.foodPackedQty)}</strong> (Pending: ${formatQty(summary.pendingPackingQty)})</li>
            <li>Shipped: <strong class="tabular">${formatQty(summary.foodShippedQty)}</strong> (Pending dispatch: ${formatQty(summary.pendingDispatchQty)})</li>
          </ul>
          <div class="progress-group">
            <div>
              <div class="progress-row__head"><span>Cooking Completion</span><span class="tabular">${summary.cookingPct}%</span></div>
              <div class="progress-track"><div class="progress-fill progress-fill--cooked" style="width:${summary.cookingPct}%"></div></div>
            </div>
            <div>
              <div class="progress-row__head"><span>Packing Completion</span><span class="tabular">${summary.packingPct}%</span></div>
              <div class="progress-track"><div class="progress-fill progress-fill--packed" style="width:${summary.packingPct}%"></div></div>
            </div>
            <div>
              <div class="progress-row__head"><span>Dispatch Completion</span><span class="tabular">${summary.dispatchPct}%</span></div>
              <div class="progress-track"><div class="progress-fill progress-fill--shipped" style="width:${summary.dispatchPct}%"></div></div>
            </div>
          </div>
        </div>

        <div class="card" style="margin:0;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
          <div>
            <h3 class="section-heading" style="font-size:0.9rem;">SUPPLIES SUMMARY</h3>
            <p style="margin:0 0 6px;font-size:0.88rem;">
              Total supplies item entries: <strong class="tabular">${summary.suppliesEntryCount}</strong><br />
              Total supplies quantity: <strong class="tabular">${formatQty(summary.suppliesTotalQty)}</strong>
            </p>
            <p class="form-hint" style="margin:0;">
              Plates: ${formatQty(summary.suppliesByBucket.plates)} •
              Glasses: ${formatQty(summary.suppliesByBucket.glasses)} •
              Tissues: ${formatQty(summary.suppliesByBucket.tissues)} •
              Water: ${formatQty(summary.suppliesByBucket.water)} •
              Other: ${formatQty(summary.suppliesByBucket.other)}
            </p>
          </div>

          <div style="border-top:1px solid var(--border);padding-top:10px;">
            <h3 class="section-heading" style="font-size:0.9rem;">FINANCIAL &amp; MARGIN SUMMARY</h3>
            ${
              summary.categoryBreakdown.length === 0
                ? `<p class="form-hint" style="margin:0 0 8px;">No items added yet.</p>`
                : `
              <ul style="margin:0 0 10px;padding-left:18px;font-size:0.86rem;">
                ${summary.categoryBreakdown
                  .map(
                    (c) => `
                  <li>
                    ${escapeHtml(c.name)}: <strong class="tabular">${formatINR(c.totalValue)}</strong>
                    <span class="form-hint tabular">
                      (Cost: ${formatINR(c.totalProductionCost)} • Profit: ${formatINR(c.totalProfit)}, ${c.marginPct}%)
                    </span>
                  </li>`
                  )
                  .join('')}
              </ul>
            `
            }
            <div style="display:flex;flex-direction:column;gap:4px;">
              <div style="font-size:1.12rem;font-weight:800;color:var(--maroon-dark);" class="tabular">
                Total Quoted Value: ${formatINR(summary.totalOrderValue)}
              </div>
              <div style="font-size:0.92rem;font-weight:700;color:var(--text-muted);" class="tabular">
                Total Material / Prod Cost: ${formatINR(summary.totalProductionCost)}
              </div>
              <div style="font-size:1.05rem;font-weight:800;color:${summary.totalProfit < 0 ? 'var(--danger)' : 'var(--green-dark)'};" class="tabular">
                Estimated Profit: ${summary.totalProfit > 0 ? '+' : ''}${formatINR(summary.totalProfit)} (Margin: ${summary.profitMarginPct}%)
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderCommitmentsWarningsHtml(c) {
    let html = '';

    if (c.hasConflict) {
      const renderList = (list, label) =>
        list.length === 0
          ? ''
          : `
        <div style="margin-top:6px;">
          <strong style="font-size:0.82rem;">${label}:</strong>
          <ul style="margin:4px 0 0;padding-left:18px;font-size:0.84rem;">
            ${list
              .map(
                (o) => `
              <li>
                <strong>${escapeHtml(o.customerName || 'Unnamed')}</strong> — ${escapeHtml(o.eventName || 'Event')}
                (${escapeHtml(formatDisplayTime(o.deliveryTime))}, ${o.guestCount || 0} guests${
                  o.deliveryAddress ? `, ${escapeHtml(o.deliveryAddress)}` : ''
                })
              </li>
            `
              )
              .join('')}
          </ul>
        </div>
      `;

      html += `
        <div class="alert alert-warning" role="alert">
          <h4>Attention! You already have catering commitments on this date (${escapeHtml(formatDisplayDate(c.eventDate))}).</h4>
          ${renderList(c.confirmedOrders, 'Confirmed Commitments')}
          ${renderList(c.tentativeOrders, 'Tentative Bookings')}
          <p class="form-hint" style="margin:6px 0 0;color:inherit;">You may review these commitments and still proceed with this booking.</p>
        </div>
      `;
    }

    if (c.hasCapacityWarning) {
      const reasons = [];
      if (c.exceedsMaxOrders) {
        reasons.push(`Orders on ${formatDisplayDate(c.eventDate)} will reach ${c.projectedOrders} (Daily limit: ${c.maxOrders})`);
      }
      if (c.exceedsMaxGuests) {
        reasons.push(`Total guests on ${formatDisplayDate(c.eventDate)} will reach ${c.projectedGuests} (Daily limit: ${c.maxGuests})`);
      }
      html += `
        <div class="alert alert-danger" role="alert">
          <h4>Daily Capacity Limit Exceeded</h4>
          <ul style="margin:4px 0 0;padding-left:18px;font-size:0.86rem;">
            ${reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
          </ul>
          <p class="form-hint" style="margin:6px 0 0;color:inherit;">Cancelled orders are excluded. You can still override and accept this booking.</p>
        </div>
      `;
    }

    return html;
  }

  function openAddCategoryModal(onCreated) {
    const modal = openModal({
      title: 'Add Custom Category',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label" for="modal-cat-name">Category Name</label>
            <input type="text" id="modal-cat-name" class="form-control" placeholder="e.g. Payasam, Sadya Specials, Banana Leaves" />
          </div>
          <div class="form-group">
            <label class="form-label" for="modal-cat-type">Category Type</label>
            <select id="modal-cat-type" class="form-control">
              <option value="food">Food</option>
              <option value="supplies">Supplies</option>
            </select>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
        <button type="button" class="btn btn-primary" id="modal-save-cat">Add Category</button>
      `
    });

    const nameEl = modal.overlay.querySelector('#modal-cat-name');
    const typeEl = modal.overlay.querySelector('#modal-cat-type');
    nameEl?.focus();

    modal.overlay.querySelector('#modal-save-cat')?.addEventListener('click', async () => {
      try {
        const cat = await NR.db.addCategory({ name: nameEl.value, type: typeEl.value });
        modal.close();
        await onCreated(cat);
      } catch (err) {
        showToast(err.message || 'Could not add category.', 'error');
      }
    });
  }

  async function openPrintModal(order, categories) {
    const settings = await NR.db.getSettings();
    const modal = openModal({
      title: 'Print / Save PDF Order Document',
      bodyHtml: `
        <p style="margin:0 0 12px;">Choose the document format to print or save as PDF:</p>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" id="print-fmt-customer" class="btn btn-primary btn-block">
            A. Customer Order Summary (with Prices)
          </button>
          <button type="button" id="print-fmt-kitchen" class="btn btn-gold btn-block">
            B. Kitchen &amp; Packing Sheet (Checklist)
          </button>
          <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;margin-top:4px;cursor:pointer;">
            <input type="checkbox" id="print-kitchen-prices" style="width:18px;height:18px;accent-color:var(--maroon);" />
            Include financial prices on Kitchen &amp; Packing Sheet
          </label>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>Close</button>`
    });

    modal.overlay.querySelector('#print-fmt-customer')?.addEventListener('click', () => {
      modal.close();
      renderAndTriggerPrint(order, categories, settings, 'customer', true);
    });

    modal.overlay.querySelector('#print-fmt-kitchen')?.addEventListener('click', () => {
      const includePrices = Boolean(modal.overlay.querySelector('#print-kitchen-prices')?.checked);
      modal.close();
      renderAndTriggerPrint(order, categories, settings, 'kitchen', includePrices);
    });
  }

  function renderAndTriggerPrint(order, categories, settings, format, includePrices) {
    const printArea = document.getElementById('print-area');
    if (!printArea) return;

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const summary = calculateOrderSummary(order, catMap);
    const grouped = [];

    for (const cat of categories) {
      const catItems = (order.items || []).filter((i) => i.categoryId === cat.id);
      if (catItems.length > 0) {
        grouped.push({ category: cat, items: catItems });
      }
    }

    const isKitchen = format === 'kitchen';
    const showPrices = !isKitchen || includePrices;

    printArea.innerHTML = `
      <div class="print-doc">
        <div class="print-header">
          <div class="print-header__brand">
            <img
              src="./assets/naadan-ruchikal-logo.webp"
              alt="Naadan Ruchikal Logo"
              class="print-logo"
              width="254"
              height="280"
            />
            <div>
              <h1 class="print-title">${escapeHtml(settings.businessName || 'Naadan Ruchikal')}</h1>
              <div style="font-size:0.85rem;color:#4B0C11;">
                ${settings.contactNumber ? `Phone: ${escapeHtml(settings.contactNumber)} • ` : ''}
                ${settings.businessAddress ? escapeHtml(settings.businessAddress) : "Kerala's Culinary Heritage"}
              </div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800;font-size:1rem;color:#6B141A;">
              ${isKitchen ? 'KITCHEN &amp; PACKING SHEET' : 'CUSTOMER ORDER SUMMARY'}
            </div>
            <div style="font-size:0.82rem;text-transform:uppercase;">Status: ${escapeHtml(order.status)}</div>
          </div>
        </div>

        <div class="print-meta-grid">
          <div><strong>Customer:</strong> ${escapeHtml(order.customerName || '—')}</div>
          <div><strong>Event / Occasion:</strong> ${escapeHtml(order.eventName || '—')}</div>
          <div><strong>Contact:</strong> ${escapeHtml(order.contactNumber || '—')}${order.altContactNumber ? ` / ${escapeHtml(order.altContactNumber)}` : ''}</div>
          <div><strong>Event Date &amp; Time:</strong> ${escapeHtml(formatDisplayDate(order.eventDate))} at ${escapeHtml(formatDisplayTime(order.deliveryTime))}</div>
          <div><strong>Guest Count:</strong> ${order.guestCount || 0}</div>
          <div><strong>Delivery Address:</strong> ${escapeHtml(order.deliveryAddress || '—')}</div>
          ${
            order.specialInstructions
              ? `<div style="grid-column:1 / -1;"><strong>Special Instructions:</strong> ${escapeHtml(order.specialInstructions)}</div>`
              : ''
          }
        </div>

        ${
          grouped.length === 0
            ? `<p>No items recorded in this order.</p>`
            : grouped
                .map(({ category, items }) => {
                  const catTotal = items.reduce(
                    (s, i) => s + toNonNegativeNumber(i.quantity, 0) * toNonNegativeNumber(i.unitCost, 0),
                    0
                  );
                  return `
                    <h3 style="margin:12px 0 4px;font-size:0.95rem;color:#4B0C11;">
                      ${escapeHtml(category.name)} (${category.type === 'supplies' ? 'Supplies' : 'Food'})
                    </h3>
                    <table class="print-table">
                      <thead>
                        <tr>
                          <th>Item Description</th>
                          <th class="num" style="width:75px;">Qty</th>
                          ${showPrices ? `<th class="num" style="width:95px;">Unit Cost</th><th class="num" style="width:105px;">Total</th>` : ''}
                          ${isKitchen ? `<th class="center" style="width:64px;">Cooked</th><th class="center" style="width:64px;">Packed</th><th class="center" style="width:68px;">Shipped</th>` : ''}
                        </tr>
                      </thead>
                      <tbody>
                        ${items
                          .map((item) => {
                            const qty = toNonNegativeNumber(item.quantity, 0);
                            const unitCost = toNonNegativeNumber(item.unitCost, 0);
                            const lineTotal = qty * unitCost;
                            return `
                              <tr>
                                <td>${escapeHtml(item.description || 'Unnamed item')}</td>
                                <td class="num tabular">${formatQty(qty)}</td>
                                ${
                                  showPrices
                                    ? `<td class="num tabular">${formatINR(unitCost)}</td><td class="num tabular">${formatINR(lineTotal)}</td>`
                                    : ''
                                }
                                ${
                                  isKitchen
                                    ? `
                                  <td class="center"><span class="print-checkbox-box">${item.cooked ? '✓' : ''}</span></td>
                                  <td class="center"><span class="print-checkbox-box">${item.packed ? '✓' : ''}</span></td>
                                  <td class="center"><span class="print-checkbox-box">${item.shipped ? '✓' : ''}</span></td>
                                `
                                    : ''
                                }
                              </tr>
                            `;
                          })
                          .join('')}
                        ${
                          showPrices
                            ? `
                          <tr>
                            <td colspan="3" style="text-align:right;font-weight:700;">${escapeHtml(category.name)} Subtotal</td>
                            <td class="num tabular" style="font-weight:700;">${formatINR(catTotal)}</td>
                            ${isKitchen ? '<td colspan="3"></td>' : ''}
                          </tr>
                        `
                            : ''
                        }
                      </tbody>
                    </table>
                  `;
                })
                .join('')
        }

        <div class="print-summary-box">
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;">
            <div>
              <strong>Food Entries:</strong> ${summary.foodEntryCount} •
              <strong>Total Food Qty:</strong> ${formatQty(summary.foodTotalQty)} •
              <strong>Total Supplies Qty:</strong> ${formatQty(summary.suppliesTotalQty)}
            </div>
            ${
              showPrices
                ? `<div style="font-size:1.1rem;font-weight:800;color:#6B141A;">Total Order Value: ${formatINR(summary.totalOrderValue)}</div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      window.print();
    }, 80);
  }

  NR.orders = {
    renderOrdersList,
    renderOrderEditor
  };
})(typeof window !== 'undefined' ? window : globalThis);
