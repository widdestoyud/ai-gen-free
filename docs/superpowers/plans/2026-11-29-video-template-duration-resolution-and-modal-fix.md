# Video Template Duration, Resolution & Admin Modal Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the Admin Modal video preview hover overflow bug, add canonical video duration (`6s`, `10s`, `15s`) and resolution (`480p`, `720p`, `1080p`) configuration to video templates in `/admin/templates?mediaType=video`, display their badges in the admin table, and automatically apply duration and resolution to `/app/generate` when a user selects a video template.

**Architecture:** Fixes the CSS containment bug in `TemplateVideoPicker` by removing the absolute-positioned hover `<video>` element in the admin modal and rendering only the extracted static poster image inside a `position: relative` thumbnail wrapper. Extends `Template` in PostgreSQL with nullable `videoDuration` and `videoResolution` columns via a non-destructive migration, validates canonical studio values (`6s|10s|15s`, `480p|720p|1080p`) in `apps/api/src/templates/parse.ts`, exposes them through `toCustomerView`/`toAdminView`, adds Mantine controls and table badges in `apps/web/views/admin/templates/`, and updates `applyTemplate` in `use-generate-studio.ts` to sync studio duration and resolution state.

**Tech Stack:** TypeScript, Prisma + PostgreSQL, Fastify (`apps/api`), Next.js 15 App Router + Mantine UI (`apps/web`), Node.js native test runner (`tsx --test`).

**Spec:** `docs/adr/0019-template-gallery.md` & `docs/superpowers/plans/2026-11-28-template-gallery-photo-video-separation.md`

## Global Constraints

- **Database Safety:** NEVER run `prisma migrate reset`, `prisma db push --force-reset`, or drop tables against the remote PostgreSQL (`sumobase`). Apply only additive `ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS` migrations.
- **No Inline Styles in Web (`AGENTS.md` / ADR 0011):** `style={{ ... }}` is strictly forbidden in `apps/web`. All styling must use Mantine props or CSS Modules.
- **i18n Parity:** Every key added to `apps/web/messages/id.json` must have an exact counterpart in `apps/web/messages/en.json` (`lib/i18n/phase6.test.ts` enforces 100% parity).
- **Local Docker Override Protection:** NEVER commit `docker-compose.yml` (preserves local port bindings 3001, 4001, 6381).
- **Canonical Video Values:** Duration must be one of `"6s" | "10s" | "15s"` (default `"6s"` for video templates, `null` for photo templates). Resolution must be one of `"480p" | "720p" | "1080p"` (default `"480p"` for video templates, `null` for photo templates).

## Review Focus

1. **Admin modal unusable after video upload:** `<video>` with inline `position: absolute; inset: 0` inside an unpositioned `.previewThumbWrap` stretched across the entire Mantine `Modal`, turning opaque on mouse hover and blocking all form inputs. Removing `<video>` from the admin modal preview and adding `position: relative` to `.previewThumbWrap` permanently prevents overlay escape.
2. **Photo templates accidentally carrying video duration/resolution:** If an admin switches `mediaType` from `"video"` to `"image"` or submits a photo payload with `videoDuration`/`videoResolution`, `parseTemplateInput` must coerce both fields to `null`.
3. **Legacy video templates with null duration/resolution in DB:** Existing video rows created before this migration will have `videoDuration = null` and `videoResolution = null`. Both `toCustomerView` and `resolveTemplateVideoConfig` must fall back cleanly to `"6s"` and `"480p"`.
4. **Invalid duration/resolution values sent to Admin API:** `parseTemplateInput` must reject unknown strings (e.g. `"5s"`, `"4k"`) on video templates with `AppError(ErrorCodes.VALIDATION_ERROR)`.
5. **Estimated Sparks cost out of sync after applying video template:** When `applyTemplate` updates `videoDuration` and `videoResolution` in `useGenerateStudio`, `estimatedCost` (`useMemo` keyed on `[mediaType, videoDuration, videoResolution, selected]`) must immediately reflect the template's duration and resolution tier.

---

### Task 1 (Priority 1 - P0 Bug Fix): Fix Admin Modal Video Preview Overflow & Remove Inline Styles

