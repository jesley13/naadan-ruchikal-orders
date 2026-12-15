/**
 * Main Application Shell, Router, Save Indicator & PWA Lifecycle
 * for Naadan Ruchikal Catering Order Management PWA.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const { showToast } = NR.utils;
  const db = NR.db;

  const mainEl = document.getElementById('main-content');
  const saveIndicatorEl = document.getElementById('save-indicator');
  const offlineBadgeEl = document.getElementById('offline-badge');
  const updateBannerEl = document.getElementById('sw-update-banner');
  const reloadBtnEl = document.getElementById('btn-sw-reload');

  let deferredInstallPrompt = null;
  let waitingSW = null;

  const ROUTES = ['dashboard', 'calendar', 'orders', 'kitchen', 'settings'];

  function parseHashRoute() {
    const raw = (window.location.hash || '#dashboard').replace(/^#/, '');
    if (raw.startsWith('order/new')) {
      const queryIdx = raw.indexOf('?');
      let presetDate = '';
      if (queryIdx !== -1) {
        const params = new URLSearchParams(raw.slice(queryIdx + 1));
        presetDate = params.get('date') || '';
      }
      return { view: 'order-editor', orderId: null, presetDate };
    }
    if (raw.startsWith('order/')) {
      const id = decodeURIComponent(raw.slice('order/'.length));
      return { view: 'order-editor', orderId: id, presetDate: '' };
    }
    if (ROUTES.includes(raw)) {
      return { view: raw };
    }
    return { view: 'dashboard' };
  }

  function navigate(hash) {
    if (window.location.hash === hash) {
      renderCurrentRoute();
    } else {
      window.location.hash = hash;
    }
  }

  function openOrder(orderId) {
    navigate(`#order/${encodeURIComponent(orderId)}`);
  }

  function openNewOrder(presetDate = '') {
    const q = presetDate ? `?date=${encodeURIComponent(presetDate)}` : '';
    navigate(`#order/new${q}`);
  }

  function setActiveNavTab(activeRoute) {
    const effective = activeRoute === 'order-editor' ? 'orders' : activeRoute;
    document.querySelectorAll('[data-route]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.route === effective);
    });
  }

  async function renderCurrentRoute() {
    const route = parseHashRoute();
    setActiveNavTab(route.view);

    try {
      if (route.view === 'dashboard') {
        await NR.dashboard.renderDashboard(mainEl, { onOpenOrder: openOrder, onNewOrder: openNewOrder });
      } else if (route.view === 'calendar') {
        await NR.calendar.renderCalendar(mainEl, { onOpenOrder: openOrder, onNewOrder: openNewOrder });
      } else if (route.view === 'orders') {
        await NR.orders.renderOrdersList(mainEl, { onOpenOrder: openOrder, onNewOrder: openNewOrder });
      } else if (route.view === 'order-editor') {
        await NR.orders.renderOrderEditor(mainEl, {
          orderId: route.orderId,
          presetDate: route.presetDate,
          onBack: () => navigate('#orders'),
          onOpenOrder: openOrder
        });
      } else if (route.view === 'kitchen') {
        await NR.kitchen.renderKitchen(mainEl, { onOpenOrder: openOrder });
      } else if (route.view === 'settings') {
        await NR.settings.renderSettings(mainEl, {
          installPromptEvent: deferredInstallPrompt,
          onTriggerInstall: triggerPWAInstall
        });
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      console.error('Render error:', err);
      mainEl.innerHTML = `
        <section class="card">
          <div class="alert alert-danger">
            <h4>Unable to load view</h4>
            <p>${NR.utils.escapeHtml(err?.message || 'Unexpected storage or rendering error.')}</p>
          </div>
          <button type="button" class="btn btn-primary" onclick="location.hash='#dashboard'">Return to Dashboard</button>
        </section>
      `;
    }
  }

  function bindSaveIndicator() {
    db.onSaveStatus(({ status, message }) => {
      if (!saveIndicatorEl) return;
      saveIndicatorEl.className = 'status-pill';
      if (status === 'saving') {
        saveIndicatorEl.classList.add('status-pill--saving');
        saveIndicatorEl.textContent = 'Saving...';
      } else if (status === 'saved') {
        saveIndicatorEl.classList.add('status-pill--saved');
        saveIndicatorEl.textContent = 'Saved';
      } else if (status === 'error') {
        saveIndicatorEl.classList.add('status-pill--error');
        saveIndicatorEl.textContent = 'Save failed';
        showToast(message || 'Save failed. Check storage availability.', 'error', 4500);
      } else {
        saveIndicatorEl.classList.add('status-pill--idle');
        saveIndicatorEl.textContent = 'Ready';
      }
    });
  }

  function updateOnlineBadge() {
    if (!offlineBadgeEl) return;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    offlineBadgeEl.classList.toggle('hidden', !isOffline);
  }

  async function triggerPWAInstall() {
    if (!deferredInstallPrompt) return false;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      showToast('Installing Naadan Ruchikal app...', 'success');
    }
    deferredInstallPrompt = null;
    updateInstallButtonsVisibility();
    if (parseHashRoute().view === 'settings') {
      renderCurrentRoute();
    }
    return true;
  }

  function isStandaloneInstalled() {
    if (typeof window === 'undefined') return false;
    return (
      (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator?.standalone === true
    );
  }

  function updateInstallButtonsVisibility() {
    const installed = isStandaloneInstalled();
    const headerInstallBtn = document.getElementById('btn-header-install');
    if (headerInstallBtn) {
      headerInstallBtn.classList.toggle('hidden', installed);
    }
  }

  function openInstallGuideModal() {
    const isFile = window.location.protocol === 'file:';
    const modal = NR.utils.openModal({
      title: 'Download & Install Naadan Ruchikal App',
      bodyHtml: `
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <img src="./assets/naadan-ruchikal-logo.webp" alt="Naadan Ruchikal" style="width:54px;height:auto;object-fit:contain;" />
          <div>
            <strong>Naadan Ruchikal – Catering Manager</strong>
            <div class="form-hint">Runs offline on your phone like a native app</div>
          </div>
        </div>
        ${
          isFile
            ? `<div class="alert alert-warning">
                 You are currently viewing a local file (<code>file://</code>). To install the app on your phone home screen, open your hosted <strong>GitHub Pages (https://)</strong> URL in Chrome or Safari.
               </div>`
            : `<p style="margin:0 0 10px;font-size:0.9rem;">Follow these quick steps for your phone:</p>`
        }
        <div class="form-grid">
          <div class="stat-tile">
            <div class="stat-tile__label" style="color:var(--maroon-dark);font-size:0.84rem;">Android (Google Chrome)</div>
            <ol style="margin:6px 0 0;padding-left:18px;font-size:0.84rem;">
              <li>Tap the <strong>⋮ Menu</strong> at top-right of Chrome.</li>
              <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
              <li>Tap <strong>Install</strong> to add Naadan Ruchikal to your phone.</li>
            </ol>
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label" style="color:var(--maroon-dark);font-size:0.84rem;">iPhone / iPad (Safari)</div>
            <ol style="margin:6px 0 0;padding-left:18px;font-size:0.84rem;">
              <li>Tap the <strong>Share</strong> icon (square with upward arrow).</li>
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> at top-right.</li>
            </ol>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-primary" data-close-modal>Got It</button>`
    });
    return modal;
  }

  async function triggerOrShowGuide() {
    if (deferredInstallPrompt) {
      await triggerPWAInstall();
      return;
    }
    openInstallGuideModal();
  }

  NR.install = {
    isInstalled: isStandaloneInstalled,
    triggerOrShowGuide
  };

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol === 'file:') return;

    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./service-worker.js', { scope: './' });

        if (reg.waiting) {
          waitingSW = reg.waiting;
          updateBannerEl?.classList.remove('hidden');
        }

        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              waitingSW = newWorker;
              updateBannerEl?.classList.remove('hidden');
            }
          });
        });

        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          refreshing = true;
          window.location.reload();
        });
      } catch (err) {
        console.warn('Service worker registration skipped/failed:', err);
      }
    });

    reloadBtnEl?.addEventListener('click', () => {
      if (waitingSW) {
        waitingSW.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    });
  }

  async function bootstrap() {
    window.__NR_BOOTED = true;
    bindSaveIndicator();
    updateOnlineBadge();
    updateInstallButtonsVisibility();

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallButtonsVisibility();
      showToast('Naadan Ruchikal app installed!', 'success');
    });

    window.addEventListener('online', () => {
      updateOnlineBadge();
      showToast('Back online.', 'info');
    });
    window.addEventListener('offline', () => {
      updateOnlineBadge();
      showToast('You are offline. All orders continue working locally.', 'warning');
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (parseHashRoute().view === 'settings') {
        renderCurrentRoute();
      }
    });

    document.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(`#${btn.dataset.route}`);
      });
    });

    document.getElementById('btn-header-install')?.addEventListener('click', () => {
      triggerOrShowGuide();
    });

    document.getElementById('btn-header-new-order')?.addEventListener('click', () => {
      openNewOrder();
    });

    window.addEventListener('hashchange', () => {
      renderCurrentRoute();
    });

    try {
      await db.init();
      const settings = await db.getSettings();
      const brandNameEl = document.querySelector('.brand-name');
      if (brandNameEl && settings.businessName) {
        brandNameEl.textContent = settings.businessName;
      }
      await renderCurrentRoute();
    } catch (err) {
      console.error('Database initialization failed:', err);
      mainEl.innerHTML = `
        <section class="card">
          <div class="alert alert-danger">
            <h4>Local Storage Error</h4>
            <p>${NR.utils.escapeHtml(err?.message || 'Could not initialize IndexedDB on this device. Please ensure browser storage is not blocked (e.g., Private Browsing restrictions).')}</p>
          </div>
        </section>
      `;
    }

    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(typeof window !== 'undefined' ? window : globalThis);
