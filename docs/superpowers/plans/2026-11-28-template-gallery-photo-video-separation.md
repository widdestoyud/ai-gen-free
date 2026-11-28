# Studio Template Gallery Simplification & Photo/Video Template Separation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simplify the user-facing template gallery header (removing sort pills and category pills while retaining 18+ toggle and search), and separate Photo vs Video template configuration in Admin (`/admin/templates`) with 50MB configurable video preview upload, client-side first-frame WebP poster auto-extraction, hover-to-play video cards, and video mode composer application.

**Architecture:**
- **Centralized Config (`packages/core`)**: Extend `UploadConfig` in `packages/core/src/config/upload.config.ts` with a dedicated `templateVideo` configuration block (`maxSizeBytes: 50 * 1024 * 1024`, `allowedMimeTypes: ["video/mp4", "video/webm", "image/gif"]`, `allowedExtensions: [".mp4", ".webm", ".gif"]`) so the developer can adjust the video upload cap manually at any time in one place.
- **Database Schema (`prisma/schema.prisma`)**: Add two backward-compatible columns to `Template`: `mediaType String @default("image")` (`"image" | "video"`) and `videoStorageKey String?` (nullable storage key for video preview file `templates/<cuid>.mp4|webm|gif`), plus composite index `@@index([mediaType, isActive, isSpicy, sortOrder])`. `coverStorageKey` remains required on both photo and video templates (for video templates, it stores the auto-extracted first-frame WebP poster).
- **Backend API (`apps/api`)**:
  - Increase `@fastify/multipart` global `fileSize` limit in `apps/api/src/index.ts` to `Math.max(UploadConfig.limits.maxSizeBytes, UploadConfig.templateVideo.maxSizeBytes)` while keeping 5MB enforcement in customer/image upload services.
  - Extend `parseTemplateInput` and `parseAdminListQuery` in `apps/api/src/templates/parse.ts` to support `mediaType: "image" | "video"`, `videoKey: string | null`, and video abstract model IDs (`video-standard`, `video-spicy`).
  - Extend `uploadVideoAsset` and `getVideoFile` in `apps/api/src/templates/service.ts` and add `POST /admin/templates/video-assets` and `GET /customer/templates/:id/video` in `apps/api/src/routes/templates.ts` (proxying video stream via app domain, never exposing R2 URLs).
- **Frontend User Studio (`apps/web/views/app/generate`)**:
  - Remove sort pill group (`Semua`, `Trending`, `Terbaru`) and category pill row from `TemplateGallery`. Keep only the `18+` toggle switch and `SearchInput`.
  - Update `TemplateCard` so video templates (`mediaType === "video"` and `videoUrl`) display a static poster thumbnail (`coverUrl?thumb=1`) with a subtle video badge when idle, and smoothly play `<video muted loop playsInline>` on mouse hover (or first tap on touch devices).
  - Update `applyTemplate` in `use-generate-studio.ts` so clicking "Try Template" on a video template switches studio `mediaType` to `"video"` and selects the appropriate video model (`t2v`/`i2v`), prompt, aspect ratio, and reference images.
- **Frontend Admin (`apps/web/views/admin/templates`)**:
  - Add two tabs on `/admin/templates`: **"Template Foto"** (`mediaType = "image"`) and **"Template Video"** (`mediaType = "video"`). Keep internal `Category` filter and form field in Admin.
  - In `TemplateFormModal`, adapt form fields to the active/selected `mediaType`: photo templates show photo models (`t2i-*`, `i2i-*`) and `TemplateImagePicker`; video templates show video models (`video-standard`, `video-spicy`) and `TemplateVideoPicker` which accepts a single video/GIF file (up to `UploadConfig.templateVideo.maxSizeBytes`), auto-extracts frame 0 in the browser via `<video>` + `<canvas>` to WebP, uploads the poster to `/api/admin/templates/assets` and the video to `/api/admin/templates/video-assets`, and populates both `cover` and `videoKey`.

**Tech Stack:** TypeScript Strict, Prisma + PostgreSQL, Fastify (`@fastify/multipart`), Cloudflare R2 (`ObjectStorage`), Next.js 15 App Router, Mantine v7, TanStack Query, Node Test Runner (`tsx --test`).

**Spec:** User requirements from `/grill-me` session (2026-11-28) & ADR 0017 / ADR 0019.

## Global Constraints