**Files:**
- Modify: `apps/web/views/admin/templates/components/template-image-picker.module.css:98-114`
- Modify: `apps/web/views/admin/templates/components/template-video-picker.tsx:118-127,290-335`

**Interfaces:**
- Consumes: `TemplateVideoPickerProps` in `apps/web/views/admin/templates/components/template-video-picker.tsx`
- Produces: Static poster preview inside `.previewThumbWrap` (`position: relative`, `60x80px`) with zero `<video>` hover overlay and zero inline `style={{ ... }}`.

- [ ] **Step 1: Add `position: relative` to `.previewThumbWrap` in `apps/web/views/admin/templates/components/template-image-picker.module.css`**

```css
.previewThumbWrap {
  position: relative;
  width: 60px;
  height: 80px;
  border-radius: var(--mantine-radius-sm);
  overflow: hidden;
  border: 1px solid var(--mantine-color-default-border);
  background-color: var(--mantine-color-dark-8);
  flex-shrink: 0;
}
```

- [ ] **Step 2: Replace the hover `<video>` in `apps/web/views/admin/templates/components/template-video-picker.tsx` with a static poster `<img className={classes.previewImg} />`**

Remove `previewVideoRef` and the `<video>` element (lines 120, 292–332) so `.previewThumbWrap` only renders:

```tsx
            <div className={classes.previewThumbWrap}>
              <img
                src={cover.url}
                alt={label}
                className={classes.previewImg}
              />
            </div>
```

- [ ] **Step 3: Verify no inline styles remain in `template-video-picker.tsx` and run web tests**

Run: `cmd /c "pnpm --filter @ai-gen-free/web test"`
Expected: PASS (60 tests)

- [ ] **Step 4: Commit**

```bash
cmd /c 'git add apps/web/views/admin/templates/components/template-image-picker.module.css apps/web/views/admin/templates/components/template-video-picker.tsx & git commit -m "fix(web): remove hover video overlay in admin modal picker to prevent modal takeover"'
```

---

### Task 2 (Priority 2 - P1 Database): Add `videoDuration` & `videoResolution` Columns to `Template`

**Files:**
- Modify: `prisma/schema.prisma:438-462`
- Create: `prisma/migrations/20261129101500_add_template_video_duration_resolution/migration.sql`

**Interfaces:**
- Consumes: `model Template` in `prisma/schema.prisma`
- Produces: Nullable `videoDuration String?` and `videoResolution String?` columns on `Template` in Prisma Client and remote PostgreSQL.

- [ ] **Step 1: Update `model Template` in `prisma/schema.prisma`**

Add `videoDuration` and `videoResolution` after `videoStorageKey`:

```prisma
  mediaType       String          @default("image")
  videoStorageKey String?
  videoDuration   String?
  videoResolution String?
  aspectRatio     String          @default("1:1")
```

- [ ] **Step 2: Create non-destructive SQL migration `prisma/migrations/20261129101500_add_template_video_duration_resolution/migration.sql`**

```sql
-- AlterTable
ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS "videoDuration" TEXT;
ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS "videoResolution" TEXT;
```

- [ ] **Step 3: Deploy migration to remote PostgreSQL and regenerate Prisma client**

Run: `cmd /c "npx prisma migrate deploy --schema prisma/schema.prisma && pnpm db:generate"`
Expected: `All migrations have been successfully applied.` and `Generated Prisma Client`

- [ ] **Step 4: Commit schema update**

```bash
cmd /c 'git add prisma/schema.prisma & git commit -m "feat(db): add videoDuration and videoResolution columns to Template model"'
```

---

### Task 3 (Priority 3 - P1 Backend): Parse, Validate & Persist `videoDuration` and `videoResolution`

**Files:**
- Modify: `apps/api/src/templates/parse.ts:18-69,146-166,247-275`
- Modify: `apps/api/src/templates/parse.test.ts`
- Modify: `apps/api/src/templates/service.ts:36-71,96-118,183-247,475-606`
- Modify: `apps/api/src/templates/service.test.ts`

