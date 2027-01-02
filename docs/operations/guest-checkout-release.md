# Guest checkout release, 2 January 2027

This is a targeted production snapshot of Medical Elites LMS. Use the feature branch for ongoing development. The entry file functions/staging.cjs is a whitelist of eight commerce exports. Its name comes from the isolated build directory. The Firebase project is selected explicitly at deployment.

Never deploy all functions from this snapshot. The payment functions use the existing merchant bindings. Unrelated services are deliberately excluded. Keep the existing commission rules and wallet settlement. Do not enable split payments, change subscription pricing or point the shared account webhook at the LMS as part of this release.

The original Hosting version is b4f1297c3f60ace4. For rollback, restore the prior Hosting version first and retain verification and guest claim support for outstanding transactions. Preserve the recovery schedule, paid orders, recorded coupon redemptions and journal entries. Verify callbacks and reconcile payments by provider reference before reverting any handlers. Retain private coupon reads. Restore server revisions only after all outstanding guest purchases have a working claim path.
