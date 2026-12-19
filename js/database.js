/**
 * IndexedDB Storage & Migration Layer for Naadan Ruchikal.
 * All data stays strictly local on the device.
 */
(function (root) {
  'use strict';

  const NR = (root.NR = root.NR || {});
  const { APP_VERSION, generateId, toLocalISODate } = NR.utils;

  const DB_NAME = 'naadan_ruchikal_db';
  const DB_VERSION = 1;

  const STORE_ORDERS = 'orders';
  const STORE_CATEGORIES = 'categories';
  const STORE_SETTINGS = 'settings';

  const DEFAULT_CATEGORIES = [
    { id: 'cat_breads', name: 'Breads', type: 'food', sortOrder: 1, isSystem: true },
    { id: 'cat_rice', name: 'Rice', type: 'food', sortOrder: 2, isSystem: true },
    { id: 'cat_chicken', name: 'Chicken', type: 'food', sortOrder: 3, isSystem: true },
    { id: 'cat_fish', name: 'Fish', type: 'food', sortOrder: 4, isSystem: true },
    { id: 'cat_beef', name: 'Beef', type: 'food', sortOrder: 5, isSystem: true },
    { id: 'cat_pork', name: 'Pork', type: 'food', sortOrder: 6, isSystem: true },
    { id: 'cat_vegetables', name: 'Vegetables', type: 'food', sortOrder: 7, isSystem: true },
    { id: 'cat_salads', name: 'Salads', type: 'food', sortOrder: 8, isSystem: true },
    { id: 'cat_desserts', name: 'Desserts', type: 'food', sortOrder: 9, isSystem: true },
    { id: 'cat_hot_beverages', name: 'Hot Beverages', type: 'food', sortOrder: 10, isSystem: true },
    { id: 'cat_cold_beverages', name: 'Cold Beverages', type: 'food', sortOrder: 11, isSystem: true },
    { id: 'cat_plates', name: 'Plates', type: 'supplies', sortOrder: 12, isSystem: true },
    { id: 'cat_glasses', name: 'Glasses', type: 'supplies', sortOrder: 13, isSystem: true },
    { id: 'cat_tissues', name: 'Tissue Papers', type: 'supplies', sortOrder: 14, isSystem: true },
    { id: 'cat_water', name: 'Water', type: 'supplies', sortOrder: 15, isSystem: true },
    { id: 'cat_other_items', name: 'Other Items', type: 'supplies', sortOrder: 16, isSystem: true }
  ];

  const DEFAULT_SETTINGS = {
    businessName: 'Naadan Ruchikal',
    contactNumber: '',
    businessAddress: '',
    currency: 'INR',
    maxDailyOrders: null,
    maxDailyGuests: null,
    defaultCalendarView: 'month',
    lastBackupDate: null,
    lastSavedAt: null
  };

  class DatabaseService {
    constructor() {
      this.db = null;
      this._initPromise = null;
      this._writeQueue = Promise.resolve();
      this._saveListeners = new Set();
    }

    onSaveStatus(listener) {
      this._saveListeners.add(listener);
      return () => this._saveListeners.delete(listener);
    }

    _emitSaveStatus(status, extra = {}) {
      for (const fn of this._saveListeners) {
        try {
          fn({ status, ...extra });
        } catch (_) {
          // Ignore UI listener errors
        }
      }
    }

    init() {
      if (this.db) return Promise.resolve(this.db);
      if (this._initPromise) return this._initPromise;

      this._initPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('IndexedDB is not supported in this browser.'));
          return;
        }

        let request;
        try {
          request = indexedDB.open(DB_NAME, DB_VERSION);
        } catch (err) {
          this._initPromise = null;
          reject(err);
          return;
        }

        request.onupgradeneeded = (event) => {
          const db = request.result;
          const oldVersion = event.oldVersion;

          if (oldVersion < 1) {
            if (!db.objectStoreNames.contains(STORE_ORDERS)) {
              const ordersStore = db.createObjectStore(STORE_ORDERS, { keyPath: 'id' });
              ordersStore.createIndex('eventDate', 'eventDate', { unique: false });
              ordersStore.createIndex('status', 'status', { unique: false });
              ordersStore.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
            if (!db.objectStoreNames.contains(STORE_CATEGORIES)) {
              const catStore = db.createObjectStore(STORE_CATEGORIES, { keyPath: 'id' });
              catStore.createIndex('type', 'type', { unique: false });
              catStore.createIndex('sortOrder', 'sortOrder', { unique: false });
            }
            if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
              db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
            }
          }
        };

        request.onsuccess = async () => {
          this.db = request.result;
          this.db.onversionchange = () => {
            this.db.close();
            this.db = null;
          };
          try {
            await this._seedDefaultsIfEmpty();
            resolve(this.db);
          } catch (err) {
            reject(err);
          }
        };

        request.onerror = () => {
          this._initPromise = null;
          reject(request.error || new Error('Failed to open local IndexedDB database.'));
        };

        request.onblocked = () => {
          reject(new Error('Database upgrade blocked by another open tab. Please close other tabs and reload.'));
        };
      });

      return this._initPromise;
    }

    async _seedDefaultsIfEmpty() {
      const db = this.db;
      const existingCats = await this._getAllFromStore(STORE_CATEGORIES);
      const existingSettings = await this._getFromStore(STORE_SETTINGS, 'app_settings');

      const needsCategories = existingCats.length === 0;
      const needsSettings = !existingSettings;

      const existingCatIds = new Set(existingCats.map((c) => c.id));
      const missingPredefined = DEFAULT_CATEGORIES.filter((c) => !existingCatIds.has(c.id));

      if (!needsCategories && missingPredefined.length === 0 && !needsSettings) {
        return;
      }

      await new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_CATEGORIES, STORE_SETTINGS], 'readwrite');
        const catStore = tx.objectStore(STORE_CATEGORIES);
        const settingsStore = tx.objectStore(STORE_SETTINGS);

        if (needsCategories) {
          for (const cat of DEFAULT_CATEGORIES) {
            catStore.put({ ...cat });
          }
        } else if (missingPredefined.length > 0) {
          for (const cat of missingPredefined) {
            catStore.put({ ...cat });
          }
        }

        if (needsSettings) {
          settingsStore.put({
            key: 'app_settings',
            value: { ...DEFAULT_SETTINGS }
          });
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed seeding default database data.'));
        tx.onabort = () => reject(tx.error || new Error('Database seed transaction aborted.'));
      });
    }

    _enqueueWrite(task, trackIndicator = true) {
      const run = async () => {
        await this.init();
        if (trackIndicator) {
          this._emitSaveStatus('saving');
        }
        try {
          const result = await task();
          if (trackIndicator) {
            const savedAt = new Date().toISOString();
            await this._updateLastSavedTimestamp(savedAt);
            this._emitSaveStatus('saved', { savedAt });
          }
          return result;
        } catch (err) {
          if (trackIndicator) {
            this._emitSaveStatus('error', {
              message: err?.message || 'Save failed. Check device storage space.'
            });
          }
          throw err;
        }
      };

      const next = this._writeQueue.then(run, run);
      this._writeQueue = next.catch(() => {});
      return next;
    }

    async _updateLastSavedTimestamp(savedAt) {
      try {
        const rec = await this._getFromStore(STORE_SETTINGS, 'app_settings');
        const current = rec?.value ? { ...DEFAULT_SETTINGS, ...rec.value } : { ...DEFAULT_SETTINGS };
        current.lastSavedAt = savedAt;
        await this._runTx([STORE_SETTINGS], 'readwrite', (tx) => {
          tx.objectStore(STORE_SETTINGS).put({ key: 'app_settings', value: current });
        });
      } catch (_) {
        // Do not fail primary save if metadata timestamp update fails
      }
    }

    _runTx(storeNames, mode, fn) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeNames, mode);
        let result;
        try {
          result = fn(tx);
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction error.'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
      });
    }

    _getAllFromStore(storeName) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction([storeName], 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error || new Error(`Failed reading ${storeName}`));
      });
    }

    _getFromStore(storeName, key) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction([storeName], 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error(`Failed reading key ${key} from ${storeName}`));
      });
    }

    async getAllOrders() {
      await this.init();
      const list = await this._getAllFromStore(STORE_ORDERS);
      return list.sort((a, b) => {
        const d = (a.eventDate || '').localeCompare(b.eventDate || '');
        if (d !== 0) return d;
        return (a.deliveryTime || '').localeCompare(b.deliveryTime || '');
      });
    }

    async getOrderById(id) {
      await this.init();
      return this._getFromStore(STORE_ORDERS, id);
    }

    saveOrder(order) {
      return this._enqueueWrite(async () => {
        const now = new Date().toISOString();
        const normalized = this.normalizeOrder({
          ...order,
          createdAt: order.createdAt || now,
          updatedAt: now
        });
        await this._runTx([STORE_ORDERS], 'readwrite', (tx) => {
          tx.objectStore(STORE_ORDERS).put(normalized);
        });
        return normalized;
      });
    }

    normalizeOrder(raw) {
      const now = new Date().toISOString();
      const status = ['confirmed', 'tentative', 'cancelled'].includes(raw?.status)
        ? raw.status
        : 'confirmed';

      const items = Array.isArray(raw?.items)
        ? raw.items.map((item) => {
            const cooked = Boolean(item?.cooked);
            const packed = cooked && Boolean(item?.packed);
            const shipped = packed && Boolean(item?.shipped);
            return {
              id: item?.id || generateId('item'),
              categoryId: item?.categoryId || 'cat_other_items',
              description: String(item?.description ?? ''),
              quantity: Number.isFinite(Number(item?.quantity)) && Number(item?.quantity) >= 0
                ? Math.round(Number(item.quantity) * 1000) / 1000
                : 0,
              unitCost: Number.isFinite(Number(item?.unitCost)) && Number(item?.unitCost) >= 0
                ? Math.round(Number(item.unitCost) * 100) / 100
                : 0,
              productionCost: Number.isFinite(Number(item?.productionCost)) && Number(item?.productionCost) >= 0
                ? Math.round(Number(item.productionCost) * 100) / 100
                : 0,
              cooked,
              packed,
              shipped
            };
          })
        : [];

      return {
        id: raw?.id || generateId('ord'),
        customerName: String(raw?.customerName ?? '').trim(),
        contactNumber: String(raw?.contactNumber ?? '').trim(),
        altContactNumber: String(raw?.altContactNumber ?? '').trim(),
        eventName: String(raw?.eventName ?? '').trim(),
        eventDate: raw?.eventDate || toLocalISODate(),
        deliveryTime: String(raw?.deliveryTime ?? ''),
        deliveryAddress: String(raw?.deliveryAddress ?? '').trim(),
        guestCount: Number.isFinite(Number(raw?.guestCount)) && Number(raw?.guestCount) >= 0
          ? Math.round(Number(raw.guestCount))
          : 0,
        specialInstructions: String(raw?.specialInstructions ?? '').trim(),
        status,
        archived: Boolean(raw?.archived),
        items,
        createdAt: raw?.createdAt || now,
        updatedAt: raw?.updatedAt || now
      };
    }

    deleteOrder(id) {
      return this._enqueueWrite(async () => {
        await this._runTx([STORE_ORDERS], 'readwrite', (tx) => {
          tx.objectStore(STORE_ORDERS).delete(id);
        });
      });
    }

    async getAllCategories() {
      await this.init();
      const list = await this._getAllFromStore(STORE_CATEGORIES);
      return list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name));
    }

    addCategory({ name, type }) {
      return this._enqueueWrite(async () => {
        const cleanName = String(name || '').trim();
        if (!cleanName) throw new Error('Category name cannot be empty.');
        const existing = await this.getAllCategories();
        const dup = existing.find((c) => c.name.toLowerCase() === cleanName.toLowerCase());
        if (dup) throw new Error(`Category "${dup.name}" already exists.`);

        const maxOrder = existing.reduce((m, c) => Math.max(m, c.sortOrder || 0), 0);
        const newCat = {
          id: generateId('cat'),
          name: cleanName,
          type: type === 'supplies' ? 'supplies' : 'food',
          sortOrder: maxOrder + 1,
          isSystem: false
        };

        await this._runTx([STORE_CATEGORIES], 'readwrite', (tx) => {
          tx.objectStore(STORE_CATEGORIES).put(newCat);
        });
        return newCat;
      });
    }

    renameCategory(id, newName) {
      return this._enqueueWrite(async () => {
        const cleanName = String(newName || '').trim();
        if (!cleanName) throw new Error('Category name cannot be empty.');
        const cat = await this._getFromStore(STORE_CATEGORIES, id);
        if (!cat) throw new Error('Category not found.');
        if (cat.isSystem) throw new Error('Predefined categories cannot be renamed.');

        const existing = await this.getAllCategories();
        const dup = existing.find((c) => c.id !== id && c.name.toLowerCase() === cleanName.toLowerCase());
        if (dup) throw new Error(`Another category named "${dup.name}" already exists.`);

        const updated = { ...cat, name: cleanName };
        await this._runTx([STORE_CATEGORIES], 'readwrite', (tx) => {
          tx.objectStore(STORE_CATEGORIES).put(updated);
        });
        return updated;
      });
    }

    async getCategoryUsage(categoryId) {
      const orders = await this.getAllOrders();
      let orderCount = 0;
      let itemCount = 0;
      for (const order of orders) {
        const matches = (order.items || []).filter((i) => i.categoryId === categoryId);
        if (matches.length > 0) {
          orderCount += 1;
          itemCount += matches.length;
        }
      }
      return { orderCount, itemCount };
    }

    deleteCategory(id, itemAction = { mode: 'none' }) {
      return this._enqueueWrite(async () => {
        const cat = await this._getFromStore(STORE_CATEGORIES, id);
        if (!cat) throw new Error('Category not found.');
        if (cat.isSystem) throw new Error('Predefined categories cannot be deleted.');

        const orders = await this.getAllOrders();
        const affected = orders.filter((o) => (o.items || []).some((i) => i.categoryId === id));

        if (affected.length > 0 && itemAction.mode === 'none') {
          throw new Error('This category contains items in existing orders. Choose how to handle them first.');
        }
        if (itemAction.mode === 'move' && (!itemAction.targetCategoryId || itemAction.targetCategoryId === id)) {
          throw new Error('Please choose a valid target category to move items to.');
        }

        const now = new Date().toISOString();
        await this._runTx([STORE_CATEGORIES, STORE_ORDERS], 'readwrite', (tx) => {
          const ordStore = tx.objectStore(STORE_ORDERS);
          const catStore = tx.objectStore(STORE_CATEGORIES);

          for (const order of affected) {
            const updatedItems =
              itemAction.mode === 'move'
                ? order.items.map((item) =>
                    item.categoryId === id ? { ...item, categoryId: itemAction.targetCategoryId } : item
                  )
                : order.items.filter((item) => item.categoryId !== id);

            ordStore.put({
              ...order,
              items: updatedItems,
              updatedAt: now
            });
          }

          catStore.delete(id);
        });
      });
    }

    async getSettings() {
      await this.init();
      const rec = await this._getFromStore(STORE_SETTINGS, 'app_settings');
      return { ...DEFAULT_SETTINGS, ...(rec?.value || {}) };
    }

    updateSettings(partial) {
      return this._enqueueWrite(async () => {
        const current = await this.getSettings();
        const updated = {
          ...current,
          ...partial,
          businessName: String(partial.businessName ?? current.businessName ?? 'Naadan Ruchikal').trim() || 'Naadan Ruchikal',
          currency: 'INR'
        };
        await this._runTx([STORE_SETTINGS], 'readwrite', (tx) => {
          tx.objectStore(STORE_SETTINGS).put({ key: 'app_settings', value: updated });
        });
        return updated;
      });
    }

    async evaluateDateCommitments(eventDate, excludeOrderId = null, incomingGuests = 0, incomingStatus = 'confirmed') {
      const [orders, settings] = await Promise.all([this.getAllOrders(), this.getSettings()]);
      const sameDateOrders = orders.filter(
        (o) => o.eventDate === eventDate && o.id !== excludeOrderId
      );

      const confirmedOrders = sameDateOrders.filter((o) => o.status === 'confirmed');
      const tentativeOrders = sameDateOrders.filter((o) => o.status === 'tentative');
      const cancelledOrders = sameDateOrders.filter((o) => o.status === 'cancelled');
      const activeOrders = [...confirmedOrders, ...tentativeOrders];

      const confirmedGuests = confirmedOrders.reduce((s, o) => s + (Number(o.guestCount) || 0), 0);
      const tentativeGuests = tentativeOrders.reduce((s, o) => s + (Number(o.guestCount) || 0), 0);
      const activeGuests = confirmedGuests + tentativeGuests;

      const maxOrders = settings.maxDailyOrders ? Number(settings.maxDailyOrders) : null;
      const maxGuests = settings.maxDailyGuests ? Number(settings.maxDailyGuests) : null;

      const countsTowardCapacity = incomingStatus !== 'cancelled';
      const projectedOrders = activeOrders.length + (countsTowardCapacity ? 1 : 0);
      const projectedGuests = activeGuests + (countsTowardCapacity ? (Number(incomingGuests) || 0) : 0);

      const exceedsMaxOrders = Boolean(maxOrders && countsTowardCapacity && projectedOrders > maxOrders);
      const exceedsMaxGuests = Boolean(maxGuests && countsTowardCapacity && projectedGuests > maxGuests);

      return {
        eventDate,
        confirmedOrders,
        tentativeOrders,
        cancelledOrders,
        activeOrders,
        confirmedGuests,
        tentativeGuests,
        activeGuests,
        maxOrders,
        maxGuests,
        projectedOrders,
        projectedGuests,
        exceedsMaxOrders,
        exceedsMaxGuests,
        hasConflict: activeOrders.length > 0,
        hasCapacityWarning: exceedsMaxOrders || exceedsMaxGuests
      };
    }

    async exportFullBackupData() {
      await this.init();
      const [orders, categories, settings] = await Promise.all([
        this.getAllOrders(),
        this.getAllCategories(),
        this.getSettings()
      ]);

      const exportedAt = new Date().toISOString();
      await this.updateSettings({ lastBackupDate: exportedAt });

      return {
        app: 'Naadan Ruchikal Catering Order Management',
        schemaVersion: DB_VERSION,
        appVersion: APP_VERSION,
        exportedAt,
        data: {
          orders,
          categories,
          settings: { ...settings, lastBackupDate: exportedAt }
        }
      };
    }

    validateBackupPayload(parsed) {
      if (!parsed || typeof parsed !== 'object') {
        return { valid: false, error: 'Backup file is not a valid JSON object.' };
      }
      const data = parsed.data || parsed;
      if (!Array.isArray(data.orders)) {
        return { valid: false, error: 'Backup file is missing a valid "orders" list.' };
      }
      if (data.categories && !Array.isArray(data.categories)) {
        return { valid: false, error: 'Backup file has invalid "categories" format.' };
      }
      for (const o of data.orders) {
        if (!o || typeof o !== 'object' || !o.id) {
          return { valid: false, error: 'One or more order records in the backup are missing an ID.' };
        }
      }
      return {
        valid: true,
        stats: {
          orders: data.orders.length,
          categories: Array.isArray(data.categories) ? data.categories.length : 0
        }
      };
    }

    restoreFullBackupData(parsed, mode = 'merge') {
      return this._enqueueWrite(async () => {
        const check = this.validateBackupPayload(parsed);
        if (!check.valid) throw new Error(check.error);

        const payload = parsed.data || parsed;
        const incomingOrders = payload.orders.map((o) => this.normalizeOrder(o));
        const incomingCategories = Array.isArray(payload.categories) ? payload.categories : [];
        const incomingSettings = payload.settings && typeof payload.settings === 'object' ? payload.settings : null;

        if (mode === 'replace') {
          await this._runTx([STORE_ORDERS, STORE_CATEGORIES, STORE_SETTINGS], 'readwrite', (tx) => {
            const ordStore = tx.objectStore(STORE_ORDERS);
            const catStore = tx.objectStore(STORE_CATEGORIES);
            const setStore = tx.objectStore(STORE_SETTINGS);

            ordStore.clear();
            catStore.clear();

            const catMap = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, { ...c }]));
            for (const cat of incomingCategories) {
              if (cat && cat.id && cat.name) {
                catMap.set(cat.id, {
                  id: String(cat.id),
                  name: String(cat.name),
                  type: cat.type === 'supplies' ? 'supplies' : 'food',
                  sortOrder: Number(cat.sortOrder) || 50,
                  isSystem: Boolean(cat.isSystem)
                });
              }
            }
            for (const cat of catMap.values()) {
              catStore.put(cat);
            }

            for (const order of incomingOrders) {
              ordStore.put(order);
            }

            if (incomingSettings) {
              setStore.put({
                key: 'app_settings',
                value: { ...DEFAULT_SETTINGS, ...incomingSettings, currency: 'INR' }
              });
            }
          });
          return { ordersImported: incomingOrders.length, mode: 'replace' };
        }

        const existingOrders = await this.getAllOrders();
        const existingCategories = await this.getAllCategories();
        const existingOrderMap = new Map(existingOrders.map((o) => [o.id, o]));
        const existingCatIds = new Set(existingCategories.map((c) => c.id));
        const existingCatNames = new Set(existingCategories.map((c) => c.name.toLowerCase()));

        let added = 0;
        let updated = 0;

        await this._runTx([STORE_ORDERS, STORE_CATEGORIES], 'readwrite', (tx) => {
          const ordStore = tx.objectStore(STORE_ORDERS);
          const catStore = tx.objectStore(STORE_CATEGORIES);

          for (const cat of incomingCategories) {
            if (cat && cat.id && cat.name && !existingCatIds.has(cat.id) && !existingCatNames.has(cat.name.toLowerCase())) {
              catStore.put({
                id: String(cat.id),
                name: String(cat.name),
                type: cat.type === 'supplies' ? 'supplies' : 'food',
                sortOrder: Number(cat.sortOrder) || 50,
                isSystem: Boolean(cat.isSystem)
              });
              existingCatIds.add(cat.id);
              existingCatNames.add(cat.name.toLowerCase());
            }
          }

          for (const ord of incomingOrders) {
            const current = existingOrderMap.get(ord.id);
            if (!current) {
              ordStore.put(ord);
              added++;
            } else if ((ord.updatedAt || '') > (current.updatedAt || '')) {
              ordStore.put(ord);
              updated++;
            }
          }
        });

        return { ordersImported: added + updated, added, updated, mode: 'merge' };
      });
    }

    resetAllData() {
      return this._enqueueWrite(async () => {
        await this._runTx([STORE_ORDERS, STORE_CATEGORIES, STORE_SETTINGS], 'readwrite', (tx) => {
          tx.objectStore(STORE_ORDERS).clear();
          const catStore = tx.objectStore(STORE_CATEGORIES);
          catStore.clear();
          for (const cat of DEFAULT_CATEGORIES) {
            catStore.put({ ...cat });
          }
          tx.objectStore(STORE_SETTINGS).put({
            key: 'app_settings',
            value: { ...DEFAULT_SETTINGS }
          });
        });
      });
    }

    async getStorageStats() {
      const orders = await this.getAllOrders();
      const categories = await this.getAllCategories();
      let estimate = null;
      if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
        try {
          estimate = await navigator.storage.estimate();
        } catch (_) {
          estimate = null;
        }
      }
      return {
        orderCount: orders.length,
        categoryCount: categories.length,
        usageBytes: estimate?.usage ?? null,
        quotaBytes: estimate?.quota ?? null
      };
    }
  }

  NR.DEFAULT_CATEGORIES = DEFAULT_CATEGORIES;
  NR.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
  NR.db = new DatabaseService();
})(typeof window !== 'undefined' ? window : globalThis);
