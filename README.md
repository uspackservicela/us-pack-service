# US Pack Service — Your Storefront (v2)

This is the whole website. Plain files, no build step, nothing connected to
anyone else's app. You own every piece: the files, the database, the hosting.

v2 matches the full structure of the reference shop: slim top bar with a
profile/account page, product search, category tiles with item counts,
Fresh Drops (last 72h), Trending, Favorites, a working CART with Quick Order
(the order opens as a prewritten text to your number), an in-town
appointment booking form (also lands as a prewritten text), an FAQ page,
an About page, a stats row you control, and customer STORIES/REVIEWS —
customers submit them on the site, they stay hidden until YOU approve
them in the admin page. Bottom tab bar: Shop / Cart / Message.

## What's in the folder

- `index.html` — the storefront (age gate, menu, contact)
- `admin.html` — your owner page for adding items (same site, `/admin.html`)
- `style.css`, `app.js`, `admin.js` — the look and the logic
- `config.js` — the ONE file you edit: your Supabase URL + public key go here
- `supabase-setup.sql` — paste this into Supabase once to create everything
- `logo.png` — your stacked panda logo (no cigar)

## Setup — all doable from your phone browser

### 1. Supabase (your database — free)
1. Go to supabase.com, sign up, create a **New Project** (any name, set a
   database password and keep it somewhere safe).
2. In the project: **SQL Editor → New query** → paste ALL of
   `supabase-setup.sql` → **Run**. (This creates the tables, your 7
   categories, the photo bucket, and the access rules.)
3. **Authentication → Users → Add user**: create YOUR login (your email +
   a password). This is the only account that can edit the site.
4. **Project Settings → API**: copy the **Project URL** and the
   **anon public** key.

### 2. Put your keys in the site
Open `config.js` and replace the two PASTE lines with your URL and anon key.
(The anon key is safe to be public — the access rules in the SQL are what
protect you. Never share the "service_role" key anywhere.)

### 3. Put the files online (free)
Easiest phone-friendly route:
1. Create a free GitHub account, make a **new repository**, and upload every
   file in this folder (keep `logo.png` inside an `assets` folder).
2. Create a free **Cloudflare Pages** (or Netlify / Vercel) account →
   "Connect to Git" → pick the repository → framework preset: **None** →
   Deploy. No build command, output folder is the root.
3. You get a free address like `us-pack-service.pages.dev`. Your site is live.

### 4. Run your shop
- Visit `your-address/admin.html`, log in with the user from step 1.3.
- Add items, upload photos, set your **phone number** and the **prewritten
  text message** under Site Details. The TEXT US button appears on the
  storefront as soon as a number is saved.
- The storefront updates the moment you save — no redeploying, ever.
  (Only changes to the FILES themselves need a re-upload to GitHub, and the
  host redeploys automatically when you do.)

### 5. Your domain (when you're ready)
Buy the domain (uspackservice.com was open on Dec 25, 2026), then in your
host's dashboard: **Custom domains → Add** → follow the two DNS records it
gives you at your registrar. ~10 minutes, and the free address keeps working
as a backup.

## Notes
- The storefront starts EMPTY on purpose. Nothing shows until you add it.
- To change the logo, replace `logo.png` with another file of the
  same name.