**Interfaces:**
- Consumes: `Template` columns `videoDuration`, `videoResolution` from `@ai-gen-free/db`
- Produces:
  - `TEMPLATE_VIDEO_DURATIONS = ["6s", "10s", "15s"] as const`
  - `TEMPLATE_VIDEO_RESOLUTIONS = ["480p", "720p", "1080p"] as const`
  - `TemplateVideoDuration = "6s" | "10s" | "15s"`
  - `TemplateVideoResolution = "480p" | "720p" | "1080p"`
  - `TemplateInput.videoDuration: TemplateVideoDuration | null`
  - `TemplateInput.videoResolution: TemplateVideoResolution | null`
  - `CustomerTemplateView.videoDuration: TemplateVideoDuration | null`
  - `CustomerTemplateView.videoResolution: TemplateVideoResolution | null`

- [ ] **Step 1: Write failing parser and service tests in `apps/api/src/templates/parse.test.ts` and `apps/api/src/templates/service.test.ts`**

In `apps/api/src/templates/parse.test.ts`:
```ts
test("parseTemplateInput defaults and validates videoDuration and videoResolution for video templates, forces null for image templates", () => {
  const videoDefault = parseTemplateInput({
    title: "Vid Default",
    prompt: "Ocean waves",
    mediaType: "video",
    videoKey: "templates/c1234567890abcdef.mp4",
    cover: { key: "templates/c1234567890abcdef.webp", width: 720, height: 1280 },
  });
  assert.equal(videoDefault.videoDuration, "6s");
  assert.equal(videoDefault.videoResolution, "480p");

  const videoCustom = parseTemplateInput({
    title: "Vid HD",
    prompt: "Ocean waves",
    mediaType: "video",
    videoKey: "templates/c1234567890abcdef.mp4",
    videoDuration: "10s",
    videoResolution: "1080p",
    cover: { key: "templates/c1234567890abcdef.webp", width: 1080, height: 1920 },
  });
  assert.equal(videoCustom.videoDuration, "10s");
  assert.equal(videoCustom.videoResolution, "1080p");

  const imageIgnored = parseTemplateInput({
    title: "Photo",
    prompt: "Portrait",
    mediaType: "image",
    videoDuration: "10s",
    videoResolution: "1080p",
    cover: { key: "templates/c1234567890abcdef.webp", width: 1024, height: 1024 },
  });
  assert.equal(imageIgnored.videoDuration, null);
  assert.equal(imageIgnored.videoResolution, null);

  assert.throws(
    () =>
      parseTemplateInput({
        title: "Bad Dur",
        prompt: "Ocean",
        mediaType: "video",
        videoKey: "templates/c1234567890abcdef.mp4",
        videoDuration: "5s",
        cover: { key: "templates/c1234567890abcdef.webp", width: 720, height: 1280 },
      }),
    (err: unknown) => err instanceof AppError && err.code === ErrorCodes.VALIDATION_ERROR,
  );

  assert.throws(
    () =>
      parseTemplateInput({
        title: "Bad Res",
        prompt: "Ocean",
        mediaType: "video",
        videoKey: "templates/c1234567890abcdef.mp4",
        videoResolution: "4k",
        cover: { key: "templates/c1234567890abcdef.webp", width: 720, height: 1280 },
      }),
    (err: unknown) => err instanceof AppError && err.code === ErrorCodes.VALIDATION_ERROR,
  );
});
```

In `apps/api/src/templates/service.test.ts` (inside the video template lifecycle test):
Assert `created.videoDuration === "10s"`, `created.videoResolution === "720p"`, and `custView.videoDuration === "10s"`, `custView.videoResolution === "720p"`.

- [ ] **Step 2: Run API tests to verify they fail**

Run: `cmd /c "pnpm --filter @ai-gen-free/api test"`
Expected: FAIL on `videoDuration` assertions

- [ ] **Step 3: Implement `parseVideoDuration` and `parseVideoResolution` in `apps/api/src/templates/parse.ts` and wire `service.ts`**