- **Database Safety**: Connected to production remote DB (`sumobase`). Only additive, non-destructive migration (`ADD COLUMN "mediaType" TEXT NOT NULL DEFAULT 'image'`, `ADD COLUMN "videoStorageKey" TEXT`). Never run `prisma migrate reset` or drop columns/tables.
- **Zero R2 URL Exposure**: Neither `coverUrl`, `videoUrl`, nor `images[].url` on `/customer/templates` may expose `*.r2.dev` or raw storage keys. All customer media must stream through `/api/templates/:id/cover`, `/api/templates/:id/video`, and `/api/templates/images/:id/file`.
- **Configurable Video Size Limit**: Video max upload size must be read from `UploadConfig.templateVideo.maxSizeBytes` (`50 * 1024 * 1024` = 50 MB default) in `packages/core/src/config/upload.config.ts`.
- **Opaque Model IDs**: Public/customer endpoints and admin template model pickers use abstract opaque IDs only (`t2i-standard`, `t2i-spicy`, `i2i-standard`, `i2i-spicy`, `video-standard`, `video-spicy`).
- **No Inline Styles in Web**: Use CSS Modules + Mantine components in `apps/web` (exception: dynamic `--template-aspect` / `aspectRatio` layout variable already established).
- **API Mapping Dictionary**: Every new `/api/*` route must be registered in `apps/web/lib/api-mapping.ts` (`API_MAPPINGS` and `resolveBackendPath`) with unit tests in `apps/web/lib/api-mapping.test.ts`.
- **Docker Compose Local Ports**: Never commit local port remappings in `docker-compose.yml`.

## Review Focus

1. **Image Upload Limit Regression**: Raising Fastify's global multipart limit to 50MB for admin template videos must NOT allow 50MB customer reference image uploads — `processUpload` and `uploadAsset` (image) must strictly enforce `UploadConfig.limits.maxSizeBytes` (5MB).
2. **Video Template Missing `videoKey`**: Creating or updating a template with `mediaType === "video"` without a valid `videoKey` matching `^templates\/[a-z0-9]+\.(mp4|webm|gif)$` must be rejected with `400 VALIDATION_ERROR`.
3. **Orphaned Video R2 Object Cleanup**: Updating a video template with a new video or switching it to `"image"`, or deleting a video template, must include `existing.videoStorageKey` in `diffRemovedKeys` so old video files in R2 are deleted.
4. **Spicy Gate on Video Stream**: `GET /customer/templates/:id/video` must enforce authentication, `isActive: true`, and `user.spicyModeEnabled` when `template.isSpicy === true` (returning 404 when inactive/missing, 403 `A031` when spicy-locked).
5. **Hover-to-Play Cleanup & Touch Fallback**: When cursor leaves a video `TemplateCard`, the `<video>` element must pause and reset (`currentTime = 0`) so it cleanly returns to the static poster without playing in background.

---

### Task 1: Centralized Video Upload Config & Non-Destructive DB Migration

**Files:**
- Modify: `packages/core/src/config/upload.config.ts:1-38`
- Modify: `prisma/schema.prisma:438-460`
- Create: `prisma/migrations/20261128120000_add_template_media_type_and_video/migration.sql`
- Test: `apps/api/src/uploads/uploads.test.ts`

**Interfaces:**
- Produces in `@ai-gen-free/core`:
  ```ts
  UploadConfig.templateVideo = {
    maxSizeBytes: 50 * 1024 * 1024, // 50 MB — ubah nilai ini secara manual kapan saja
    allowedMimeTypes: ["video/mp4", "video/webm", "image/gif"] as const,
    allowedExtensions: [".mp4", ".webm", ".gif"] as const,
  }
  ```
- Produces in Prisma `Template` model:
  ```prisma
  mediaType       String          @default("image")
  videoStorageKey String?
  ```

- [ ] **Step 1: Write failing test in `apps/api/src/uploads/uploads.test.ts`**

Add assertion in `UploadConfig: contains all required configuration attributes`:
```ts
assert.equal(UploadConfig.templateVideo.maxSizeBytes, 50 * 1024 * 1024);
assert.deepEqual(UploadConfig.templateVideo.allowedMimeTypes, [
  "video/mp4",
  "video/webm",
  "image/gif",
]);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c pnpm --filter @ai-gen-free/api test`
Expected: FAIL with `Cannot read properties of undefined (reading 'maxSizeBytes')`

- [ ] **Step 3: Update `packages/core/src/config/upload.config.ts` and `prisma/schema.prisma`**

In `packages/core/src/config/upload.config.ts`, add `templateVideo` to `UploadConfig`:
```ts
  templateVideo: {
    // Batas ukuran file video preview template (50 MB). Ubah angka ini secara manual jika diperlukan.
    maxSizeBytes: 50 * 1024 * 1024,
    allowedMimeTypes: [
      "video/mp4",
      "video/webm",
      "image/gif",
    ] as const,
    allowedExtensions: [".mp4", ".webm", ".gif"] as const,
  },
```
In `prisma/schema.prisma`, add `mediaType String @default("image")` and `videoStorageKey String?` to `model Template` and index `@@index([mediaType, isActive, isSpicy, sortOrder])`.
Create `prisma/migrations/20261128120000_add_template_media_type_and_video/migration.sql`:
```sql
-- AlterTable
ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS "mediaType" TEXT NOT NULL DEFAULT 'image';
ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS "videoStorageKey" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Template_mediaType_isActive_isSpicy_sortOrder_idx" ON "Template"("mediaType", "isActive", "isSpicy", "sortOrder");
```

