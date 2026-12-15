/**
 * Settings View for Naadan Ruchikal Catering Order Management PWA.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const {
    APP_VERSION,
    confirmDialog,
    escapeHtml,
    formatTimestamp,
    openModal,
    showToast
  } = NR.utils;

  async function renderSettings(container, { installPromptEvent = null, onTriggerInstall = null } = {}) {
    const db = NR.db;
    const {
      exportFullBackupJSON,
      exportOrdersCSV,
      handleRestoreBackupFile,
      importOrdersFromCSVFile
    } = NR.backup;

    const [settings, categories, storageStats] = await Promise.all([
      db.getSettings(),
      db.getAllCategories(),
      db.getStorageStats()
    ]);

    const usageStr =
      storageStats.usageBytes !== null
        ? `${(storageStats.usageBytes / 1024).toFixed(1)} KB used locally`
        : 'Local IndexedDB active';

    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Settings &amp; Backup</h1>
          <p class="page-subtitle">Business profile, categories, daily capacity &amp; local data protection</p>
        </div>
      </div>

      <section class="card">
        <h2 class="section-heading">Business Settings</h2>
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;padding:10px;background:var(--surface-alt);border:1px solid var(--border);border-radius:var(--radius-sm);">
          <img
            src="./assets/naadan-ruchikal-logo.webp"
            alt="Naadan Ruchikal Official Logo"
            style="width:68px;height:auto;object-fit:contain;"
            width="254"
            height="280"
          />
          <div>
            <div style="font-family:var(--font-serif);font-weight:700;font-size:1.05rem;color:var(--maroon);">
              ${escapeHtml(settings.businessName || 'Naadan Ruchikal')}
            </div>
            <div class="form-hint">Official Logo • Default Currency: INR (₹)</div>
          </div>
        </div>

        <div class="form-grid form-grid--2">
          <div class="form-group">
            <label class="form-label" for="set-biz-name">Business Name</label>
            <input type="text" id="set-biz-name" class="form-control" value="${escapeHtml(settings.businessName || 'Naadan Ruchikal')}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="set-biz-phone">Business Contact Number</label>
            <input type="tel" id="set-biz-phone" class="form-control" placeholder="e.g. +91 98765 43210" value="${escapeHtml(settings.contactNumber || '')}" />
          </div>
          <div class="form-group" style="grid-column:1 / -1;">
            <label class="form-label" for="set-biz-address">Business Address</label>
            <textarea id="set-biz-address" class="form-control" placeholder="Kitchen / office address shown on printed order sheets">${escapeHtml(settings.businessAddress || '')}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="set-currency">Default Currency</label>
            <input type="text" id="set-currency" class="form-control" value="INR (₹)" readonly />
          </div>
          <div class="form-group">
            <label class="form-label" for="set-cal-view">Default Calendar View</label>
            <select id="set-cal-view" class="form-control">
              <option value="month" ${settings.defaultCalendarView === 'month' ? 'selected' : ''}>Monthly Calendar</option>
              <option value="week" ${settings.defaultCalendarView === 'week' ? 'selected' : ''}>Weekly Calendar</option>
              <option value="agenda" ${settings.defaultCalendarView === 'agenda' ? 'selected' : ''}>Agenda / List View</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="set-max-orders">Daily Capacity: Max Orders / Day (Optional)</label>
            <input type="number" min="1" step="1" inputmode="numeric" id="set-max-orders" class="form-control" placeholder="Leave blank for no limit" value="${settings.maxDailyOrders || ''}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="set-max-guests">Daily Capacity: Max Guests / Day (Optional)</label>
            <input type="number" min="1" step="1" inputmode="numeric" id="set-max-guests" class="form-control" placeholder="Leave blank for no limit" value="${settings.maxDailyGuests || ''}" />
          </div>
        </div>
        <div style="margin-top:12px;">
          <button type="button" id="set-save-business" class="btn btn-primary">Save Business Settings</button>
        </div>
      </section>

      <section class="card">
        <div class="section-heading">
          <span>Category Settings</span>
          <button type="button" id="set-add-cat-btn" class="btn btn-primary btn-xs">+ Add Custom Category</button>
        </div>
        <p class="page-subtitle" style="margin-bottom:12px;">
          Predefined Food &amp; Supplies categories are locked. You can add, rename, or delete custom categories.
        </p>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${categories
            .map(
              (cat) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:var(--surface-alt);border:1px solid var(--border);border-radius:var(--radius-sm);">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(cat.name)}</strong>
                <span class="badge badge--${cat.type}">${cat.type}</span>
                ${cat.isSystem ? `<span class="form-hint">(Default)</span>` : ''}
              </div>
              ${
                cat.isSystem
                  ? `<span class="form-hint">Standard</span>`
                  : `
                <div style="display:flex;gap:6px;flex-shrink:0;">
                  <button type="button" class="btn btn-secondary btn-xs" data-rename-cat="${escapeHtml(cat.id)}">Rename</button>
                  <button type="button" class="btn btn-danger-outline btn-xs" data-delete-cat="${escapeHtml(cat.id)}">Delete</button>
                </div>
              `
              }
            </div>
          `
            )
            .join('')}
        </div>
      </section>

      <section class="card card--highlight">
        <h2 class="section-heading">Backup &amp; Restore</h2>
        <div class="alert alert-warning">
          <strong>Data Safety Notice:</strong> All orders and settings are stored strictly on this phone in local browser storage (IndexedDB). Clearing browser/site data, uninstalling the browser, or losing the phone will permanently erase unbacked-up orders. <strong>Export a full JSON backup regularly</strong> and save it to Google Drive, Files, WhatsApp to yourself, or another safe location.
        </div>

        <p style="margin:0 0 12px;font-size:0.88rem;">
          <strong>Last Backup Date:</strong> ${escapeHtml(formatTimestamp(settings.lastBackupDate))}
        </p>

        <div class="form-grid form-grid--2">
          <button type="button" id="btn-export-json" class="btn btn-primary">
            ⬇ Export Full Backup (JSON)
          </button>
          ${
            canShare
              ? `<button type="button" id="btn-share-json" class="btn btn-gold">
                   📤 Share Backup File
                 </button>`
              : ''
          }
          <button type="button" id="btn-restore-json" class="btn btn-outline">
            ⬆ Restore from Backup (JSON)
          </button>
          <button type="button" id="btn-export-csv" class="btn btn-secondary">
            📄 Export Orders to CSV
          </button>
          <button type="button" id="btn-import-csv" class="btn btn-secondary">
            📥 Import Orders from CSV
          </button>
        </div>

        <input type="file" id="input-restore-json" accept=".json,application/json" class="hidden" />
        <input type="file" id="input-import-csv" accept=".csv,text/csv" class="hidden" />
      </section>

      <section class="card">
        <h2 class="section-heading">Install App on Phone</h2>
        ${
          !NR.install?.isInstalled?.()
            ? `<div style="margin-bottom:12px;">
                 <button type="button" id="btn-pwa-install" class="btn btn-green btn-block">
                   📲 Download / Install Naadan Ruchikal App
                 </button>
               </div>`
            : `<div class="alert alert-success" style="margin-bottom:12px;">
                 Naadan Ruchikal is running in installed standalone app mode.
               </div>`
        }
        <div class="form-grid form-grid--2">
          <div class="stat-tile">
            <div class="stat-tile__label" style="color:var(--maroon-dark);font-size:0.84rem;">Android (Chrome)</div>
            <ol style="margin:6px 0 0;padding-left:18px;font-size:0.84rem;">
              <li>Open the site URL in Google Chrome.</li>
              <li>Tap the <strong>⋮ Menu</strong> button at top-right.</li>
              <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
              <li>Confirm to open Naadan Ruchikal as a standalone offline app.</li>
            </ol>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label" style="color:var(--maroon-dark);font-size:0.84rem;">iPhone / iPad (Safari)</div>
            <ol style="margin:6px 0 0;padding-left:18px;font-size:0.84rem;">
              <li>Open the site URL in Apple Safari.</li>
              <li>Tap the <strong>Share</strong> icon (square with upward arrow).</li>
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> to launch from your Home Screen.</li>
            </ol>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="section-heading">Application Information</h2>
        <div class="stats-grid">
          <div class="stat-tile">
            <div class="stat-tile__label">Application</div>
            <div class="stat-tile__value" style="font-size:1rem;">Naadan Ruchikal PWA</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Version</div>
            <div class="stat-tile__value" style="font-size:1rem;">v${APP_VERSION}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Storage Status</div>
            <div class="stat-tile__value" style="font-size:0.95rem;">${storageStats.orderCount} orders • ${escapeHtml(usageStr)}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Last Successful Save</div>
            <div class="stat-tile__value" style="font-size:0.92rem;">${escapeHtml(formatTimestamp(settings.lastSavedAt))}</div>
          </div>
        </div>

        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <strong style="color:var(--danger);">Reset Application Data</strong>
            <div class="form-hint">Deletes all orders and custom categories from this device.</div>
          </div>
          <button type="button" id="btn-reset-app" class="btn btn-danger-outline btn-sm">Reset All Data</button>
        </div>
      </section>
    `;

    container.querySelector('#set-save-business')?.addEventListener('click', async () => {
      const maxOrdersRaw = container.querySelector('#set-max-orders').value.trim();
      const maxGuestsRaw = container.querySelector('#set-max-guests').value.trim();

      await db.updateSettings({
        businessName: container.querySelector('#set-biz-name').value,
        contactNumber: container.querySelector('#set-biz-phone').value,
        businessAddress: container.querySelector('#set-biz-address').value,
        defaultCalendarView: container.querySelector('#set-cal-view').value,
        maxDailyOrders: maxOrdersRaw ? Math.max(1, Math.round(Number(maxOrdersRaw))) : null,
        maxDailyGuests: maxGuestsRaw ? Math.max(1, Math.round(Number(maxGuestsRaw))) : null
      });

      const brandTitleEl = document.querySelector('.brand-name');
      if (brandTitleEl) {
        brandTitleEl.textContent = container.querySelector('#set-biz-name').value.trim() || 'Naadan Ruchikal';
      }
      showToast('Business settings saved.', 'success');
      renderSettings(container, { installPromptEvent, onTriggerInstall });
    });

    container.querySelector('#set-add-cat-btn')?.addEventListener('click', () => {
      const modal = openModal({
        title: 'Add Custom Category',
        bodyHtml: `
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label" for="set-new-cat-name">Category Name</label>
              <input type="text" id="set-new-cat-name" class="form-control" placeholder="e.g. Payasam, Snacks, Banana Leaves" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-new-cat-type">Category Type</label>
              <select id="set-new-cat-type" class="form-control">
                <option value="food">Food</option>
                <option value="supplies">Supplies</option>
              </select>
            </div>
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="button" class="btn btn-primary" id="set-save-new-cat">Create Category</button>
        `
      });

      modal.overlay.querySelector('#set-new-cat-name')?.focus();
      modal.overlay.querySelector('#set-save-new-cat')?.addEventListener('click', async () => {
        try {
          const name = modal.overlay.querySelector('#set-new-cat-name').value;
          const type = modal.overlay.querySelector('#set-new-cat-type').value;
          await db.addCategory({ name, type });
          modal.close();
          showToast('Custom category created.', 'success');
          renderSettings(container, { installPromptEvent, onTriggerInstall });
        } catch (err) {
          showToast(err.message || 'Could not create category.', 'error');
        }
      });
    });

    container.querySelectorAll('[data-rename-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const catId = btn.dataset.renameCat;
        const cat = categories.find((c) => c.id === catId);
        if (!cat) return;

        const modal = openModal({
          title: `Rename "${cat.name}"`,
          bodyHtml: `
            <div class="form-group">
              <label class="form-label" for="set-rename-input">New Category Name</label>
              <input type="text" id="set-rename-input" class="form-control" value="${escapeHtml(cat.name)}" />
            </div>
          `,
          footerHtml: `
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="button" class="btn btn-primary" id="set-rename-confirm">Save Name</button>
          `
        });

        const input = modal.overlay.querySelector('#set-rename-input');
        input?.focus();
        modal.overlay.querySelector('#set-rename-confirm')?.addEventListener('click', async () => {
          try {
            await db.renameCategory(catId, input.value);
            modal.close();
            showToast('Category renamed.', 'success');
            renderSettings(container, { installPromptEvent, onTriggerInstall });
          } catch (err) {
            showToast(err.message || 'Could not rename category.', 'error');
          }
        });
      });
    });

    container.querySelectorAll('[data-delete-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const catId = btn.dataset.deleteCat;
        const cat = categories.find((c) => c.id === catId);
        if (!cat) return;

        const usage = await db.getCategoryUsage(catId);
        if (usage.itemCount === 0) {
          const ok = await confirmDialog({
            title: 'Delete Custom Category?',
            message: `Delete "${cat.name}"? No orders currently contain items in this category.`,
            confirmText: 'Delete Category',
            danger: true
          });
          if (!ok) return;
          await db.deleteCategory(catId, { mode: 'none' });
          showToast('Category deleted.', 'info');
          renderSettings(container, { installPromptEvent, onTriggerInstall });
          return;
        }

        const otherCategories = categories.filter((c) => c.id !== catId);
        const modal = openModal({
          title: `Category "${cat.name}" Has Existing Items`,
          bodyHtml: `
            <div class="alert alert-warning">
              This category contains <strong>${usage.itemCount}</strong> item(s) across <strong>${usage.orderCount}</strong> order(s).
              Choose what to do with those items before deleting this category:
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <label class="card" style="margin:0;padding:10px;cursor:pointer;">
                <div style="display:flex;gap:8px;align-items:center;">
                  <input type="radio" name="del-cat-mode" value="move" checked />
                  <strong>Move items to another category</strong>
                </div>
                <select id="del-cat-target" class="form-control" style="margin-top:8px;">
                  ${otherCategories
                    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${c.type})</option>`)
                    .join('')}
                </select>
              </label>
              <label class="card" style="margin:0;padding:10px;cursor:pointer;border-color:#E3A7A3;">
                <div style="display:flex;gap:8px;align-items:center;">
                  <input type="radio" name="del-cat-mode" value="delete" />
                  <strong style="color:var(--danger);">Delete those ${usage.itemCount} item(s) permanently</strong>
                </div>
              </label>
            </div>
          `,
          footerHtml: `
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="button" class="btn btn-danger" id="del-cat-confirm">Confirm &amp; Delete Category</button>
          `
        });

        modal.overlay.querySelector('#del-cat-confirm')?.addEventListener('click', async () => {
          const mode = modal.overlay.querySelector('input[name="del-cat-mode"]:checked')?.value || 'move';
          const targetCategoryId = modal.overlay.querySelector('#del-cat-target')?.value;
          try {
            await db.deleteCategory(catId, { mode, targetCategoryId });
            modal.close();
            showToast('Category deleted and items updated.', 'info');
            renderSettings(container, { installPromptEvent, onTriggerInstall });
          } catch (err) {
            showToast(err.message || 'Failed deleting category.', 'error');
          }
        });
      });
    });

    container.querySelector('#btn-export-json')?.addEventListener('click', async () => {
      try {
        const res = await exportFullBackupJSON(false);
        showToast(`Backup downloaded: ${res.filename}`, 'success');
        renderSettings(container, { installPromptEvent, onTriggerInstall });
      } catch (err) {
        showToast(err.message || 'Backup export failed.', 'error');
      }
    });

    container.querySelector('#btn-share-json')?.addEventListener('click', async () => {
      try {
        const res = await exportFullBackupJSON(true);
        showToast(res.method === 'shared' ? 'Backup shared.' : `Backup downloaded: ${res.filename}`, 'success');
        renderSettings(container, { installPromptEvent, onTriggerInstall });
      } catch (err) {
        if (err?.name !== 'AbortError') {
          showToast(err.message || 'Could not share backup.', 'error');
        }
      }
    });

    const jsonInput = container.querySelector('#input-restore-json');
    container.querySelector('#btn-restore-json')?.addEventListener('click', () => jsonInput?.click());
    jsonInput?.addEventListener('change', async () => {
      const file = jsonInput.files?.[0];
      jsonInput.value = '';
      if (!file) return;
      try {
        const res = await handleRestoreBackupFile(file);
        if (!res.cancelled) {
          showToast(`Backup restored (${res.result.ordersImported} orders processed).`, 'success');
          renderSettings(container, { installPromptEvent, onTriggerInstall });
        }
      } catch (err) {
        showToast(err.message || 'Restore failed.', 'error');
      }
    });

    container.querySelector('#btn-export-csv')?.addEventListener('click', async () => {
      try {
        const res = await exportOrdersCSV(false);
        showToast(`Exported ${res.orderCount} order(s) to ${res.filename}`, 'success');
      } catch (err) {
        showToast(err.message || 'CSV export failed.', 'error');
      }
    });

    const csvInput = container.querySelector('#input-import-csv');
    container.querySelector('#btn-import-csv')?.addEventListener('click', () => csvInput?.click());
    csvInput?.addEventListener('change', async () => {
      const file = csvInput.files?.[0];
      csvInput.value = '';
      if (!file) return;
      try {
        const res = await importOrdersFromCSVFile(file);
        if (!res.cancelled) {
          showToast(`Imported ${res.imported} order(s)${res.skipped ? `, skipped ${res.skipped} duplicate(s)` : ''}.`, 'success');
          renderSettings(container, { installPromptEvent, onTriggerInstall });
        }
      } catch (err) {
        showToast(err.message || 'CSV import failed.', 'error');
      }
    });

    container.querySelector('#btn-pwa-install')?.addEventListener('click', () => {
      if (NR.install?.triggerOrShowGuide) {
        NR.install.triggerOrShowGuide();
      } else if (onTriggerInstall) {
        onTriggerInstall();
      }
    });

    container.querySelector('#btn-reset-app')?.addEventListener('click', async () => {
      const first = await confirmDialog({
        title: 'Reset All Application Data?',
        message: 'This will permanently erase ALL catering orders, custom categories, and business settings stored on this device.',
        confirmText: 'Continue to Final Check',
        danger: true
      });
      if (!first) return;

      const second = await confirmDialog({
        title: 'Final Confirmation Required',
        message: 'Have you exported a JSON backup? Once reset, deleted orders cannot be recovered.',
        confirmText: 'Yes, Erase Everything',
        danger: true
      });
      if (!second) return;

      await db.resetAllData();
      showToast('Application reset to clean defaults.', 'info');
      renderSettings(container, { installPromptEvent, onTriggerInstall });
    });
  }

  NR.settings = {
    renderSettings
  };
})(typeof window !== 'undefined' ? window : globalThis);