In `apps/api/src/templates/parse.ts`:
- Export `TEMPLATE_VIDEO_DURATIONS = ["6s", "10s", "15s"] as const;` and `TEMPLATE_VIDEO_RESOLUTIONS = ["480p", "720p", "1080p"] as const;`
- Export types `TemplateVideoDuration` and `TemplateVideoResolution`.
- Add `parseVideoDuration(value: unknown, mediaType: TemplateMediaType): TemplateVideoDuration | null` (returns `null` when `mediaType === "image"`, defaults to `"6s"` when `undefined | null | ""`, throws `VALIDATION_ERROR` `"Durasi video tidak valid (6s, 10s, 15s)"` otherwise).
- Add `parseVideoResolution(value: unknown, mediaType: TemplateMediaType): TemplateVideoResolution | null` (returns `null` when `mediaType === "image"`, defaults to `"480p"` when `undefined | null | ""`, throws `VALIDATION_ERROR` `"Resolusi video tidak valid (480p, 720p, 1080p)"` otherwise).

In `apps/api/src/templates/service.ts`:
- Add `videoDuration: TemplateVideoDuration | null` and `videoResolution: TemplateVideoResolution | null` to `CustomerTemplateView` and `CustomerTemplateRowInput` (`videoDuration?: string | null; videoResolution?: string | null;`).
- In `toCustomerView`: for `isVideo`, normalize `videoDuration` to `"6s" | "10s" | "15s"` (fallback `"6s"`) and `videoResolution` to `"480p" | "720p" | "1080p"` (fallback `"480p"`); for photo templates, set both to `null`.
- In `adminCreate` and `adminUpdate`: write `videoDuration: input.videoDuration` and `videoResolution: input.videoResolution` to `tx.template.create` / `tx.template.update`.

- [ ] **Step 4: Run API tests to verify they pass**

Run: `cmd /c "pnpm --filter @ai-gen-free/api test"`
Expected: PASS (129 tests)

- [ ] **Step 5: Commit**

```bash
cmd /c 'git add apps/api/src/templates/parse.ts apps/api/src/templates/parse.test.ts apps/api/src/templates/service.ts apps/api/src/templates/service.test.ts & git commit -m "feat(api): validate and persist videoDuration and videoResolution on video templates"'
```

---

### Task 4 (Priority 4 - P2 Admin UI): Add Duration & Resolution Controls in Admin Modal and Badges in Admin Table

**Files:**
- Modify: `apps/web/messages/id.json:980-996`
- Modify: `apps/web/messages/en.json:980-996`
- Modify: `apps/web/views/admin/templates/types.ts:8-60,80-121`
- Modify: `apps/web/views/admin/templates/components/template-form-modal.tsx:22-35,71-130,205-225,345-370`
- Modify: `apps/web/views/admin/templates/components/templates-table.tsx:311-330,420-436`

**Interfaces:**
- Consumes: `videoDuration` and `videoResolution` from `/api/admin/templates`
- Produces:
  - `TEMPLATE_VIDEO_DURATIONS = ["6s", "10s", "15s"] as const`
  - `TEMPLATE_VIDEO_RESOLUTIONS = ["480p", "720p", "1080p"] as const`
  - `TemplateVideoDuration = "6s" | "10s" | "15s"`
  - `TemplateVideoResolution = "480p" | "720p" | "1080p"`
  - Admin form controls for duration & resolution when `mediaType === "video"`, and table badges on video template rows.

- [ ] **Step 1: Add i18n keys to `apps/web/messages/id.json` and `apps/web/messages/en.json`**

In `apps/web/messages/id.json` under `admin.templates`:
```json
      "field_video_duration": "Durasi Video",
      "field_video_resolution": "Resolusi Video"
```

In `apps/web/messages/en.json` under `admin.templates`:
```json
      "field_video_duration": "Video Duration",
      "field_video_resolution": "Video Resolution"
```

- [ ] **Step 2: Export duration/resolution constants and fields in `apps/web/views/admin/templates/types.ts`**