- [ ] **Step 4: Apply migration non-destructively and regenerate Prisma client**

Run: `cmd /c "pnpm --filter @ai-gen-free/db exec prisma migrate deploy --schema ../../prisma/schema.prisma && pnpm db:generate && pnpm --filter @ai-gen-free/api test"`
Expected: Migration applies cleanly without data loss, Prisma client regenerates, and tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/config/upload.config.ts prisma/schema.prisma prisma/migrations/20261128120000_add_template_media_type_and_video/migration.sql apps/api/src/uploads/uploads.test.ts
git commit -m "feat(db,core): add configurable 50MB template video limit and Template mediaType/videoStorageKey columns"
```

---

### Task 2: Backend Template Parsers for Photo & Video Separation

**Files:**
- Modify: `apps/api/src/templates/parse.ts:1-281`
- Test: `apps/api/src/templates/parse.test.ts`

**Interfaces:**
- Produces in `apps/api/src/templates/parse.ts`:
  - `TEMPLATE_VIDEO_KEY_RE = /^templates\/[a-z0-9]+\.(mp4|webm|gif)$/`
  - `TEMPLATE_PHOTO_MODEL_IDS = ["t2i-standard", "t2i-spicy", "i2i-standard", "i2i-spicy"] as const`
  - `TEMPLATE_VIDEO_MODEL_IDS = ["video-standard", "video-spicy"] as const`
  - `TEMPLATE_MODEL_IDS = [...TEMPLATE_PHOTO_MODEL_IDS, ...TEMPLATE_VIDEO_MODEL_IDS] as const`
  - `TemplateMediaType = "image" | "video"`
  - `TemplateInput`: adds `mediaType: TemplateMediaType; videoKey: string | null;`
  - `AdminListQuery`: adds `mediaType: TemplateMediaType | null;`

- [ ] **Step 1: Write failing tests in `apps/api/src/templates/parse.test.ts`**

Add tests covering:
```ts
test("TEMPLATE_VIDEO_KEY_RE matches templates/<alnum>.(mp4|webm|gif) only", () => {
  assert.equal(TEMPLATE_VIDEO_KEY_RE.test("templates/cmwx9ospvb907f84b57d68052.mp4"), true);
  assert.equal(TEMPLATE_VIDEO_KEY_RE.test("templates/cmwx9ospvb907f84b57d68052.webm"), true);
  assert.equal(TEMPLATE_VIDEO_KEY_RE.test("templates/cmwx9ospvb907f84b57d68052.gif"), true);
  assert.equal(TEMPLATE_VIDEO_KEY_RE.test("templates/cmwx9ospvb907f84b57d68052.webp"), false);
  assert.equal(TEMPLATE_VIDEO_KEY_RE.test("../templates/evil.mp4"), false);
});

test("parseTemplateInput supports mediaType video with videoKey and rejects missing/invalid videoKey", () => {
  const validVideo = parseTemplateInput({
    title: "Cyberpunk Drone Shot",
    prompt: "FPV drone flying through neon alley",
    mediaType: "video",
    modelId: "video-standard",
    aspectRatio: "16:9",
    isSpicy: false,
    isActive: true,
    sortOrder: 1,
    cover: { key: "templates/poster123.webp", width: 1280, height: 720 },
    videoKey: "templates/clip123.mp4",
    images: [],
  });
  assert.equal(validVideo.mediaType, "video");
  assert.equal(validVideo.videoKey, "templates/clip123.mp4");
  assert.equal(validVideo.modelId, "video-standard");

  // Missing videoKey when mediaType is video -> throws VALIDATION_ERROR
  assert.throws(
    () =>
      parseTemplateInput({
        title: "Broken Video",
        prompt: "prompt",
        mediaType: "video",
        aspectRatio: "16:9",
        cover: { key: "templates/poster123.webp", width: 1280, height: 720 },
        images: [],
      }),
    (err: unknown) => err instanceof AppError && err.code === ErrorCodes.VALIDATION_ERROR,
  );

  // Photo template forces videoKey to null and defaults mediaType to "image"
  const photo = parseTemplateInput({
    title: "Photo Template",
    prompt: "prompt",
    aspectRatio: "1:1",
    cover: { key: "templates/poster123.webp", width: 1024, height: 1024 },
    images: [],
  });
  assert.equal(photo.mediaType, "image");
  assert.equal(photo.videoKey, null);
});

