# Medical Elites commerce release

## Release boundary

The release branch is feature/marketplace-commerce. Keep the live merchant and staging merchant settings separate. The sandbox checkout, health checks and scheduled recovery do not prove that a real membership can be purchased or that a live subaccount has settled. Obtain production approval before changing live services. Keep all keys in Secret Manager.

## Before deployment

1. Use a clean checkout of the reviewed commit. Record the current hosting version, Cloud Function revisions, schedules, webhook URL and settings, secret version identifiers and active ruleset name. Keep the original configuration available for rollback. Do not log credentials.
2. Export the current Firestore rules from the correct project and compare the whole file. Run `node scripts/commerce-rules.cjs before.rules candidate.rules production` or use `staging` for staging. The command stops on baseline drift and preserves unrelated rules. If already updated, compare to the last verified release instead of reapplying the patch. The staging examination rules differ from production.
3. In an isolated audit directory with firebase and @firebase/rules-unit-testing installed, copy scripts/check-commerce-rules.cjs. Run `FIRESTORE_EMULATOR_HOST=127.0.0.1:8489 node check-commerce-rules.cjs candidate.rules` against a disposable Firestore emulator. It clears only the demo-medical-audit emulator database. Require 44 passing access checks.
4. Run `npm ci`, `npm ci --prefix functions`, `npm test`, `npm --prefix functions run build` and `npm run build` with the selected project's web configuration. Review baseline test failures individually. Verify the compiled exports before deployment. Firebase predeploy now invokes the Functions build, which refuses to emit on TypeScript errors. Do not upload a checkout's old lib folder directly.
5. Verify the active live webhook's current consumers and transaction reference formats. Do not replace a shared webhook if other applications or payment types depend on it. Check that both applications use the same merchant environment. Test a complete Telegram sandbox checkout through membership issuance with an isolated buyer before a live switch. Verify mobile money completion, refund handling, seller authorization, expired plans and independent student access. Confirm student AI allowances before publishing.

## Isolated router packages

Run `node sandbox-router/package-deployment.cjs live router` and `node sandbox-router/package-deployment.cjs live relay` separately. Each command prints its own private temporary build directory and performs no deployment. Use sandbox instead of live for test packages. In each output directory run `npm ci --prefix functions`. Inspect the generated deployment.cjs, firebase.json and exported function before any release.

| Package | Firebase project | Codebase and export | Secret bindings |
| --- | --- | --- | --- |
| Live relay | telegram-membership-portal | live-relay:telegramLiveRelay | LIVE_RELAY_KEY, FLW_WEBHOOK_SECRET |
| Live router | medical-elites-lms | live-router:livePaymentRouter | LIVE_RELAY_KEY, LIVE_ROUTER_KEY, FLUTTERWAVE_WEBHOOK_SECRET, FLUTTERWAVE_SECRET_KEY |
| Test relay | telegram-membership-portal | sandbox-relay:telegramSandboxRelay | SANDBOX_RELAY_KEY, FLW_WEBHOOK_SECRET |
| Test router | medical-elites-lms-staging | sandbox-router:sandboxPaymentRouter | SANDBOX_RELAY_KEY, SANDBOX_ROUTER_KEY, FLUTTERWAVE_WEBHOOK_SECRET, FLUTTERWAVE_SECRET_KEY |

The relay key must be unique per environment and match across that environment's two projects. Never copy Telegram's webhook secret into the LMS. The live router accepts the live V3 key prefix, verifies charges with the provider and uses separate receipts. LMS commerce and donations use different webhook endpoints. Only 32-character Telegram references are accepted outside the reserved ME- prefix. Unrecognized events and reference formats require separate review.

## Controlled promotion

Use explicit project IDs and targeted functions. Build the separate relay and router from their generated directories. Deploy the relay before the router. Keep the old dashboard destination in place until signed probes, invalid signatures and duplicate handling are verified. Confirm the HTTP invocation policy without granting unnecessary administrative permissions.

Deploy the application from the repository root in the following order, checking each group before continuing.

1. Update reconcileTutorMarketplaceRevenue, reconcileCommercePayment, flutterwaveCommerceWebhook, getTutorMarketplaceAnalytics and recoverPendingCommercePayments before accepting direct-split orders. Verify that replaying a direct sale cannot create a second wallet credit.
2. Update validateMarketplaceCoupon, upsertMarketplaceCoupon, studentAiStatus, sellerSettlementStatus and reviewSettlementAccount. Apply the verified rules file. Test owner, non-owner, guest and platform finance access.
3. Update medicalElitesAi, aiMarkEssayAttempt, aiMarkSeminarAudienceAttempt, aiMarkTutorSharedContentAttempt, reserveStorageUpload and onStorageObjectFinalized for usage limits. Verify quota enforcement with real uploads in staging.
4. Update createCommerceCheckout and createMarketplaceCartCheckout, then publish the matching web build. Check signed-in and guest purchases, discount totals, email claim and replay. Keep sellers on wallet settlement until ownership has been verified.
5. Only after separate live approval, switch the live payment webhook to the verified live router URL with its matching ingress hash. Confirm an authorized payment through each application, the provider's net split and one application receipt per transaction. Reconcile delayed orders and monitor failed deliveries and recoveryStatus review.

## Rollback

Stop new checkouts before reverting payment handling. Restore the previous dashboard URL, signature configuration and preferences as one operation. Verify delivery to the original service. Restore the previous hosting release and unchanged prior ruleset if required, preserving coupon privacy. Keep the direct-aware handlers and recovery job available for outstanding orders. Never replay direct settlements into a legacy wallet handler. Reconcile pending payments against provider records before resuming sales. Preserve orders, journals, receipts and subscription history. Do not delete or reset payment data as part of rollback.

## Learning upload release gate

The new client sends filePath to reserveStorageUpload. Older clients cannot reserve files with the new handler. Schedule a coordinated cutover, drain active uploads, publish the new client first and require a refresh. Verify the candidate against the active bucket rules, preserving examination paths. Deploy reserveStorageUpload, onStorageObjectFinalized and onStorageObjectDeleted together with the reviewed Storage rules. Restore those components together on rollback. Verify cancellation and expiry accounting before enabling sales. Expiry denies stale uploads but does not itself release reserved bytes.

In a disposable checkout, build Functions and install @firebase/rules-unit-testing compatible with the installed Firebase SDK. Run the following against local emulators.

```sh
firebase emulators:exec --project demo-me-quota --only firestore,storage 'node scripts/check-plan-limits.cjs && node scripts/check-upload-rules.cjs'
```

Confirm both namespaces accept an exact reservation and deny a mismatched path, byte count, tenant, owner, expired or cancelled reservation, missing reservation and overwrite. Repeat on an isolated staging bucket before release. The quota test calls the daily limiter directly and simulates duplicate finalize events. It does not call a paid AI provider.

### Staging Storage package

The staging bucket is in us-central1. Build the four handlers from an empty directory using the absolute path to scripts/package-staging-storage.cjs. Run npm ci --prefix functions in that directory. The package uses the staging region and excludes unrelated secret declarations from Firebase discovery. Never use it for production. Specify --project medical-elites-lms-staging and select only the four exports, including cancelStorageUploadReservation. Verify both event triggers are active before releasing the client or Storage rules.

The combined Storage rules preserve the examination folder and private metadata checks from staging. Compare the deployed rules before and after publishing. With staging credentials and a copy of the staging Hosting /__/firebase/init.json, run node scripts/check-staging-learning-upload.cjs followed by the path to that JSON file from the repository root. This creates temporary accounts and tiny synthetic files. Inspect cleanup if the process is interrupted.
