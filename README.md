# Travel Allowance (TA) Management Portal

A production-ready Travel Allowance (TA) Management Web Application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Lucide React**, and **Supabase** (Auth, PostgreSQL, Storage), engineered specifically to stay well within **Supabase Free Plan egress and logging limits**.

---

## Key Features

- **CIC-Based Authentication (`/login`, `/register`, `/forgot-password`, `/reset-password`):**
  - Staff register with `CIC No.`, `Full Name`, `Place`, `Email`, `Phone No.`, `UPI ID/Number`, and `Password`.
  - Login and Forgot Password resolve `email` via `CIC No.` using a minimal `SECURITY DEFINER` RPC (`lookup_login_by_cic`), keeping `profiles` closed to anonymous `SELECT`.
- **User Dashboard (`/dashboard`, `/dashboard/new`, `/dashboard/edit/[id]`, `/dashboard/profile`):**
  - Compact INR (`₹`) KPI cards (`Total Claimed`, `Pending Verification`, `Verified Unpaid`, `Total Paid`).
  - Live total calculation (`Total = Travel Fare + Other Expenses`).
  - Client-side image auto-compression (`browser-image-compression`, max `250 KB`, `1280px` max dimension, JPEG `0.72` quality) with original vs. compressed size badges.
  - Strict edit/delete lock once an administrator sets `verification_status = 'verified'` (enforced by both PostgreSQL RLS and a `BEFORE UPDATE` trigger). Editing a `'rejected'` claim automatically resets it to `'pending'` and clears `admin_remark`.
- **Admin Console (`/admin`, `/admin/users`):**
  - Paginated verification & payout queue with status tabs (`Pending`, `Verified Unpaid`, `Paid`, `Rejected`, `All`) and search.
  - Slide-over review drawer with on-demand receipt lightbox, verification actions, dynamic NPCI **UPI QR code generator** (`qrcode.react`), payment settlement tracking, and **CSV / XLSX export**.
  - User directory to approve accounts and manage `user` / `admin` roles.

---

## Setup Instructions

### 1. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 2. Provision Database Schema, Indexes, RLS & Storage

Open the **Supabase SQL Editor** and execute the entire contents of [`supabase/schema.sql`](./supabase/schema.sql). This creates:
- `public.profiles` and `public.ta_applications` (with generated `total_amount`)
- Composite B-tree indexes for low-scan queries
- Strict RLS policies and `BEFORE UPDATE` edit-lock triggers
- Lightweight KPI aggregation RPCs (`get_user_ta_kpis`, `get_admin_ta_kpis`)
- Private storage bucket `ta-receipts` (`500 KB` limit, JPEG/PNG/WebP only) and storage RLS policies

### 3. Promote the First Admin User

1. Register your first account via `/register` (for example with CIC No. `CIC1001`).
2. Run the following SQL in the Supabase SQL Editor:

```sql
UPDATE public.profiles
SET role = 'admin', is_approved = true
WHERE upper(cic_no) = upper('CIC1001');
```

### 4. Run Locally

```bash
npm install
npm run dev
```

---

## Egress & Log Optimization Architecture

- **Zero `select('*')`:** Every page and server action explicitly projects only the exact columns required for that view.
- **SQL-Level KPI Aggregation:** Dashboard KPI cards call `get_user_ta_kpis()` / `get_admin_ta_kpis()` returning a single summary row instead of transferring full claim histories.
- **Pagination Everywhere:** User claims paginate at `15` rows/page; Admin claims and users paginate at `20` rows/page via `.range(from, to)`.
- **Lazy Drawer & Receipt Loading:** Heavy fields (`attachments`, `remarks`, `co_travellers`, `transaction_ref`, `phone_no`) are fetched only when a row drawer is opened; `createSignedUrls` is called only when the Receipt Preview lightbox is explicitly opened.
- **No Polling or Realtime:** Zero Supabase Realtime subscriptions or background `setInterval` loops; views refresh via `router.refresh()` and `revalidatePath()` after mutations.
- **Client-Side Compression & Orphan Cleanup:** Images are compressed below `250 KB` before upload and deleted from `ta-receipts` when removed during edits or claim deletion.
- **PII-Safe Logging:** Server actions use `logServerError` to log only concise error codes/messages—never emails, phone numbers, UPI IDs, or tokens.