test("parseAdminListQuery parses mediaType filter", () => {
  assert.equal(parseAdminListQuery({ mediaType: "image" }).mediaType, "image");
  assert.equal(parseAdminListQuery({ mediaType: "video" }).mediaType, "video");
  assert.equal(parseAdminListQuery({}).mediaType, null);
  assert.throws(
    () => parseAdminListQuery({ mediaType: "audio" }),
    (err: unknown) => err instanceof AppError && err.code === ErrorCodes.VALIDATION_ERROR,
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c pnpm --filter @ai-gen-free/api test`
Expected: FAIL on missing `TEMPLATE_VIDEO_KEY_RE` and `mediaType` properties.

- [ ] **Step 3: Implement parser updates in `apps/api/src/templates/parse.ts`**

- Export `TEMPLATE_VIDEO_KEY_RE`, `TEMPLATE_PHOTO_MODEL_IDS`, `TEMPLATE_VIDEO_MODEL_IDS`, `TEMPLATE_MODEL_IDS`, and `TemplateMediaType`.
- In `parseTemplateInput`:
  - Parse `mediaType`: if omitted or `"image"`, set `"image"`; if `"video"`, set `"video"`; otherwise throw `AppError(ErrorCodes.VALIDATION_ERROR, "mediaType harus image atau video")`.
  - If `mediaType === "video"`, require `videoKey` matching `TEMPLATE_VIDEO_KEY_RE`. Also validate if `modelId` is provided that it belongs to `TEMPLATE_VIDEO_MODEL_IDS`.
  - If `mediaType === "image"`, set `videoKey = null`, and validate if `modelId` is provided that it belongs to `TEMPLATE_PHOTO_MODEL_IDS`.
- In `parseAdminListQuery`:
  - Parse optional `raw.mediaType` (`"image" | "video" | null`; if `"all"` or `""` or `undefined` -> `null`; otherwise validate `"image"` or `"video"`).

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c pnpm --filter @ai-gen-free/api test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/templates/parse.ts apps/api/src/templates/parse.test.ts
git commit -m "feat(api): support photo/video mediaType and videoKey in template parsers"
```

---

### Task 3: Backend Video Asset Upload, Proxy Streaming, and Service CRUD

**Files:**
- Modify: `apps/api/src/index.ts:247-250`
- Modify: `apps/api/src/templates/service.ts:1-773`
- Modify: `apps/api/src/routes/templates.ts:1-378`
- Test: `apps/api/src/templates/service.test.ts`

**Interfaces:**
- Produces in `apps/api/src/templates/service.ts`:
  - `CustomerTemplateView`: adds `mediaType: "image" | "video"; videoUrl: string | null;`
  - `AdminTemplateView`: adds `mediaType: "image" | "video"; videoKey: string | null; videoUrl: string | null;`
  - `TemplateVideoAssetUploadResult = { key: string; url: string; contentType: string; sizeBytes: number }`
  - `service.uploadVideoAsset(input: { buffer: Buffer; contentType: string }): Promise<TemplateVideoAssetUploadResult>`
  - `service.getVideoFile(userId: string, templateId: string, storage: ObjectStorage): Promise<{ body: Uint8Array; contentType: string; storageKey: string }>`
- Produces in `apps/api/src/routes/templates.ts`:
  - `POST /admin/templates/video-assets` (multipart file upload up to `UploadConfig.templateVideo.maxSizeBytes`)
  - `GET /customer/templates/:id/video` (authenticated proxy stream with `ETag`, `Cache-Control: private, max-age=31536000, immutable`, and `Accept-Ranges: none`)

- [ ] **Step 1: Write failing tests in `apps/api/src/templates/service.test.ts`**

Add tests in `apps/api/src/templates/service.test.ts` verifying:
1. `uploadVideoAsset` validates magic bytes for MP4 (`ftyp` at offset 4), WebM (`0x1A 0x45 0xDF 0xA3`), and GIF (`GIF87a`/`GIF89a`), enforces `UploadConfig.templateVideo.maxSizeBytes`, rejects oversized/invalid buffers, and stores under `templates/<cuid>.(mp4|webm|gif)`.
2. `uploadAsset` (image) still rejects files > `UploadConfig.limits.maxSizeBytes` (5MB).
3. `adminCreate`, `adminUpdate`, and `adminDelete` persist `mediaType` and `videoStorageKey`, and delete removed `videoStorageKey` from R2 on update/delete.
4. `toCustomerView` sets `mediaType: "video"` and `videoUrl: "/api/templates/<id>/video"` when `row.mediaType === "video" && row.videoStorageKey`, and `videoUrl: null` for photo templates, never leaking storage keys.
5. `getVideoFile` streams video bytes for active templates, enforces spicy consent (`403 A031`), and throws `404` when template is inactive or has no video.
6. Unauthenticated `POST /admin/templates/video-assets` and `GET /customer/templates/tpl_1/video` return `401 A006`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c pnpm --filter @ai-gen-free/api test`
Expected: FAIL with `service.uploadVideoAsset is not a function`.

- [ ] **Step 3: Implement service methods, multipart limit, and routes**

1. In `apps/api/src/index.ts`:
   Import `UploadConfig` from `@ai-gen-free/core` and set:
   ```ts
   await app.register(multipart, {
     limits: {
       fileSize: Math.max(UploadConfig.limits.maxSizeBytes, UploadConfig.templateVideo.maxSizeBytes),
       files: 1,
     },
   });
   ```
2. In `apps/api/src/templates/service.ts`:
   - Add helper `detectVideoFormat(buf: Buffer): { ext: "mp4" | "webm" | "gif"; contentType: string } | null`:
     - GIF: bytes 0..5 == `GIF87a` or `GIF89a` -> `{ ext: "gif", contentType: "image/gif" }`
     - WebM: bytes 0..3 == `0x1a, 0x45, 0xdf, 0xa3` -> `{ ext: "webm", contentType: "video/webm" }`
     - MP4: bytes 4..7 == `ftyp` -> `{ ext: "mp4", contentType: "video/mp4" }`
   - Implement `uploadVideoAsset({ buffer, contentType })`:
     - Check `buffer.byteLength > 0 && buffer.byteLength <= UploadConfig.templateVideo.maxSizeBytes` (throw `400 VALIDATION_ERROR` with message mentioning `Math.round(UploadConfig.templateVideo.maxSizeBytes / (1024 * 1024)) MB` if exceeded).
     - Check `detectVideoFormat(buffer)` and allowed mime type.
     - Store in `storage.put({ key: "templates/<cuid>.<ext>", body: buffer, contentType: detected.contentType })`.
   - Update `toCustomerView` and `toAdminView` to include `mediaType` (`row.mediaType === "video" ? "video" : "image"`) and `videoUrl` (`row.mediaType === "video" && row.videoStorageKey ? \`/api/templates/\${row.id}/video\` : null`).
   - Update `adminList` to filter by `q.mediaType` when non-null.
   - Update `adminCreate`, `adminUpdate`, and `adminDelete` to store `mediaType: input.mediaType`, `videoStorageKey: input.videoKey`, and include `existing.videoStorageKey` (when present) in `diffRemovedKeys`.
   - Implement `getVideoFile(userId, templateId, storage)` checking `isActive`, `isSpicy`, and `videoStorageKey`.
3. In `apps/api/src/routes/templates.ts`:
   - In `PATCH /admin/templates/:id` single `isActive` toggle branch, preserve `mediaType: existing.mediaType` and `videoKey: existing.videoKey`.
   - Add `POST /admin/templates/video-assets` (admin-authenticated multipart upload calling `service.uploadVideoAsset`).
   - Add `GET /customer/templates/:id/video` (user-authenticated stream calling `service.getVideoFile(session.userId, id, deps.storage)` with `ETag: W/"tpl-vid-${id}-${file.storageKey}"` and `Cache-Control: private, max-age=31536000, immutable`).

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c pnpm --filter @ai-gen-free/api test`
Expected: PASS (all API tests pass).

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/index.ts apps/api/src/templates/service.ts apps/api/src/routes/templates.ts apps/api/src/templates/service.test.ts
git commit -m "feat(api): add template video asset upload, proxy video streaming, and mediaType CRUD"
```

---

### Task 4: Frontend API Mappings, Apply Logic, and i18n Keys

**Files:**
- Modify: `apps/web/lib/api-mapping.ts:190-220,600-630,910-935`
- Modify: `apps/web/lib/api-mapping.test.ts`
- Modify: `apps/web/lib/template-apply.ts:1-145`
- Modify: `apps/web/lib/template-apply.test.ts`
- Modify: `apps/web/hooks/use-generate-studio.ts:1324-1364`
- Modify: `apps/web/lib/i18n/dictionaries/id.json`
- Modify: `apps/web/lib/i18n/dictionaries/en.json`

**Interfaces:**
- Produces in `apps/web/lib/api-mapping.ts`:
  - `FE: "/api/templates/:id/video" -> BE: "/customer/templates/:id/video"` (`GET`)
  - `FE: "/api/admin/templates/video-assets" -> BE: "/admin/templates/video-assets"` (`POST`)
- Produces in `apps/web/lib/template-apply.ts`:
  - `CustomerTemplate`: adds `mediaType?: "image" | "video"; videoUrl?: string | null;`
  - `resolveTemplateStudioMode(template: Pick<CustomerTemplate, "mediaType">, refCount: number): { mediaType: "image" | "video"; mode: "t2i" | "i2i" | "t2v" | "i2v" }`

- [ ] **Step 1: Write failing tests in `apps/web/lib/api-mapping.test.ts` and `apps/web/lib/template-apply.test.ts`**

In `apps/web/lib/api-mapping.test.ts`:
```ts
assert.equal(resolveBackendPath("/api/templates/tpl123/video", "GET"), "/customer/templates/tpl123/video");
assert.equal(resolveBackendPath("/api/admin/templates/video-assets", "POST"), "/admin/templates/video-assets");
```
In `apps/web/lib/template-apply.test.ts`:
```ts
test("resolveTemplateStudioMode maps image and video templates with or without refs", () => {
  assert.deepEqual(resolveTemplateStudioMode({ mediaType: "image" }, 0), { mediaType: "image", mode: "t2i" });
  assert.deepEqual(resolveTemplateStudioMode({ mediaType: "image" }, 2), { mediaType: "image", mode: "i2i" });
  assert.deepEqual(resolveTemplateStudioMode({ mediaType: "video" }, 0), { mediaType: "video", mode: "t2v" });
  assert.deepEqual(resolveTemplateStudioMode({ mediaType: "video" }, 1), { mediaType: "video", mode: "i2v" });
  assert.deepEqual(resolveTemplateStudioMode({}, 0), { mediaType: "image", mode: "t2i" });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c pnpm --filter @ai-gen-free/web test`
Expected: FAIL on `/api/templates/tpl123/video` mapping and missing `resolveTemplateStudioMode`.

- [ ] **Step 3: Implement mappings, `resolveTemplateStudioMode`, `applyTemplate` video branch, and i18n keys**

1. In `apps/web/lib/api-mapping.ts`:
   - Register `/api/templates/:id/video` (`GET` -> `/customer/templates/:id/video`) and `/api/admin/templates/video-assets` (`POST` -> `/admin/templates/video-assets`, placed before `/api/admin/templates/:id`).
   - In `resolveBackendPath`, match `^\/api\/templates\/([^/]+)\/video$` and exclude `/api/admin/templates/video-assets` from `adminTemplateDetailMatch`.
2. In `apps/web/lib/template-apply.ts`:
   - Add `mediaType?: "image" | "video"` and `videoUrl?: string | null` to `CustomerTemplate`.
   - Implement `resolveTemplateStudioMode`.
3. In `apps/web/hooks/use-generate-studio.ts` (`applyTemplate`):
   - Use `const { mediaType: nextMediaType, mode: nextMode } = resolveTemplateStudioMode(t, nextRefs.length);`
   - Call `setMediaType(nextMediaType)` instead of hardcoded `"image"`.
4. In `apps/web/lib/i18n/dictionaries/id.json` and `en.json` under `admin.templates`:
   - Add keys with 100% parity:
     - `tab_photo`: `"Template Foto"` / `"Photo Templates"`
     - `tab_video`: `"Template Video"` / `"Video Templates"`
     - `add_photo_template`: `"Tambah Template Foto"` / `"Add Photo Template"`
     - `add_video_template`: `"Tambah Template Video"` / `"Add Video Template"`
     - `field_media_type`: `"Tipe Template"` / `"Template Type"`
     - `media_type_photo`: `"Foto"` / `"Photo"`
     - `media_type_video`: `"Video"` / `"Video"`
     - `field_video_preview`: `"Video Preview (MP4 / WebM / GIF)"` / `"Video Preview (MP4 / WebM / GIF)"`
     - `dropzone_video_hint`: `"Klik atau tarik file video ke sini (otomatis ekstrak thumbnail)"` / `"Click or drag a video file here (auto-extracts thumbnail)"`
     - `dropzone_video_formats`: `"MP4, WebM, atau GIF — maks. {maxMb} MB"` / `"MP4, WebM, or GIF — max {maxMb} MB"`
     - `extracting_poster`: `"Mengekstrak thumbnail & mengunggah video..."` / `"Extracting thumbnail & uploading video..."`
     - `btn_replace_video`: `"Ganti Video"` / `"Replace Video"`
     - `btn_remove_video`: `"Hapus Video"` / `"Remove Video"`
     - `error_video_required`: `"File video preview wajib diunggah untuk template video"` / `"A video preview file is required for video templates"`
     - `error_video_type`: `"Format video harus MP4, WebM, atau GIF"` / `"Video format must be MP4, WebM, or GIF"`
     - `error_video_size`: `"Ukuran video melebihi batas maksimal {maxMb} MB"` / `"Video size exceeds the {maxMb} MB maximum limit"`
     - `error_video_extract`: `"Gagal membaca atau mengekstrak frame dari file video"` / `"Failed to read or extract a frame from the video file"`

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c pnpm --filter @ai-gen-free/web test`
Expected: PASS (including i18n parity checks).

- [ ] **Step 5: Commit**

```bash
git add apps/web/lib/api-mapping.ts apps/web/lib/api-mapping.test.ts apps/web/lib/template-apply.ts apps/web/lib/template-apply.test.ts apps/web/hooks/use-generate-studio.ts apps/web/lib/i18n/dictionaries/id.json apps/web/lib/i18n/dictionaries/en.json
git commit -m "feat(web): add template video api mappings, studio video apply mode, and i18n keys"
```

---

### Task 5: Simplify User Template Gallery Header & Add Hover-to-Play Video Card

**Files:**
- Modify: `apps/web/hooks/use-template-gallery.ts:1-210`
- Modify: `apps/web/views/app/generate/components/template-gallery.tsx:1-270`
- Modify: `apps/web/views/app/generate/components/template-gallery.module.css:1-250`
- Modify: `apps/web/views/app/generate/components/template-card.tsx:1-98`
- Modify: `apps/web/views/app/generate/components/template-card.module.css:1-212`
- Modify: `apps/web/views/app/generate/components/generate-studio.tsx:320-355`

**Interfaces:**
- `TemplateGalleryProps`: removes `categories`, `category`, `onCategoryChange`, `sort`, `onSortChange`. Retains `items`, `query`, `onQueryChange`, `adultOn`, `onAdultToggle`, `adultDisabled`, pagination props, and `onTryTemplate`.
- `TemplateCard`: renders static poster `<img src={coverSrc} />` at all times; if `template.mediaType === "video" && template.videoUrl`, renders a small video indicator badge in the top-left corner and overlays a `<video ref={videoRef} src={template.videoUrl} poster={coverSrc} muted loop playsInline preload="metadata" />` that plays on pointer hover (or when `revealed === true` on touch devices) and pauses + resets `currentTime = 0` on pointer leave.

- [ ] **Step 1: Simplify `use-template-gallery.ts` and `template-gallery.tsx`**

1. In `apps/web/hooks/use-template-gallery.ts`:
   - Remove `categoriesQuery` so the frontend no longer makes an unnecessary `/api/templates/categories` request on mount.
2. In `apps/web/views/app/generate/components/template-gallery.tsx`:
   - Remove the sort pill group (`Semua`, `Trending`, `Terbaru`) and the category pill row.
   - Keep only the `18+` toggle switch (`adultSwitchPill`) and the search input (`TextInput`) inside `.controlsRow`.
3. In `apps/web/views/app/generate/components/generate-studio.tsx`:
   - Update `<TemplateGallery />` invocation to drop the removed category/sort props.

- [ ] **Step 2: Implement hover-to-play video preview in `template-card.tsx` and `template-card.module.css`**

In `apps/web/views/app/generate/components/template-card.tsx`:
- Detect `const isVideo = template.mediaType === "video" && Boolean(template.videoUrl);`
- Add `const [isHovering, setIsHovering] = useState(false);` and `const videoRef = useRef<HTMLVideoElement | null>(null);`
- When `isVideo` is true and (`isHovering` or `revealed`): call `videoRef.current?.play().catch(() => {})`.
- When neither `isHovering` nor `revealed`: call `videoRef.current?.pause()` and set `videoRef.current.currentTime = 0`.
- Render a subtle top-left video badge (`<span className={classes.videoBadge}><VideoIcon size={12} /></span>`) on video cards so users can tell at a glance which templates are video templates while idle.

- [ ] **Step 3: Run web tests**

Run: `cmd /c pnpm --filter @ai-gen-free/web test`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add apps/web/hooks/use-template-gallery.ts apps/web/views/app/generate/components/template-gallery.tsx apps/web/views/app/generate/components/template-gallery.module.css apps/web/views/app/generate/components/template-card.tsx apps/web/views/app/generate/components/template-card.module.css apps/web/views/app/generate/components/generate-studio.tsx
git commit -m "feat(web): remove sort/category pills from user gallery and add hover-to-play video template card"
```

---

### Task 6: Admin Photo & Video Tabs + Client-Side Auto-Thumbnail Video Picker

**Files:**
- Modify: `apps/web/views/admin/templates/types.ts:1-90`
- Create: `apps/web/views/admin/templates/components/template-video-picker.tsx`
- Modify: `apps/web/views/admin/templates/components/template-form-modal.tsx:1-410`
- Modify: `apps/web/views/admin/templates/components/templates-table.tsx:1-529`
- Modify: `apps/web/views/admin/templates/admin-templates-view.tsx:1-278`
- Modify: `apps/web/app/admin/templates/page.tsx:1-124`

**Interfaces:**
- Produces in `apps/web/views/admin/templates/types.ts`:
  - `TemplateMediaType = "image" | "video"`
  - `TEMPLATE_PHOTO_MODEL_IDS = ["t2i-standard", "t2i-spicy", "i2i-standard", "i2i-spicy"] as const`
  - `TEMPLATE_VIDEO_MODEL_IDS = ["video-standard", "video-spicy"] as const`
  - `TemplateVideoSelection = { videoKey: string; videoUrl: string; cover: TemplateAssetValue }`
  - `AdminTemplate`: adds `mediaType: TemplateMediaType; videoKey: string | null; videoUrl: string | null;`
  - `AdminTemplatesSearchParams`: adds `mediaType?: string;`
  - `TemplateFormPayload`: adds `mediaType: TemplateMediaType; videoKey: string | null;`

- [ ] **Step 1: Update `apps/web/views/admin/templates/types.ts` and `apps/web/app/admin/templates/page.tsx`**

- Import `UploadConfig` from `@ai-gen-free/core` in `types.ts` and export `MAX_TEMPLATE_VIDEO_BYTES = UploadConfig.templateVideo.maxSizeBytes` and `MAX_TEMPLATE_VIDEO_MB = Math.round(UploadConfig.templateVideo.maxSizeBytes / (1024 * 1024))`.
- In `apps/web/app/admin/templates/page.tsx`: forward `params?.mediaType` (defaulting to `"image"` when not specified so the first tab "Template Foto" is active by default) in `buildTemplatesQuery`.

- [ ] **Step 2: Create `apps/web/views/admin/templates/components/template-video-picker.tsx`**

Implement `TemplateVideoPicker`:
- Accepts a single file (`video/mp4`, `video/webm`, `image/gif`) up to `MAX_TEMPLATE_VIDEO_BYTES`.
- Client-side frame extraction helper `extractPosterFromVideoFile(file: File): Promise<Blob>`:
  - If `file.type === "image/gif"`, sends the GIF directly to `/api/admin/templates/assets` (which uses Sharp to convert the first frame into a WebP cover).
  - If `video/mp4` or `video/webm`, loads the file into an offscreen `<video muted playsInline preload="auto">` via `URL.createObjectURL(file)`, seeks to `min(0.1, duration / 2)` on `loadeddata`, draws the video frame onto a `<canvas width={video.videoWidth} height={video.videoHeight}>`, exports `canvas.toBlob(..., "image/webp", 0.88)`, and revokes the object URL.
- Uploads the poster blob to `POST /api/admin/templates/assets` (receiving `cover: { key, url, width, height }`) and the video file to `POST /api/admin/templates/video-assets` (receiving `{ key: videoKey, url: videoUrl }`) in parallel via `Promise.all`.
- Renders a preview card showing the extracted poster + hoverable `<video>` preview, resolution badge (`width × height px`), storage key, and Replace/Remove buttons.

- [ ] **Step 3: Update `TemplateFormModal`, `TemplatesTable`, and `AdminTemplatesView`**

1. In `AdminTemplatesView` (`apps/web/views/admin/templates/admin-templates-view.tsx`):
   - Add Mantine `<Tabs value={activeMediaType} onChange={(val) => navigateQuery({ mediaType: val === "video" ? "video" : "image", page: 1 })}>` at the top with two tabs:
     - **Template Foto** (`value="image"`)
     - **Template Video** (`value="video"`)
   - Pass `activeMediaType` to `TemplatesTable` and `TemplateFormModal`.
2. In `TemplatesTable`:
   - Change the primary create button label dynamically based on `activeMediaType`: `t("templates.add_photo_template")` vs `t("templates.add_video_template")`.
   - Keep the internal `Category` filter dropdown in Admin.
3. In `TemplateFormModal`:
   - Initialize `mediaType` from `template?.mediaType ?? defaultMediaType`.
   - Allow switching `mediaType` via `SegmentedControl` (`Foto` | `Video`) when creating a new template.
   - Filter model dropdown options based on `mediaType`: `TEMPLATE_PHOTO_MODEL_IDS` for `"image"` and `TEMPLATE_VIDEO_MODEL_IDS` for `"video"`.
   - When `mediaType === "image"`, render `<TemplateImagePicker />` for Cover.
   - When `mediaType === "video"`, render `<TemplateVideoPicker />` which populates both `cover` (auto-extracted WebP poster) and `videoKey`.
   - Keep reference images section (`references`, max 4 with `@alias`) enabled for both Photo and Video templates (supporting I2V / starting frame references).

- [ ] **Step 4: Run web and api test suites**

Run: `cmd /c "pnpm --filter @ai-gen-free/web test && pnpm --filter @ai-gen-free/api test"`
Expected: PASS (100% tests green).

- [ ] **Step 5: Commit**

```bash
git add apps/web/views/admin/templates/types.ts apps/web/views/admin/templates/components/template-video-picker.tsx apps/web/views/admin/templates/components/template-form-modal.tsx apps/web/views/admin/templates/components/templates-table.tsx apps/web/views/admin/templates/admin-templates-view.tsx apps/web/app/admin/templates/page.tsx
git commit -m "feat(web): separate photo and video template tabs and config in admin with auto-poster extraction"
```

---

### Task 7: Docker Rebuild & End-to-End Verification

**Files:**
- Modify: `docs/architecture.md` (document `/customer/templates/:id/cover` and `/customer/templates/:id/video` proxy endpoints and `UploadConfig.templateVideo`)

- [ ] **Step 1: Update architecture documentation**

Add a brief note in `docs/architecture.md` under Template Gallery documenting `mediaType` (`image` | `video`), `videoStorageKey`, internal proxy routes (`/api/templates/:id/cover`, `/api/templates/:id/video`), and `UploadConfig.templateVideo.maxSizeBytes`.

- [ ] **Step 2: Rebuild and restart Docker containers (`api` and `web`)**

Run: `docker compose up -d --build api web`
Expected: Both `ai-gen-free-api-1` and `ai-gen-free-web-1` build cleanly and reach `Started` / `healthy` state.

- [ ] **Step 3: Verify endpoints & commit documentation**

Run: `cmd /c "curl -i http://localhost:4001/api/health && pnpm --filter @ai-gen-free/web test && pnpm --filter @ai-gen-free/api test"`
Expected: `200 OK` on health check, all unit tests PASS, `docker-compose.yml` remains unstaged.

```bash
git add docs/architecture.md docs/superpowers/plans/2026-11-28-template-gallery-photo-video-separation.md
git commit -m "docs: update architecture and plan for photo/video template separation"
```
