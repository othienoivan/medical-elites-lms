# Direct marketplace publication

- Tutors save a draft or select **Publish now**. The listing becomes published immediately after server validation; no human or AI review gate remains.
- Existing submitted/review listings can be published by the owner from Manage. Existing rejected/hidden listings are not automatically restored. No bulk migration or automatic publication of existing drafts.
- Course-unit and digital-course listings still require an authorized linked course with an active module, an active lesson, and a valid thumbnail. Links are checked against the seller's course ownership/assignment and explicit institution/tenant IDs; linked IDs are normalized.
- Platform Super Admins and Platform Admins can unpublish a published listing with a reason, and republish previously moderated or legacy submitted listings. A hidden listing is locked against tutor self-publication or cloning the same linked course. Other resource types do not necessarily have a stable resource identifier, so independent new listings cannot universally be identified as duplicates.
- Marketplace unpublication sets both status and legacy published flag, removes the listing from marketplace sales/catalogue, but does not delete academic content, payments, or prior entitlements. Payment attempts initiated before removal are not retroactively cancelled.
- Publication and the audit record are transactional. Seller direct Firestore writes cannot change publication status, lock metadata, or published linked resource IDs. The retired review endpoints return a refresh instruction rather than performing stale review mutations.

## Release sequence

1. Verify the exact existing live Firestore rules; preserve unrelated changes. Compile the marketplace rules before publishing.
2. Deploy targeted Firestore rules (only the marketplace product/audit blocks were changed).
3. Deploy only the affected callable functions:
   `firebase deploy --only functions:setMarketplaceProductPublication,functions:reviewMarketplaceCourseUnitForApproval,functions:decideMarketplaceProductApproval,functions:createCommerceCheckout,functions:validateMarketplaceCoupon --project medical-elites-lms`
4. Deploy hosting only after the backend and security rules are ready.
5. Verify student/tutor/admin flows with actual accounts: create and publish a draft resource; publish a ready linked course; check public catalogue; admin unpublish; attempt direct purchase and tutor republish; admin restore; test existing entitlement; verify study-time feature remains working.

The earlier approval audit history is retained. Only listing moderation is changed; existing academic enrollment, course content access and tutor registration approval are not rewritten.
