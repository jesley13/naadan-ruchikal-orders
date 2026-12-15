# Naadan Ruchikal – Catering Order Management PWA

A complete, mobile-first, offline-ready Progressive Web Application (PWA) built for **Naadan Ruchikal** to manage catering orders, food and supply items, kitchen cooking/packing/dispatch tracking, booking calendar with conflict & capacity warnings, Indian Rupee (₹) calculations, printable order sheets, and local device backups.

---

## Architecture & Data Privacy

- **100% Local Storage (IndexedDB):** All orders, items, categories, and business settings are stored locally on your phone inside IndexedDB (`naadan_ruchikal_db`).
- **No Cloud / No Login:** Designed for a single operator on one mobile phone. No Supabase, no Firebase, no external APIs, and no login required.
- **Offline First:** Uses a Service Worker (`service-worker.js`) with relative paths so all features work without internet connectivity after first load and work cleanly under GitHub Pages project URLs.
- **Safe Updates:** Updating the application shell via GitHub Pages updates cached files only and **never** clears or overwrites IndexedDB order data.

---

## Project Structure

```text
naadan-ruchikal/
├── index.html
├── manifest.json
├── service-worker.js
├── README.md
├── assets/
│   ├── naadan-ruchikal-logo.webp
│   └── icons/
│       ├── icon-192.png
│       ├── icon-512.png
│       ├── icon-maskable-512.png
│       └── apple-touch-icon.png
├── css/
│   └── styles.css
└── js/
    ├── app.js
    ├── database.js
    ├── utils.js
    ├── dashboard.js
    ├── orders.js
    ├── calendar.js
    ├── kitchen.js
    ├── backup.js
    └── settings.js
```

---

## Daily Operating Guide

1. **Dashboard:** View booking counts, food prep totals (Total, Cooked, Pending Cooking, Packed, Pending Packing, Shipped, Pending Dispatch), separate supplies counts (Plates, Glasses, Tissue Papers, Water, Other), financial totals in ₹, and the next 5 upcoming bookings. Filter by Today, This Week, This Month, Custom Range, or All Orders.
2. **Create / Edit Order (`+ New Order`):**
   - Enter customer details, event details, and booking status (**Confirmed** by default, or **Tentative** / **Cancelled**).
   - Automatic **Booking Conflict Warning** alerts you if other bookings already exist on that date, and **Daily Capacity Warning** alerts you if configured daily order or guest limits are exceeded.
   - Expand any of the 11 Food categories or 5 Supplies categories (or add custom categories) and tap **+ Add Item**.
   - Quantities allow decimals; Unit Cost allows `0`. Totals update automatically.
   - Operational checkboxes enforce **Cooked → Packed → Shipped**. Unchecking an earlier stage resets later stages.
   - Every change saves immediately to IndexedDB (`Saving...` → `Saved`).
3. **Calendar:** Switch between **Month**, **Week**, and **Agenda** views. Tap any date to review existing bookings and tap **+ Add Order for This Date** to pre-fill the new order form.
4. **Kitchen & Packing:** Use **Cooking**, **Packing**, and **Dispatch** tabs to mark items Cooked, Packed, or Shipped across all active orders without opening each order individually.
5. **Printing / PDF:** Inside any order, tap **Print / PDF** to print or save either:
   - **Customer Order Summary** (with prices and totals)
   - **Kitchen & Packing Sheet** (checklist without prices by default)
6. **Backup & Restore (Important):**
   - Open **Settings → Backup & Restore**.
   - Regularly tap **Export Full Backup (JSON)** (or **Share Backup File**) to save a copy externally (Google Drive, phone Files, etc.).
   - Use **Restore from Backup (JSON)** to merge or replace records, or **Export / Import CSV**.
   - **Warning:** Clearing browser/site data on the phone or losing the phone will delete local IndexedDB data if no external backup exists.

---

## Deploying to GitHub Pages

### 1. Create a GitHub Repository
1. Sign in to [GitHub](https://github.com) and click **New repository**.
2. Name it, for example, `naadan-ruchikal-orders`.
3. Set visibility to **Public** (free GitHub Pages supports Public repositories) and click **Create repository**.

### 2. Upload the Application Files
Using Git from this project folder:
```bash
git init
git add index.html manifest.json service-worker.js README.md assets css js
git commit -m "Initial Naadan Ruchikal Catering PWA"
git branch -M main
git remote add origin https://github.com/<your-username>/naadan-ruchikal-orders.git
git push -u origin main
```
*(Or upload all files and folders `assets/`, `css/`, `js/`, `index.html`, `manifest.json`, `service-worker.js` directly via GitHub's **Add file → Upload files** interface, preserving folder structure.)*

### 3. Enable GitHub Pages
1. Open your repository on GitHub and go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
3. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
4. Wait 1–2 minutes for the live URL to appear:
   `https://<your-username>.github.io/naadan-ruchikal-orders/`

### 4. Access & Install on Your Mobile Phone

#### Android (Google Chrome)
1. Open `https://<your-username>.github.io/naadan-ruchikal-orders/` in Chrome.
2. Tap the **⋮** menu at the top right.
3. Tap **Install app** (or **Add to Home screen**) and confirm.
4. Open **Naadan Ruchikal** from your home screen. It runs in standalone app mode and works offline.

#### iPhone / iPad (Apple Safari)
1. Open `https://<your-username>.github.io/naadan-ruchikal-orders/` in Safari.
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**, then tap **Add**.
4. Open **Naadan Ruchikal** from your home screen.

### 5. Updating the Application in the Future
1. Make your code changes locally.
2. Increment `CACHE_VERSION` inside `service-worker.js` (for example, `'v1.0.0'` → `'v1.0.1'`) and `APP_VERSION` in `js/utils.js`.
3. Push the updated files to GitHub (`git add . && git commit -m "Update app" && git push`).
4. When you open the app online on your phone, an **"Update Now"** banner will appear. Tap it to refresh the app shell. Your existing orders in IndexedDB remain completely untouched.
