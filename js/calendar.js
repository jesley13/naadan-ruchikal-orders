/**
 * Calendar & Booking Management View for Naadan Ruchikal.
 * Completely offline, backed by local IndexedDB orders.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const {
    calculateOrderSummary,
    escapeHtml,
    formatDisplayDate,
    formatDisplayDateWithDay,
    formatDisplayTime,
    formatINR,
    parseLocalISODate,
    toLocalISODate
  } = NR.utils;

  const calState = {
    initializedView: false,
    view: 'month',
    selectedDate: toLocalISODate(),
    cursorYear: new Date().getFullYear(),
    cursorMonth: new Date().getMonth()
  };

  async function renderCalendar(container, { onOpenOrder, onNewOrder }) {
    const db = NR.db;
    const [orders, categories, settings] = await Promise.all([
      db.getAllOrders(),
      db.getAllCategories(),
      db.getSettings()
    ]);

    if (!calState.initializedView) {
      calState.view = ['month', 'week', 'agenda'].includes(settings.defaultCalendarView)
        ? settings.defaultCalendarView
        : 'month';
      calState.initializedView = true;
    }

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const todayISO = toLocalISODate();

    const ordersByDate = new Map();
    for (const ord of orders) {
      const d = ord.eventDate || '';
      if (!d) continue;
      if (!ordersByDate.has(d)) ordersByDate.set(d, []);
      ordersByDate.get(d).push(ord);
    }
    for (const list of ordersByDate.values()) {
      list.sort((a, b) => (a.deliveryTime || '').localeCompare(b.deliveryTime || ''));
    }

    const cursorDate = new Date(calState.cursorYear, calState.cursorMonth, 1);
    const monthLabel = cursorDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Booking Calendar</h1>
          <p class="page-subtitle">Check commitments before accepting new bookings</p>
        </div>
        <button type="button" id="cal-add-selected" class="btn btn-primary">
          + Add Order (${escapeHtml(formatDisplayDate(calState.selectedDate))})
        </button>
      </div>

      <section class="card">
        <div class="subtabs" role="tablist" aria-label="Calendar View">
          <button type="button" class="subtab ${calState.view === 'month' ? 'is-active' : ''}" data-cal-view="month">Month</button>
          <button type="button" class="subtab ${calState.view === 'week' ? 'is-active' : ''}" data-cal-view="week">Week</button>
          <button type="button" class="subtab ${calState.view === 'agenda' ? 'is-active' : ''}" data-cal-view="agenda">Agenda</button>
        </div>

        <div class="calendar-toolbar">
          <div class="calendar-nav-btns">
            <button type="button" id="cal-prev" class="btn btn-secondary btn-sm" aria-label="Previous">◀</button>
            <button type="button" id="cal-today" class="btn btn-outline btn-sm">Today</button>
            <button type="button" id="cal-next" class="btn btn-secondary btn-sm" aria-label="Next">▶</button>
          </div>

          <h2 class="calendar-month-title">${escapeHtml(getToolbarTitle(calState, monthLabel))}</h2>

          <div style="display:flex;align-items:center;gap:6px;">
            <label for="cal-jump-date" class="form-hint" style="font-weight:700;">Go to:</label>
            <input type="date" id="cal-jump-date" class="form-control" style="min-height:36px;padding:4px 8px;width:auto;" value="${escapeHtml(calState.selectedDate)}" />
          </div>
        </div>

        <div class="calendar-legend">
          <span class="legend-item"><span class="dot dot--confirmed"></span> Confirmed</span>
          <span class="legend-item"><span class="dot dot--tentative"></span> Tentative</span>
          <span class="legend-item"><span class="dot dot--cancelled"></span> Cancelled</span>
        </div>

        ${renderCalendarBody(calState, ordersByDate, todayISO, catMap)}
      </section>

      <section class="card card--highlight" id="cal-selected-panel">
        ${renderSelectedDatePanel(calState.selectedDate, ordersByDate.get(calState.selectedDate) || [], catMap, settings)}
      </section>
    `;

    container.querySelector('#cal-add-selected')?.addEventListener('click', () => {
      onNewOrder(calState.selectedDate);
    });

    container.querySelector('#cal-panel-add-btn')?.addEventListener('click', () => {
      onNewOrder(calState.selectedDate);
    });

    container.querySelectorAll('[data-cal-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        calState.view = btn.dataset.calView;
        renderCalendar(container, { onOpenOrder, onNewOrder });
      });
    });

    container.querySelector('#cal-prev')?.addEventListener('click', () => {
      shiftCursor(-1);
      renderCalendar(container, { onOpenOrder, onNewOrder });
    });

    container.querySelector('#cal-next')?.addEventListener('click', () => {
      shiftCursor(1);
      renderCalendar(container, { onOpenOrder, onNewOrder });
    });

    container.querySelector('#cal-today')?.addEventListener('click', () => {
      const now = new Date();
      calState.selectedDate = toLocalISODate(now);
      calState.cursorYear = now.getFullYear();
      calState.cursorMonth = now.getMonth();
      renderCalendar(container, { onOpenOrder, onNewOrder });
    });

    container.querySelector('#cal-jump-date')?.addEventListener('change', (e) => {
      const val = e.target.value;
      const dt = parseLocalISODate(val);
      if (!dt) return;
      calState.selectedDate = val;
      calState.cursorYear = dt.getFullYear();
      calState.cursorMonth = dt.getMonth();
      renderCalendar(container, { onOpenOrder, onNewOrder });
    });

    container.querySelectorAll('[data-select-date]').forEach((el) => {
      el.addEventListener('click', () => {
        const iso = el.dataset.selectDate;
        const dt = parseLocalISODate(iso);
        calState.selectedDate = iso;
        if (dt) {
          calState.cursorYear = dt.getFullYear();
          calState.cursorMonth = dt.getMonth();
        }
        renderCalendar(container, { onOpenOrder, onNewOrder });
      });
    });

    container.querySelectorAll('[data-open-order]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onOpenOrder(el.dataset.openOrder);
      });
    });
  }

  function shiftCursor(delta) {
    if (calState.view === 'week') {
      const dt = parseLocalISODate(calState.selectedDate) || new Date();
      dt.setDate(dt.getDate() + delta * 7);
      calState.selectedDate = toLocalISODate(dt);
      calState.cursorYear = dt.getFullYear();
      calState.cursorMonth = dt.getMonth();
    } else {
      const dt = new Date(calState.cursorYear, calState.cursorMonth + delta, 1);
      calState.cursorYear = dt.getFullYear();
      calState.cursorMonth = dt.getMonth();
    }
  }

  function getToolbarTitle(state, monthLabel) {
    if (state.view === 'week') {
      const sel = parseLocalISODate(state.selectedDate) || new Date();
      const start = new Date(sel);
      start.setDate(sel.getDate() - sel.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return `Week: ${formatDisplayDate(toLocalISODate(start))} – ${formatDisplayDate(toLocalISODate(end))}`;
    }
    return monthLabel;
  }

  function renderCalendarBody(state, ordersByDate, todayISO, catMap) {
    if (state.view === 'month') {
      return renderMonthGrid(state.cursorYear, state.cursorMonth, state.selectedDate, todayISO, ordersByDate);
    }
    if (state.view === 'week') {
      return renderWeekView(state.selectedDate, todayISO, ordersByDate, catMap);
    }
    return renderAgendaView(state.cursorYear, state.cursorMonth, ordersByDate, catMap);
  }

  function renderMonthGrid(year, month, selectedDate, todayISO, ordersByDate) {
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + i);
      const iso = toLocalISODate(cellDate);
      const isOutside = cellDate.getMonth() !== month;
      const isToday = iso === todayISO;
      const isSelected = iso === selectedDate;
      const dayOrders = ordersByDate.get(iso) || [];
      const activeCount = dayOrders.filter((o) => o.status !== 'cancelled').length;

      const classes = [
        'calendar-cell',
        isOutside ? 'calendar-cell--outside' : '',
        isToday ? 'calendar-cell--today' : '',
        isSelected ? 'calendar-cell--selected' : ''
      ]
        .filter(Boolean)
        .join(' ');

      cells.push(`
        <button type="button" class="${classes}" data-select-date="${iso}" aria-label="${escapeHtml(formatDisplayDate(iso))}, ${dayOrders.length} bookings">
          <div class="calendar-cell__top">
            <span class="calendar-cell__day">${cellDate.getDate()}</span>
            ${dayOrders.length > 0 ? `<span class="calendar-cell__count">${activeCount > 0 ? activeCount : dayOrders.length}</span>` : ''}
          </div>
          ${
            dayOrders.length > 0
              ? `
            <div class="calendar-cell__dots">
              ${dayOrders
                .slice(0, 6)
                .map((o) => `<span class="dot dot--${escapeHtml(o.status)}"></span>`)
                .join('')}
            </div>
            <div class="calendar-cell__snippets">
              ${dayOrders
                .slice(0, 2)
                .map(
                  (o) => `
                <div class="cal-snippet cal-snippet--${escapeHtml(o.status)}">
                  ${o.deliveryTime ? `${escapeHtml(formatDisplayTime(o.deliveryTime))} ` : ''}${escapeHtml(o.customerName || o.eventName || 'Booking')}
                </div>
              `
                )
                .join('')}
              ${dayOrders.length > 2 ? `<div class="form-hint" style="font-size:0.65rem;">+${dayOrders.length - 2} more</div>` : ''}
            </div>
          `
              : ''
          }
        </button>
      `);
    }

    return `
      <div class="calendar-grid">
        ${weekdays.map((d) => `<div class="calendar-weekday">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
    `;
  }

  function renderWeekView(selectedDate, todayISO, ordersByDate, catMap) {
    const sel = parseLocalISODate(selectedDate) || new Date();
    const weekStart = new Date(sel);
    weekStart.setDate(sel.getDate() - sel.getDay());

    const cards = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(weekStart);
      dt.setDate(weekStart.getDate() + i);
      const iso = toLocalISODate(dt);
      const dayOrders = ordersByDate.get(iso) || [];
      const isSelected = iso === selectedDate;
      const isToday = iso === todayISO;

      cards.push(`
        <div class="week-day-card ${isSelected ? 'week-day-card--selected' : ''}" data-select-date="${iso}" role="button" tabindex="0">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="color:var(--maroon-dark);font-size:0.88rem;">
              ${escapeHtml(dt.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' }))}
              ${isToday ? ' (Today)' : ''}
            </strong>
            <span class="badge badge--${dayOrders.length > 0 ? 'confirmed' : 'supplies'}">${dayOrders.length}</span>
          </div>
          ${
            dayOrders.length === 0
              ? `<p class="form-hint" style="margin:0;">No bookings</p>`
              : dayOrders
                  .map((o) => {
                    const sum = calculateOrderSummary(o, catMap);
                    return `
                      <div
                        class="cal-snippet cal-snippet--${escapeHtml(o.status)}"
                        style="margin-bottom:4px;padding:4px 6px;cursor:pointer;"
                        data-open-order="${escapeHtml(o.id)}"
                      >
                        <strong>${escapeHtml(formatDisplayTime(o.deliveryTime))}</strong> •
                        ${escapeHtml(o.customerName || 'Unnamed')} (${o.guestCount || 0} guests, ${formatINR(sum.totalOrderValue)})
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      `);
    }

    return `<div class="week-grid">${cards.join('')}</div>`;
  }

  function renderAgendaView(year, month, ordersByDate, catMap) {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    const monthDates = Array.from(ordersByDate.keys())
      .filter((d) => d.startsWith(prefix))
      .sort();

    if (monthDates.length === 0) {
      return `<p class="page-subtitle" style="padding:12px 0;">No catering bookings recorded in this month.</p>`;
    }

    return `
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${monthDates
          .map((iso) => {
            const dayOrders = ordersByDate.get(iso) || [];
            return `
              <div class="card" style="margin:0;padding:10px 12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong style="color:var(--maroon-dark);">${escapeHtml(formatDisplayDateWithDay(iso))}</strong>
                  <button type="button" class="btn btn-secondary btn-xs" data-select-date="${iso}">Select Date</button>
                </div>
                <div class="upcoming-list">
                  ${dayOrders
                    .map((o) => {
                      const sum = calculateOrderSummary(o, catMap);
                      return `
                        <button type="button" class="upcoming-item" data-open-order="${escapeHtml(o.id)}">
                          <div class="upcoming-item__top">
                            <span>${escapeHtml(o.customerName || 'Unnamed')} — ${escapeHtml(o.eventName || 'Event')}</span>
                            <span class="badge badge--${escapeHtml(o.status)}">${escapeHtml(o.status)}</span>
                          </div>
                          <div class="upcoming-item__meta">
                            <span>🕒 ${escapeHtml(formatDisplayTime(o.deliveryTime))}</span>
                            <span>👥 ${o.guestCount || 0} guests</span>
                            ${o.deliveryAddress ? `<span>📍 ${escapeHtml(o.deliveryAddress)}</span>` : ''}
                            <span class="tabular"><strong>${formatINR(sum.totalOrderValue)}</strong></span>
                          </div>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderSelectedDatePanel(selectedDate, dayOrders, catMap, settings) {
    const confirmed = dayOrders.filter((o) => o.status === 'confirmed');
    const tentative = dayOrders.filter((o) => o.status === 'tentative');
    const activeGuests = [...confirmed, ...tentative].reduce((s, o) => s + (Number(o.guestCount) || 0), 0);
    const confirmedGuests = confirmed.reduce((s, o) => s + (Number(o.guestCount) || 0), 0);

    const capacityParts = [];
    if (settings.maxDailyOrders) {
      capacityParts.push(`Orders: ${confirmed.length + tentative.length} / ${settings.maxDailyOrders} max`);
    }
    if (settings.maxDailyGuests) {
      capacityParts.push(`Guests: ${activeGuests} / ${settings.maxDailyGuests} max`);
    }

    return `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h3 class="section-heading" style="margin:0;">Bookings for ${escapeHtml(formatDisplayDateWithDay(selectedDate))}</h3>
          <p class="page-subtitle">
            Confirmed: ${confirmed.length} (${confirmedGuests} guests) • Tentative: ${tentative.length}
            ${capacityParts.length > 0 ? ` • ${escapeHtml(capacityParts.join(' | '))}` : ''}
          </p>
        </div>
        <button type="button" id="cal-panel-add-btn" class="btn btn-primary btn-sm">
          + Add Order for This Date
        </button>
      </div>

      ${
        dayOrders.length === 0
          ? `<p class="page-subtitle">No bookings on ${escapeHtml(formatDisplayDate(selectedDate))}. Tap <strong>+ Add Order for This Date</strong> to create one.</p>`
          : `
        <div class="upcoming-list">
          ${dayOrders
            .map((o) => {
              const sum = calculateOrderSummary(o, catMap);
              return `
                <button type="button" class="upcoming-item" data-open-order="${escapeHtml(o.id)}">
                  <div class="upcoming-item__top">
                    <span>${escapeHtml(o.customerName || 'Unnamed Customer')} — ${escapeHtml(o.eventName || 'Catering Event')}</span>
                    <span class="badge badge--${escapeHtml(o.status)}">${escapeHtml(o.status)}</span>
                  </div>
                  <div class="upcoming-item__meta">
                    <span>🕒 ${escapeHtml(formatDisplayTime(o.deliveryTime))}</span>
                    <span>👥 ${o.guestCount || 0} guests</span>
                    ${o.deliveryAddress ? `<span>📍 ${escapeHtml(o.deliveryAddress)}</span>` : ''}
                    <span class="tabular"><strong>${formatINR(sum.totalOrderValue)}</strong></span>
                  </div>
                  <div class="form-hint" style="margin-top:2px;">
                    Prep: Cooked ${sum.cookingPct}% • Packed ${sum.packingPct}% • Shipped ${sum.dispatchPct}%
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      `
      }
    `;
  }

  NR.calendar = {
    renderCalendar
  };
})(typeof window !== 'undefined' ? window : globalThis);
