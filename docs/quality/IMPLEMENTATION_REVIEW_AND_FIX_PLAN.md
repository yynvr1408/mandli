# Implementation review and fix plan

This review describes the repository as a prototype. The three primary surfaces are a FastAPI backend, React web app, and Flutter mobile app. A passing local build does not establish security, language quality, production readiness, or real payment integration.

## Changes implemented in this pass

| Area | Change | Status |
| --- | --- | --- |
| English number pronunciation | Added cardinal English words for amounts, quantities, and ordinary numerals; ₹7,450 becomes “seven thousand four hundred and fifty rupees.” Phone/long IDs stay digit-by-digit. | Implemented across Python, TypeScript, Dart; regression checks added |
| Payment provenance | Simulated payment applications now preserve `is_simulated` on the resulting ledger transaction. Live webhook requests require configured HMAC-SHA256 signature and provider UTR. | Implemented; provider integration still absent |
| UPI UI honesty | Marked sample events simulated, excluded them from live verified volume, and replaced copy claiming automatic bank/app payment feeds. | Implemented in active EN/HI/TE copy |
| Android updater | Updater check/install UI is Android-only; returning from Android install settings refreshes permission and restores the Install action. | Implemented |
| APK release safety | A versioned release now fails when a configured signing key is unavailable; CI no longer silently publishes a debug-signed APK. | Implemented; repository release secrets still need to be configured and checked |
| Web bundle | Routed pages now load lazily to reduce the initial JavaScript bundle. | Implemented; build output needs review |
| Web font loading | Removed Google Fonts as a page-load dependency; configured system font fallbacks keep the UI usable without that CDN. | Implemented; local browser E2E is being rechecked |
| Demo mode | Added an explicit `DEMO_MODE` switch; non-demo OTP requests fail closed until an SMS provider exists; demo session and reset routes are disabled outside demo mode. | Implemented; global per-shop API authorization remains incomplete |
| Documentation | Moved the old planning documents into topic folders, archived the stale pitch draft, and added a product brief, market/launch plan, implementation review, and demo script. | Implemented |

## Remaining bugs, errors, and production work

### P0 — protect real merchant data before launch

- Most shop data API routes still lack a signed-in session requirement and per-shop ownership check. `DEMO_MODE=false` does not yet create a production authentication layer; it only turns off the demo session/OTP preview and demo reset. Do not use the current hosted demo for real customer information.
- OTP challenges have no SMS provider integration. Production login cannot work until delivery, replay controls, device token storage, expiry/revocation, and recovery are implemented end to end.
- The hosted Render configuration still intentionally seeds demo records and enables demo mode. Production needs a separate deployment/database and an explicit security review.
- Live payment provider integration, provider signature/UTR contract, replay handling, settlement/reversal reconciliation, and authorization are not complete. A signed webhook boundary alone does not verify that a real provider is connected.
- Data privacy, tenant isolation, retention/deletion, encrypted backup/restore drills, monitoring, and incident response are not evidenced by current code.

### P1 — spoken naturalness and language correctness

- Number normalization now expands ordinary English values and currency to full words. Pronunciation still depends on the selected system/cloud voice and needs playback review on actual Android phones and common browsers.
- Customer/item pronunciation maps cover known examples; unknown names, local shop vocabulary, date/year wording, code-switching, and some acronyms need a shop-editable pronunciation glossary.
- The other 20 UI language packs need fluent-speaker review for spelling, meaning, and tone. The UI pack count must not be used as a voice-support claim.
- Add a golden audio/text matrix for amounts, phone numbers, UPI/OTP terms, customer names, item names, quantity units, dates, decimals, negative values, and amounts above crore. Record regressions by phone and voice engine.

### P1 — reliability and mobile releases

- Offline speech recognition is unavailable. Offline typed/rule-based entries are limited; sync conflict behavior needs a deliberate real-device test before merchants depend on it.
- Android self-updates require permission and a GitHub APK signed by the same release key. Verify key custody/backup, update from a prior release, interrupted download, checksum/integrity verification, and recovery. iOS needs an App Store/TestFlight or managed distribution path.
- The repository needs one CI workflow covering backend tests, frontend build/speech checks, i18n asset parity, Flutter analysis/tests, and mobile release packaging gates.
- Validate web/mobile parity for every transaction type, cancellation, receipt, settings, voice language, and offline/reconnect sequence.

## Ordered fix plan

1. **Now — keep the prototype safe and accurate.** Keep the hosted app demo-only, fix misleading UI, ensure simulations stay simulated, preserve the release key, and verify the three-platform speech formatter changes.
2. **Before field pilot — complete product and language QA.** Run the 100-command gold set in EN/HI/TE with native shop voices; record recognition, amount accuracy, correction rate, TTS clarity, device/browser, and user preference. Review all visible copy in those three locales. Add editable pronunciation aliases.
3. **Before real data — complete identity and operations.** Add SMS OTP delivery, auth guards on every shop endpoint, shop scoping tests, secure token storage, abuse limits, migration/backup/deletion processes, monitoring, and privacy notice. Create a separate non-demo deployment and prove restore and access-control behavior.
4. **Before live payments — integrate one provider.** Document authorization, validate signed event and UTR, deduplicate retries, handle reversals/refunds, reconcile to settlement statements, and test that the ledger remains consistent. Keep sample events marked as simulated.
5. **Before Android expansion — validate update recovery.** Configure signing secrets, publish one signed versioned release, upgrade an older install, interrupt/retry a download, verify package-install permission resume, and document the install fallback. Choose and test the iOS distribution channel.
6. **Pilot — measure value before scaling.** Run the 10-shop/four-week pilot defined in the market plan; report usability, correctness, retention, task time, and support effort. Expand only after the financial-safety gate passes.

## Verification still required

Run the backend pytest suite, `npm run test:speech`, `npm run build`, i18n export parity, `flutter analyze`, and `flutter test`. Perform a real Android release upgrade test and a short manual browser test of voice, confirmation, ledger, and simulated payment paths. CI and local command results will be recorded in the delivery summary; a compile pass does not substitute for the manual audio and device checks.
