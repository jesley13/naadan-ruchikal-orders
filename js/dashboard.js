/**
 * Dashboard View for Naadan Ruchikal Catering Order Management.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const {
    calculateOrderSummary,
    escapeHtml,
    formatDisplayDate,
    formatDisplayTime,
    formatINR,
    formatQty,
    getDateRangeBounds,
    isDateInRange,
    toLocalISODate
  } = NR.utils;

  const filterState = {
    range: 'all',
    customStart: '',
    customEnd: ''
  };

  function computeDashboardMetrics(orders, categories, state = filterState, todayISO = toLocalISODate()) {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const { start, end } = getDateRangeBounds(state.range, state.customStart, state.customEnd);

    const filteredOrders = orders.filter((o) => isDateInRange(o.eventDate, start, end));

    const totalOrders = filteredOrders.length;
    const todaysOrders = orders.filter((o) => o.eventDate === todayISO && o.status !== 'cancelled').length;
    const upcomingOrdersCount = filteredOrders.filter(
      (o) => (o.eventDate || '') >= todayISO && o.status !== 'cancelled'
    ).length;
    const confirmedOrders = filteredOrders.filter((o) => o.status === 'confirmed').length;
    const tentativeOrders = filteredOrders.filter((o) => o.status === 'tentative').length;
    const cancelledOrders = filteredOrders.filter((o) => o.status === 'cancelled').length;

    const activeFiltered = filteredOrders.filter((o) => o.status !== 'cancelled');

    let foodTotalQty = 0;
    let foodCookedQty = 0;
    let foodPackedQty = 0;
    let foodShippedQty = 0;
    let pendingCookingQty = 0;
    let pendingPackingQty = 0;
    let pendingDispatchQty = 0;

    const supplies = {
      plates: 0,
      glasses: 0,
      tissues: 0,
      water: 0,
      other: 0
    };

    let totalOrderValue = 0;
    let totalProductionCost = 0;
    let ordersInProgress = 0;

    for (const order of activeFiltered) {
      const s = calculateOrderSummary(order, catMap);
      foodTotalQty += s.foodTotalQty;
      foodCookedQty += s.foodCookedQty;
      foodPackedQty += s.foodPackedQty;
      foodShippedQty += s.foodShippedQty;
      pendingCookingQty += s.pendingCookingQty;
      pendingPackingQty += s.pendingPackingQty;
      pendingDispatchQty += s.pendingDispatchQty;

      supplies.plates += s.suppliesByBucket.plates;
      supplies.glasses += s.suppliesByBucket.glasses;
      supplies.tissues += s.suppliesByBucket.tissues;
      supplies.water += s.suppliesByBucket.water;
      supplies.other += s.suppliesByBucket.other;

      totalOrderValue += s.totalOrderValue;
      totalProductionCost += s.totalProductionCost;

      const totalItemsQty = s.foodTotalQty + s.suppliesTotalQty;
      const totalShippedQty = s.foodShippedQty + s.suppliesShippedQty;
      if (totalItemsQty > 0 && totalShippedQty < totalItemsQty) {
        ordersInProgress += 1;
      } else if (totalItemsQty === 0 && (order.eventDate || '') >= todayISO) {
        ordersInProgress += 1;
      }
    }

    const upcomingConfirmedOrderValue = orders
      .filter((o) => o.status === 'confirmed' && (o.eventDate || '') >= todayISO)
      .reduce((sum, o) => sum + calculateOrderSummary(o, catMap).totalOrderValue, 0);

    const upcomingList = orders
      .filter((o) => o.status !== 'cancelled' && (o.eventDate || '') >= todayISO)
      .sort((a, b) => {
        const d = (a.eventDate || '').localeCompare(b.eventDate || '');
        if (d !== 0) return d;
        return (a.deliveryTime || '').localeCompare(b.deliveryTime || '');
      })
      .slice(0, 5)
      .map((order) => ({
        order,
        summary: calculateOrderSummary(order, catMap)
      }));

    const round3 = (v) => Math.round(v * 1000) / 1000;
    const round2 = (v) => Math.round(v * 100) / 100;

    return {
      todayISO,
      rangeBounds: { start, end },
      bookings: {
        totalOrders,
        todaysOrders,
        upcomingOrdersCount,
        confirmedOrders,
        tentativeOrders,
        cancelledOrders
      },
      food: {
        totalQty: round3(foodTotalQty),
        cookedQty: round3(foodCookedQty),
        pendingCookingQty: round3(pendingCookingQty),
        packedQty: round3(foodPackedQty),
        pendingPackingQty: round3(pendingPackingQty),
        shippedQty: round3(foodShippedQty),
        pendingDispatchQty: round3(pendingDispatchQty)
      },
      supplies: {
        plates: round3(supplies.plates),
        glasses: round3(supplies.glasses),
        tissues: round3(supplies.tissues),
        water: round3(supplies.water),
        other: round3(supplies.other)
      },
      financial: {
        totalOrderValue: round2(totalOrderValue),
        totalProductionCost: round2(totalProductionCost),
        totalProfit: round2(totalOrderValue - totalProductionCost),
        profitMarginPct: totalOrderValue > 0
          ? Math.round(((totalOrderValue - totalProductionCost) / totalOrderValue) * 1000) / 10
          : 0,
        upcomingConfirmedOrderValue: round2(upcomingConfirmedOrderValue),
        ordersInProgress
      },
      upcomingList
    };
  }

  async function renderDashboard(container, { onOpenOrder, onNewOrder }) {
    const db = NR.db;
    const [orders, categories, settings] = await Promise.all([
      db.getAllOrders(),
      db.getAllCategories(),
      db.getSettings()
    ]);

    const metrics = computeDashboardMetrics(orders, categories, filterState);
    const { bookings, food, supplies, financial, upcomingList } = metrics;

    const filterChips = [
      { id: 'all', label: 'All Orders' },
      { id: 'today', label: 'Today' },
      { id: 'week', label: 'This Week' },
      { id: 'month', label: 'This Month' },
      { id: 'custom', label: 'Custom Range' }
    ];

    container.innerHTML = `
      <section class="hero-brand-card">
        <div class="hero-brand-card__left">
          <img
            src="./assets/naadan-ruchikal-logo.webp"
            alt="Naadan Ruchikal"
            class="hero-logo"
            width="254"
            height="280"
          />
          <div>
            <h1 class="hero-brand-title">${escapeHtml(settings.businessName || 'Naadan Ruchikal')}</h1>
            <p class="hero-brand-tagline">Catering Order Management • Offline Local Ledger</p>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          ${
            !NR.install?.isInstalled?.()
              ? `<button type="button" id="dash-install-app" class="btn btn-gold btn-lg">
                   📲 Download App
                 </button>`
              : ''
          }
          <button type="button" id="dash-add-order" class="btn btn-primary btn-lg">
            + ADD NEW ORDER
          </button>
        </div>
      </section>

      <section class="card">
        <div class="section-heading">
          <span>Date Filter</span>
          <span class="form-hint">${
            filterState.range === 'all'
              ? 'Showing all recorded orders'
              : `${metrics.rangeBounds.start || '...'} to ${metrics.rangeBounds.end || '...'}`
          }</span>
        </div>
        <div class="chip-row" role="group" aria-label="Dashboard Date Filter">
          ${filterChips
            .map(
              (c) => `
            <button
              type="button"
              class="chip ${filterState.range === c.id ? 'is-active' : ''}"
              data-dash-filter="${c.id}"
            >${c.label}</button>
          `
            )
            .join('')}
        </div>

        ${
          filterState.range === 'custom'
            ? `
          <div class="form-grid form-grid--2">
            <div class="form-group">
              <label class="form-label" for="dash-custom-start">From Date</label>
              <input type="date" id="dash-custom-start" class="form-control" value="${escapeHtml(filterState.customStart)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="dash-custom-end">To Date</label>
              <input type="date" id="dash-custom-end" class="form-control" value="${escapeHtml(filterState.customEnd)}" />
            </div>
          </div>
        `
            : ''
        }
      </section>

      <section class="card">
        <h2 class="section-heading">Booking Summary</h2>
        <div class="stats-grid">
          <div class="stat-tile stat-tile--maroon">
            <div class="stat-tile__label">Total Orders</div>
            <div class="stat-tile__value">${bookings.totalOrders}</div>
          </div>
          <div class="stat-tile stat-tile--gold">
            <div class="stat-tile__label">Today's Orders</div>
            <div class="stat-tile__value">${bookings.todaysOrders}</div>
          </div>
          <div class="stat-tile stat-tile--green">
            <div class="stat-tile__label">Upcoming Orders</div>
            <div class="stat-tile__value">${bookings.upcomingOrdersCount}</div>
          </div>
          <div class="stat-tile stat-tile--green">
            <div class="stat-tile__label">Confirmed</div>
            <div class="stat-tile__value">${bookings.confirmedOrders}</div>
          </div>
          <div class="stat-tile stat-tile--gold">
            <div class="stat-tile__label">Tentative</div>
            <div class="stat-tile__value">${bookings.tentativeOrders}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Cancelled</div>
            <div class="stat-tile__value">${bookings.cancelledOrders}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="section-heading">
          <span>Food Preparation Summary</span>
          <span class="form-hint">Excludes cancelled &amp; supplies</span>
        </h2>
        <div class="stats-grid stats-grid--4">
          <div class="stat-tile stat-tile--maroon">
            <div class="stat-tile__label">Total Food Qty</div>
            <div class="stat-tile__value">${formatQty(food.totalQty)}</div>
          </div>
          <div class="stat-tile stat-tile--green">
            <div class="stat-tile__label">Cooked</div>
            <div class="stat-tile__value">${formatQty(food.cookedQty)}</div>
            <div class="stat-tile__sub">Pending: ${formatQty(food.pendingCookingQty)}</div>
          </div>
          <div class="stat-tile stat-tile--gold">
            <div class="stat-tile__label">Packed</div>
            <div class="stat-tile__value">${formatQty(food.packedQty)}</div>
            <div class="stat-tile__sub">Pending: ${formatQty(food.pendingPackingQty)}</div>
          </div>
          <div class="stat-tile stat-tile--green">
            <div class="stat-tile__label">Shipped</div>
            <div class="stat-tile__value">${formatQty(food.shippedQty)}</div>
            <div class="stat-tile__sub">Pending: ${formatQty(food.pendingDispatchQty)}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="section-heading">
          <span>Supplies Summary</span>
          <span class="form-hint">Counted separately</span>
        </h2>
        <div class="stats-grid">
          <div class="stat-tile">
            <div class="stat-tile__label">Plates</div>
            <div class="stat-tile__value">${formatQty(supplies.plates)}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Glasses</div>
            <div class="stat-tile__value">${formatQty(supplies.glasses)}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Tissue Papers</div>
            <div class="stat-tile__value">${formatQty(supplies.tissues)}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Water</div>
            <div class="stat-tile__value">${formatQty(supplies.water)}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Other Supplies</div>
            <div class="stat-tile__value">${formatQty(supplies.other)}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="section-heading">Financial &amp; Margin Summary</h2>
        <div class="stats-grid">
          <div class="stat-tile stat-tile--maroon">
            <div class="stat-tile__label">Total Quoted Value (Filtered)</div>
            <div class="stat-tile__value">${formatINR(financial.totalOrderValue)}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Material / Prod Cost</div>
            <div class="stat-tile__value">${formatINR(financial.totalProductionCost)}</div>
          </div>
          <div class="stat-tile ${financial.totalProfit < 0 ? '' : 'stat-tile--green'}">
            <div class="stat-tile__label">Estimated Profit</div>
            <div class="stat-tile__value" style="color:${financial.totalProfit < 0 ? 'var(--danger)' : 'var(--green-dark)'};">${formatINR(financial.totalProfit)}</div>
            <div class="stat-tile__sub">Margin: ${financial.profitMarginPct}%</div>
          </div>
          <div class="stat-tile stat-tile--green">
            <div class="stat-tile__label">Upcoming Confirmed Value</div>
            <div class="stat-tile__value">${formatINR(financial.upcomingConfirmedOrderValue)}</div>
          </div>
          <div class="stat-tile stat-tile--gold">
            <div class="stat-tile__label">Orders In Progress</div>
            <div class="stat-tile__value">${financial.ordersInProgress}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="section-heading">
          <span>Next 5 Upcoming Bookings</span>
          <span class="form-hint">Tap an order to open</span>
        </div>
        ${
          upcomingList.length === 0
            ? `<p class="page-subtitle">No upcoming active bookings from today onward. Tap <strong>+ ADD NEW ORDER</strong> to record one.</p>`
            : `
          <div class="upcoming-list">
            ${upcomingList
              .map(({ order, summary }) => {
                const statusClass = `badge--${order.status}`;
                return `
                  <button type="button" class="upcoming-item" data-open-order="${escapeHtml(order.id)}">
                    <div class="upcoming-item__top">
                      <span>${escapeHtml(order.customerName || 'Unnamed Customer')} — ${escapeHtml(order.eventName || 'Catering Event')}</span>
                      <span class="badge ${statusClass}">${escapeHtml(order.status)}</span>
                    </div>
                    <div class="upcoming-item__meta">
                      <span>📅 ${escapeHtml(formatDisplayDate(order.eventDate))}</span>
                      <span>🕒 ${escapeHtml(formatDisplayTime(order.deliveryTime))}</span>
                      <span>👥 ${order.guestCount || 0} guests</span>
                      <span class="tabular"><strong>${formatINR(summary.totalOrderValue)}</strong></span>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        }
      </section>
    `;

    container.querySelector('#dash-add-order')?.addEventListener('click', () => {
      onNewOrder();
    });

    container.querySelector('#dash-install-app')?.addEventListener('click', () => {
      NR.install?.triggerOrShowGuide?.();
    });

    container.querySelectorAll('[data-dash-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterState.range = btn.dataset.dashFilter;
        if (filterState.range === 'custom' && !filterState.customStart) {
          filterState.customStart = toLocalISODate();
          filterState.customEnd = toLocalISODate();
        }
        renderDashboard(container, { onOpenOrder, onNewOrder });
      });
    });

    const startInput = container.querySelector('#dash-custom-start');
    const endInput = container.querySelector('#dash-custom-end');
    startInput?.addEventListener('change', () => {
      filterState.customStart = startInput.value;
      renderDashboard(container, { onOpenOrder, onNewOrder });
    });
    endInput?.addEventListener('change', () => {
      filterState.customEnd = endInput.value;
      renderDashboard(container, { onOpenOrder, onNewOrder });
    });

    container.querySelectorAll('[data-open-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onOpenOrder(btn.dataset.openOrder);
      });
    });
  }

  NR.dashboard = {
    computeDashboardMetrics,
    renderDashboard
  };
})(typeof window !== 'undefined' ? window : globalThis);