Add:
```ts
export const TEMPLATE_VIDEO_DURATIONS = ["6s", "10s", "15s"] as const;
export const TEMPLATE_VIDEO_RESOLUTIONS = ["480p", "720p", "1080p"] as const;
export type TemplateVideoDuration = (typeof TEMPLATE_VIDEO_DURATIONS)[number];
export type TemplateVideoResolution = (typeof TEMPLATE_VIDEO_RESOLUTIONS)[number];
```
And add `videoDuration: TemplateVideoDuration | null;` and `videoResolution: TemplateVideoResolution | null;` to `AdminTemplate` and `TemplateFormPayload`.

- [ ] **Step 3: Add `videoDuration` and `videoResolution` state and Mantine `SegmentedControl` fields to `apps/web/views/admin/templates/components/template-form-modal.tsx`**

- State:
  ```ts
  const [videoDuration, setVideoDuration] = useState<TemplateVideoDuration>("6s");
  const [videoResolution, setVideoResolution] = useState<TemplateVideoResolution>("480p");
  ```
- In `useEffect` on open: initialize from `template.videoDuration ?? "6s"` and `template.videoResolution ?? "480p"` (reset to `"6s"` and `"480p"` on create).
- In `handleSave`: pass `videoDuration: mediaType === "video" ? videoDuration : null` and `videoResolution: mediaType === "video" ? videoResolution : null` in `payload`.
- In JSX (rendered when `mediaType === "video"` right below aspect ratio / mode row):
  ```tsx
        {mediaType === "video" ? (
          <Group grow align="flex-end">
            <Stack gap={4}>
              <Text size="sm" fw={500}>
                {t("templates.field_video_duration")}
              </Text>
              <SegmentedControl
                value={videoDuration}
                onChange={(val) => setVideoDuration(val as TemplateVideoDuration)}
                disabled={busy}
                data={TEMPLATE_VIDEO_DURATIONS.map((d) => ({ value: d, label: d }))}
              />
            </Stack>

            <Stack gap={4}>
              <Text size="sm" fw={500}>
                {t("templates.field_video_resolution")}
              </Text>
              <SegmentedControl
                value={videoResolution}
                onChange={(val) => setVideoResolution(val as TemplateVideoResolution)}
                disabled={busy}
                data={TEMPLATE_VIDEO_RESOLUTIONS.map((r) => ({ value: r, label: r }))}
              />
            </Stack>
          </Group>
        ) : null}
  ```

- [ ] **Step 4: Render duration and resolution badges in `apps/web/views/admin/templates/components/templates-table.tsx`**

In desktop row `metaRow` and mobile card `metaRow`, right after the `VIDEO` badge:
```tsx
                    {item.mediaType === "video" && item.videoDuration ? (
                      <Badge size="xs" variant="light" color="grape">
                        {item.videoDuration}
                      </Badge>
                    ) : null}
                    {item.mediaType === "video" && item.videoResolution ? (
                      <Badge size="xs" variant="light" color="cyan">
                        {item.videoResolution}
                      </Badge>
                    ) : null}
```

- [ ] **Step 5: Run web tests (including i18n parity check)**

Run: `cmd /c "pnpm --filter @ai-gen-free/web test"`
Expected: PASS (60 tests)

- [ ] **Step 6: Commit**

```bash
cmd /c 'git add apps/web/messages/id.json apps/web/messages/en.json apps/web/views/admin/templates/types.ts apps/web/views/admin/templates/components/template-form-modal.tsx apps/web/views/admin/templates/components/templates-table.tsx & git commit -m "feat(web): add video duration and resolution controls in admin template modal and table badges"'
```

---

### Task 5 (Priority 5 - P2 User Studio Auto-Apply & Docker Rebuild): Apply Video Duration & Resolution in `/app/generate` and Rebuild Containers

**Files:**
- Modify: `apps/web/lib/template-apply.ts:11-26,73-94`
- Modify: `apps/web/lib/template-apply.test.ts`
- Modify: `apps/web/hooks/use-generate-studio.ts:28-36,1325-1365`

**Interfaces:**
- Consumes: `CustomerTemplate.videoDuration` and `CustomerTemplate.videoResolution`
- Produces:
  - `resolveTemplateVideoConfig(template: Pick<CustomerTemplate, "mediaType" | "videoDuration" | "videoResolution">): { videoDuration: "6s" | "10s" | "15s"; videoResolution: "480p" | "720p" | "1080p" } | null`
  - Auto-applied `videoDuration` and `videoResolution` state in `useGenerateStudio.applyTemplate`

