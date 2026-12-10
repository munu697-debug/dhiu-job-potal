# Backblaze B2 File Storage & Future Cloudflare R2 Guide

DHIU Career Connect uses **Backblaze B2 Cloud Storage** (via its S3-Compatible API) as the active private file storage provider through a provider-independent storage layer in `supabase/functions/_shared/storage/`.

---

## 1. Backblaze B2 Account Setup & Bucket Creation

1. Sign in to [Backblaze B2](https://www.backblaze.com/cloud-storage) and open **B2 Cloud Storage → Buckets**.
2. Click **Create a Bucket**:
   - **Bucket Unique Name:** e.g. `dhiu-career-documents`
   - **Files in Bucket are:** **Private** *(mandatory — never set Public)*
   - **Default Encryption:** Enabled (SSE-B2)
3. Note the **Endpoint** shown on the bucket card (e.g. `https://s3.us-west-004.backblazeb2.com`) and the **Region** (e.g. `us-west-004`).
4. Configure **CORS Rules** on the bucket so browser `PUT` uploads from your frontend origin work:
   - Allowed Origins: `http://localhost:5173`, `https://your-production-domain.com`
   - Allowed Operations: `s3_put`, `s3_get`, `s3_head`
   - Allowed Headers: `content-type`

---

## 2. Application Key Generation

1. Go to **App Keys → Add a New Application Key**.
2. Name the key (e.g. `dhiu-career-connect-prod`).
3. **Allow access to Bucket(s):** Select only `dhiu-career-documents`.
4. **Type of Access:** Read and Write.
5. Copy the **keyID** (`BACKBLAZE_KEY_ID`) and **applicationKey** (`BACKBLAZE_APPLICATION_KEY`) immediately.

---

## 3. Environment Variable Configuration

Set these **server-side** secrets in Supabase Edge Functions (never expose them in `.env` with `VITE_` or in frontend code):

```env
STORAGE_PROVIDER=backblaze
BACKBLAZE_KEY_ID=your_b2_key_id
BACKBLAZE_APPLICATION_KEY=your_b2_application_key
BACKBLAZE_BUCKET_NAME=dhiu-career-documents
BACKBLAZE_ENDPOINT_URL=https://s3.us-west-004.backblazeb2.com
BACKBLAZE_REGION=us-west-004
```

---

## 4. Local Development & Production Deployment

- **Database migration:** Run `supabase/migrations/20261210102000_storage_provider_b2.sql` in **Supabase Dashboard → SQL Editor** so `public.documents` includes `storage_provider`.
- **Deploy Edge Functions & Secrets:**
  ```powershell
  pnpm dlx supabase secrets set `
    STORAGE_PROVIDER="backblaze" `
    BACKBLAZE_KEY_ID="<key-id>" `
    BACKBLAZE_APPLICATION_KEY="<app-key>" `
    BACKBLAZE_BUCKET_NAME="<bucket-name>" `
    BACKBLAZE_ENDPOINT_URL="https://s3.us-west-004.backblazeb2.com" `
    BACKBLAZE_REGION="us-west-004"

  pnpm dlx supabase functions deploy upload-document
  pnpm dlx supabase functions deploy download-document
  ```

---

## 5. Upload & Download Architecture

- `supabase/functions/_shared/storage/base.ts`: `StorageProvider` interface.
- `supabase/functions/_shared/storage/providers/backblaze.ts`: Backblaze B2 S3-compatible provider (`createPresignedUploadUrl`, `createPresignedDownloadUrl`, `uploadFile`, `downloadFile`, `deleteFile`, `fileExists`, `getFileMetadata`).
- `supabase/functions/_shared/storage/providers/cloudflare_r2.ts`: Documented inactive placeholder for future R2 switching.
- `supabase/functions/_shared/storage/factory.ts`: Selects active provider from `STORAGE_PROVIDER`.
- `supabase/functions/_shared/storage/services.ts`: `StorageService` + validation (MIME types, extensions, 9 MB max size, safe object keys).

**Flow:**
1. Frontend calls `upload-document` Edge Function -> validates auth, MIME type, extension, and size (<= 9 MB) -> saves metadata (`object_key`, `storage_provider = 'backblaze'`) in `public.documents` -> returns a 180-second signed `PUT` URL.
2. Frontend uploads the file directly to Backblaze B2 and confirms `upload_status = 'uploaded'`.
3. Downloads call `download-document` -> verifies owner, admin, or owning institution (via `application_documents`) -> returns a 60-second signed `GET` URL.

---

## 6. Real Backblaze B2 Upload Test

1. Set the `BACKBLAZE_*` secrets and deploy `upload-document` & `download-document`.
2. Sign in as a verified Hudawi/Student, open `/hudawi/cv` (or `/pg/documents`), and upload a PDF under 9 MB.
3. Confirm the file appears in Backblaze B2 under `users/<user-id>/<uuid>-<filename>.pdf` and opens via **View / Download**.
4. Test negative cases: try uploading a > 9 MB file or `.exe` (rejected), and verify another user cannot download the document ID.

---

## 7. Future Switch & Migration to Cloudflare R2

1. Implement `CloudflareR2Provider` in `supabase/functions/_shared/storage/providers/cloudflare_r2.ts` using `R2_*` env vars.
2. Run a controlled migration script that:
   - Lists all rows in `public.documents` where `storage_provider = 'backblaze'`.
   - Copies each `object_key` from Backblaze B2 to Cloudflare R2 and verifies checksum/size (`fileExists` + `getFileMetadata`).
   - Updates `storage_provider = 'cloudflare_r2'` for verified objects.
3. Once 100% of objects are copied and verified, switch `STORAGE_PROVIDER=cloudflare_r2` in Supabase Edge Function secrets without changing frontend or business logic.
