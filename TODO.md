# TODO - Family Media Hub Stabilization (Backend first)

## Phase 1: Backend audit completeness
- [x] Inspect backend video upload finalize + assembly logic in `FamilyMediaHub-Backend3/app/services/user_service.py`.

- [ ] Inspect backend DB models for upload/session/media state constraints (uniqueness/indices).

## Phase 2: Backup pipeline stabilization
- [ ] Make backup chunk ingestion idempotent/out-of-order safe (remove strict `start == bytes_received` requirement).
- [ ] Add server-side expiration/cleanup for `BackupUploadSession` so sessions never stay terminally in UPLOADING.
- [ ] Make completion transactional + duplicate-safe (atomic finalize or DB uniqueness/locking).

## Phase 3: Video upload + playback correctness
- [ ] Fix video upload finalization so backed-up videos are byte-identical and only marked COMPLETE after success.
- [ ] Ensure `DigitalFile.storage_path`, `sha256_hash`, `metadata_json`, and `uploaded_at` are always populated.
- [ ] Ensure streaming mime/content-length matches actual stored bytes.

## Phase 4: Memory/out-of-memory elimination (Android OOM focus)
- [ ] Remove backend chunk buffering: replace `await request.body()` in backup chunk route with streaming writes.
- [ ] Ensure temp file writes are incremental and request buffers are released promptly.

## Phase 5: Frontend alignment (after backend verification)
- [ ] Update frontend upload coordinator/state machine only if it violates corrected backend lifecycle/contracts.

## Phase 6: Validation
- [ ] Automated backend tests: resume, duplicates, completion atomicity, no stuck UPLOADING.
- [ ] Playback validation matrix on Android + iOS.