- [ ] **Step 1: Write failing unit test in `apps/web/lib/template-apply.test.ts`**

```ts
test("resolveTemplateVideoConfig returns canonical duration and resolution for video templates and null for image templates", () => {
  assert.deepEqual(
    resolveTemplateVideoConfig({
      mediaType: "video",
      videoDuration: "15s",
      videoResolution: "1080p",
    }),
    { videoDuration: "15s", videoResolution: "1080p" },
  );

  assert.deepEqual(
    resolveTemplateVideoConfig({
      mediaType: "video",
      videoDuration: null,
      videoResolution: undefined,
    }),
    { videoDuration: "6s", videoResolution: "480p" },
  );

  assert.equal(
    resolveTemplateVideoConfig({
      mediaType: "image",
      videoDuration: "10s",
      videoResolution: "720p",
    }),
    null,
  );
});
```

- [ ] **Step 2: Run web tests to verify failure**

Run: `cmd /c "pnpm --filter @ai-gen-free/web test"`
Expected: FAIL with `resolveTemplateVideoConfig is not exported`

- [ ] **Step 3: Implement `resolveTemplateVideoConfig` in `apps/web/lib/template-apply.ts` and call it in `apps/web/hooks/use-generate-studio.ts`**

In `apps/web/lib/template-apply.ts`:
- Add `videoDuration?: "6s" | "10s" | "15s" | null;` and `videoResolution?: "480p" | "720p" | "1080p" | null;` to `CustomerTemplate`.
- Implement and export `resolveTemplateVideoConfig`:
  ```ts
  const VALID_DURATIONS = new Set<"6s" | "10s" | "15s">(["6s", "10s", "15s"]);
  const VALID_RESOLUTIONS = new Set<"480p" | "720p" | "1080p">(["480p", "720p", "1080p"]);

  export function resolveTemplateVideoConfig(
    template: Pick<CustomerTemplate, "mediaType" | "videoDuration" | "videoResolution">,
  ): { videoDuration: "6s" | "10s" | "15s"; videoResolution: "480p" | "720p" | "1080p" } | null {
    if (template.mediaType !== "video") return null;
    const videoDuration =
      template.videoDuration && VALID_DURATIONS.has(template.videoDuration)
        ? template.videoDuration
        : "6s";
    const videoResolution =
      template.videoResolution && VALID_RESOLUTIONS.has(template.videoResolution)
        ? template.videoResolution
        : "480p";
    return { videoDuration, videoResolution };
  }
  ```

In `apps/web/hooks/use-generate-studio.ts`:
- Import `resolveTemplateVideoConfig` from `@/lib/template-apply`.
- Inside `applyTemplate(t: CustomerTemplate)`:
  ```ts
    const videoCfg = resolveTemplateVideoConfig(t);
    if (videoCfg) {
      setVideoDuration(videoCfg.videoDuration);
      setVideoResolution(videoCfg.videoResolution);
    }
  ```

- [ ] **Step 4: Run full web and api unit test suites**

Run: `cmd /c "pnpm --filter @ai-gen-free/web test && pnpm --filter @ai-gen-free/api test"`
Expected: PASS (61 web tests + 129 api tests = 190 tests)

- [ ] **Step 5: Commit studio auto-apply and plan document**

```bash
cmd /c 'git add apps/web/lib/template-apply.ts apps/web/lib/template-apply.test.ts apps/web/hooks/use-generate-studio.ts docs/superpowers/plans/2026-11-29-video-template-duration-resolution-and-modal-fix.md & git commit -m "feat(web): auto-apply template videoDuration and videoResolution in generate studio"'
```

- [ ] **Step 6: Rebuild and restart Docker `api` and `web` containers**

Run: `cmd /c "docker compose up -d --build api web"`
Expected: Both `ai-gen-free-api-1` and `ai-gen-free-web-1` built and started, `curl -i http://localhost:4001/api/health` returns `HTTP/1.1 200 OK`.
