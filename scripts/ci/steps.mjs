// Every test step the GitHub Actions test workflows ran before #934, in the same order.
// Actions now only deploys; Work runs these locally with `npm run ci` before merging.
// `domains` names the product areas a step protects (vocabulary and path matrix in select.mjs);
// `always` steps run on every code change; `inputs` lists files a step reads that its command does not name.
export const STEPS = [
 {
  "name": "Typecheck",
  "source": "ui-tests",
  "run": "npm run typecheck",
  "needs": [],
  "domains": ["core", "docs"],
  "always": true
 },
 {
  "name": "CI step selection regression",
  "source": "local-ci",
  "run": "node --test tests/unit/ci-select.mjs",
  "needs": [],
  "domains": ["core", "docs"],
  "always": true
 },
 {
  "name": "Public website booking recovery regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/website-booking-flow.cjs tests/unit/website-booking-routes.cjs tests/unit/esmeralda-public-host.cjs tests/unit/website-frost-products.cjs tests/unit/website-light-booking.cjs tests/unit/website-booking-browser.cjs tests/unit/website-light-booking-browser.cjs",
  "needs": [],
  "domains": ["website"]
 },
 {
  "name": "Esmeralda V2 image generation, routing and exact-source checks",
  "source": "ui-tests",
  "run": "node --test tests/unit/esmeralda-menu-thumbnails.cjs tests/unit/lighthouse-image-url.cjs tests/unit/esmeralda-menu-images.cjs tests/unit/brand-subdomains-12.cjs tests/unit/product-link.cjs tests/unit/storefront-home-screen.cjs tests/unit/storefront-home-screen-browser.cjs",
  "needs": [],
  "domains": ["storefront", "website"]
 },
 {
  "name": "Esmeralda V2 menu, products, combos and checkout browser checks",
  "source": "ui-tests",
  "run": "node --test tests/unit/menu-refresh-browser.cjs tests/unit/storefront-route-hydration-browser.cjs tests/unit/delivery-sheet-loading-browser.cjs tests/unit/tilvalg-storefront-browser.cjs tests/unit/combo-modifiers-browser.cjs tests/unit/checkout-browser.cjs",
  "needs": [],
  "domains": ["storefront", "checkout"]
 },
 {
  "name": "Cart price and mobile cart bar delivery regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/delivery-cart-price.cjs tests/unit/mobile-cart-bar-price.cjs",
  "needs": [],
  "domains": ["storefront", "checkout"]
 },
 {
  "name": "Receipt settings, online preview and editor regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/receipt-*.cjs",
  "needs": [],
  "domains": ["receipts", "printing"]
 },
 {
  "name": "Brand automatic print and unsent expiry regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-automatic-print*.cjs tests/unit/printing-unsent-expiry.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Superadmin print log regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-print-log*.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Platform administration and brand-reference regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/release-version.cjs tests/unit/mpanel-platform-admin.cjs tests/unit/brand-location-edit.cjs tests/unit/brand-location-integrity.cjs tests/unit/platform-role-server.cjs tests/unit/freemium-access.cjs tests/unit/access-authority.cjs tests/unit/order-access.cjs tests/unit/admin-session.cjs tests/unit/opsfly-login.cjs tests/unit/mpanel-launch.cjs tests/unit/website-access.cjs tests/unit/access-permission-migration.cjs tests/unit/menu-card.cjs tests/unit/menu-card-product-sheet.cjs tests/unit/loyalty-stamp-card-rules.cjs tests/unit/loyalty-stamp-card-counter.cjs tests/unit/loyalty-merchant-routes.cjs tests/unit/gift-cards.cjs tests/unit/loyalty-membership.cjs tests/unit/loyalty-portal-routes.cjs tests/unit/loyalty-admin.cjs tests/unit/loyalty-portal-pages.cjs tests/unit/loyalty-order-history.cjs tests/unit/loyalty-stamp-card-texts.cjs tests/unit/delete-hormail-loyalty-member-migration.cjs tests/unit/esmeralda-stamp-minimum-migration.cjs tests/unit/esmeralda-menu-card-english-migration.cjs tests/unit/esmeralda-campaign-menus-migration.cjs tests/unit/esmeralda-combo-excluded-drinks-migration.cjs tests/unit/esmeralda-weekend-hours-migration.cjs tests/unit/esmeralda-menu-card-nempos-migration.cjs tests/unit/esmeralda-menu-categories-migration.cjs tests/unit/esmeralda-menu-card-drink-prices-migration.cjs tests/unit/esmeralda-prices-2027-migration.cjs tests/unit/esmeralda-menu-card-soft-drinks-migration.cjs tests/unit/esmeralda-steak-menu-photo-migration.cjs tests/unit/esmeralda-remove-costata-migration.cjs tests/unit/esmeralda-menus-pos-align-migration.cjs",
  "needs": [],
  "domains": ["admin", "access", "release", "menu-card", "loyalty", "docs"],
  "always": true
 },
 {
  "name": "Native Club QR attribution regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/loyalty-qr-attribution.cjs",
  "needs": [],
  "domains": ["loyalty", "qr"]
 },
 {
  "name": "Local QA environment safety regressions",
  "source": "ui-tests",
  "run": "node --test tests/unit/local-qa-environment.cjs tests/unit/local-qa-client.cjs tests/unit/local-qa-browser.cjs tests/unit/local-qa-credential-metadata.cjs",
  "needs": [],
  "domains": ["local-qa", "access"]
 },
 {
  "name": "Isolated intent proof contract regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/local-qa-intent-proof.cjs",
  "needs": [],
  "domains": ["local-qa"]
 },
 {
  "name": "Explicit local intent runtime safety regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/local-qa-intent-runtime.cjs",
  "needs": [],
  "domains": ["local-qa"]
 },
 {
  "name": "Pilot native transaction runner safety regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/pilot-native-runner-safety.cjs",
  "needs": [],
  "domains": ["local-qa", "printing"]
 },
 {
  "name": "Booking feedback and mail regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/booking-feedback-setup-144.cjs tests/unit/booking-feedback-timing.cjs tests/unit/feedback-mail.cjs tests/unit/feedback-readiness.cjs tests/unit/feedback-central-access.cjs tests/unit/feedback-scopes.cjs tests/unit/feedback-admin-notifications.cjs tests/unit/feedback-report-public.cjs tests/unit/feedback-page-access.cjs tests/unit/feedback-presentation.cjs tests/unit/feedback-dine-in.cjs tests/unit/feedback-dully.cjs tests/unit/dully-feedback-browser.cjs tests/unit/customer-dully.cjs tests/unit/customer-retention.cjs tests/unit/feedback-replies.cjs",
  "needs": [],
  "domains": ["feedback", "mail", "customers"]
 },
 {
  "name": "Omnisend contact import and consent regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/omnisend-contact-import.cjs tests/unit/omnisend-193.cjs tests/unit/esmeralda-club-omnisend-backfill-migration.cjs tests/unit/customer-manual-sync.cjs tests/unit/orderfly-booking-sync.cjs",
  "needs": [],
  "domains": ["marketing", "customers"]
 },
 {
  "name": "Stripe payment lifecycle regression (#189)",
  "source": "ui-tests",
  "run": "node --test tests/unit/stripe-lifecycle-189.cjs tests/unit/cart-cancel.cjs tests/unit/payment-display.cjs tests/unit/takeaway-qa-regressions.cjs tests/unit/wait-for-release.cjs tests/unit/printing-domain.cjs tests/unit/printing-configuration.cjs tests/unit/printing-activity-metadata.cjs tests/unit/printing-reads.cjs tests/unit/printing-identity.cjs tests/unit/printing-writes.cjs tests/unit/printing-lifecycle.cjs tests/unit/printing-outbox.cjs tests/unit/printing-queue-summary.cjs tests/unit/printing-queue-review.cjs tests/unit/printing-resume.cjs",
  "needs": [],
  "domains": ["payments", "checkout", "orders", "printing"]
 },
 {
  "name": "Private printer device credential regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-device-auth.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Native printer device verification regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-device-auth-native.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Native protocol observation regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-protocol-observation-native.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Native print claim reservation regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-native-claim.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Native print confirmation persistence regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-print-result-native.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Native printer credential provisioning regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-device-credentials-service.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Supervised pilot qualification regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-pilot-qualification.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Supervised pilot HTTP control regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-direct-test.cjs tests/unit/printing-pilot-control-http.cjs tests/unit/printing-pilot-qualification-consumption.cjs tests/unit/printing-synthetic-pilot-job.cjs tests/unit/printing-synthetic-pilot-http.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "CloudPRNT Basic native identity regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-cloudprnt-http-auth.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "CloudPRNT no-job poll HTTP regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-cloudprnt-poll-http.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "CloudPRNT scoped no-job route regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-cloudprnt-poll-route.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Superadmin printer credential HTTP regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-device-credentials-http.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Safe printer credential metadata regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-device-credentials-metadata.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "CloudPRNT protocol and simulator regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-cloudprnt.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Epson Server Direct Print protocol and route regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-epson-sdp.cjs tests/unit/printing-epson-sdp-http.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Kitchen receipt preview regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-receipts.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Kitchen PNG payload regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-kitchen-png.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Immutable synthetic testbon content regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-job-content.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Combined print-intent batch regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-outbox-batch.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Stripe print-transition origin proof regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-stripe-transition-proof.cjs",
  "needs": [],
  "domains": ["printing", "payments"]
 },
 {
  "name": "Printer routing preview regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-routing.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Native print catalog projection regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-catalog-projection.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Saved printer routing API regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-saved-routing.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Scoped print-intent target policy regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-intent-target-policy.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Staff pickup print-origin proof regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-pickup-transition-proof.cjs",
  "needs": [],
  "domains": ["printing", "orders"]
 },
 {
  "name": "Unpaid pickup acceptance origin regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-unpaid-acceptance-origin.cjs",
  "needs": [],
  "domains": ["printing", "orders"]
 },
 {
  "name": "Atomic unpaid pickup originals regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-unpaid-originals.cjs",
  "needs": [],
  "domains": ["printing", "orders"]
 },
 {
  "name": "Native and compatibility transaction bridge regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/firestore-compat-transaction.cjs",
  "needs": [],
  "domains": ["printing", "payments"]
 },
 {
  "name": "Atomic Stripe routed print-intent integration",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-stripe-settlement-integration.cjs",
  "needs": [],
  "domains": ["printing", "payments", "checkout"]
 },
 {
  "name": "Atomic staff pickup settlement regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-pickup-settlement-integration.cjs",
  "needs": [],
  "domains": ["printing", "orders", "payments"]
 },
 {
  "name": "Private settlement preparation regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/settlement-preparation.cjs",
  "needs": [],
  "domains": ["payments", "checkout"]
 },
 {
  "name": "Checkout, customer and order mail regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/combo-image.cjs tests/unit/combo-pricing.cjs tests/unit/menu-products.cjs tests/unit/relevant-upsell-products.cjs tests/unit/checkout-reliability.cjs tests/unit/checkout-recovery-regressions.cjs tests/unit/checkout-attempt.cjs tests/unit/checkout-route.cjs tests/unit/checkout-critical-path.cjs tests/unit/checkout-price-validation.cjs tests/unit/checkout-session-persistence.cjs tests/unit/consent-delivery.cjs tests/unit/promotion-review.cjs tests/unit/cart-restore.cjs tests/unit/commerce-p1.cjs tests/unit/commerce-p2.cjs tests/unit/merchant-payment-methods.cjs tests/unit/payment-confirmation-job.cjs tests/unit/omnisend-paid-order.cjs tests/unit/marketing-winback.cjs tests/unit/storefront-performance.cjs",
  "needs": [],
  "domains": ["checkout", "payments", "mail", "customers", "storefront"]
 },
 {
  "name": "Catalog admin, integrity and read model regression (#970)",
  "source": "local-ci",
  "run": "node --test tests/unit/catalog-*.cjs tests/unit/product-save.cjs tests/unit/product-page-rsc.cjs tests/unit/product-page-browser.cjs tests/unit/product-topping-editor-browser.cjs tests/unit/tilvalg-admin-browser.cjs tests/unit/menu-products.cjs tests/unit/public-option-contract.cjs tests/unit/location-catalog-access.cjs tests/unit/tilvalg-catalog-719.cjs tests/unit/tilvalg-cart-choices.cjs tests/unit/topping-condition-validation.cjs tests/unit/topping-conditions.cjs tests/unit/topping-options.cjs tests/unit/menu-payload.cjs tests/unit/combo-modifiers.cjs",
  "needs": [],
  "domains": ["storefront", "checkout"]
 },
 {
  "name": "Storefront cart, upsell and catalog regression (#972)",
  "source": "local-ci",
  "run": "node --test --test-concurrency=1 tests/unit/ashiqs-correction-plan.cjs tests/unit/cart-browser.cjs tests/unit/deferred-storefront.cjs tests/unit/esmeralda-combo-dip-migration.cjs tests/unit/esmeralda-combo-migration.cjs tests/unit/esmeralda-v2-host.cjs tests/unit/location-header-browser.cjs tests/unit/menu-toolbar-hydration-browser.cjs tests/unit/option-presentation.cjs tests/unit/order-flow-71.cjs tests/unit/product-options-recovery-browser.cjs tests/unit/public-read-recovery.cjs tests/unit/storefront-consent-browser.cjs tests/unit/storefront-seo.cjs tests/unit/tilvalg-measurement.cjs tests/unit/time-slots-closing.cjs tests/unit/upsell-before-cart.cjs tests/unit/upsell-form-data.cjs tests/unit/upsell-linked-options.cjs tests/unit/upsell-preload.cjs tests/unit/upsell-request-cache.cjs tests/unit/upsell-sequence.cjs",
  "needs": [],
  "domains": ["storefront", "checkout"]
 },
 {
  "name": "Checkout discounts, promotions and free checkout regression (#972)",
  "source": "local-ci",
  "run": "node --test --test-concurrency=1 tests/unit/automatic-discounts.cjs tests/unit/discounts-972.cjs tests/unit/checkout-failure-diagnostics.cjs tests/unit/checkout-identity-errors-593.cjs tests/unit/discount-conflict-192.cjs tests/unit/legacy-promotion-details.cjs tests/unit/native-free-checkout-integration.cjs tests/unit/native-free-checkout.cjs tests/unit/native-free-recovery.cjs tests/unit/newsletter-discount.cjs tests/unit/orphaned-promotion-scope.cjs tests/unit/promotion-187-browser.cjs tests/unit/promotion-209-187.cjs tests/unit/promotion-212-browser.cjs tests/unit/promotion-212.cjs tests/unit/promotion-qa-209.cjs",
  "needs": [],
  "domains": ["checkout", "storefront"]
 },
 {
  "name": "Stripe checkout, payment and guest receipt regression (#972)",
  "source": "local-ci",
  "run": "node --test tests/unit/guest-receipt-delivery-estimate.cjs tests/unit/payment-guest-receipt.cjs tests/unit/payment-heartbeat.cjs tests/unit/storefront-v2-payment.cjs tests/unit/stripe-merchant-pinning.cjs tests/unit/stripe-pinned-checkout-flow.cjs",
  "needs": [],
  "domains": ["payments", "checkout", "receipts"]
 },
 {
  "name": "Delivery quotes, pricing and checkout regression (#972)",
  "source": "local-ci",
  "run": "node --test --test-concurrency=1 tests/unit/delivery-adoption.cjs tests/unit/delivery-checkout-cancel.cjs tests/unit/delivery-customer-failure.cjs tests/unit/delivery-customer-quote.cjs tests/unit/delivery-customer-wolt-authority.cjs tests/unit/delivery-geoapify-budget.cjs tests/unit/delivery-geoapify-qa.cjs tests/unit/delivery-geoapify-routing.cjs tests/unit/delivery-geoapify-runtime.cjs tests/unit/delivery-google-routing.cjs tests/unit/delivery-method-labels-browser.cjs tests/unit/delivery-method-labels.cjs tests/unit/delivery-modal-state.cjs tests/unit/delivery-native-checkout.cjs tests/unit/delivery-preview-route-cache.cjs tests/unit/delivery-price-preview-route.cjs tests/unit/delivery-pricing-independent.cjs tests/unit/delivery-pricing.cjs tests/unit/delivery-provider-contract.cjs tests/unit/delivery-public-schedule-server.cjs tests/unit/delivery-public-schedule.cjs tests/unit/delivery-queries.cjs tests/unit/delivery-quote-binding.cjs tests/unit/delivery-quote-diagnostics.cjs tests/unit/delivery-quote-performance.cjs tests/unit/delivery-quote-reuse.cjs tests/unit/delivery-quote-service.cjs tests/unit/delivery-quote-store.cjs tests/unit/delivery-readonly-draft.cjs tests/unit/delivery-restaurant-cache.cjs tests/unit/delivery-restaurant-schedule.cjs tests/unit/delivery-routing-attribution.cjs tests/unit/delivery-routing-coverage.cjs tests/unit/delivery-runtime-configured.cjs tests/unit/delivery-stripe-modes.cjs tests/unit/delivery-tariff-preview.cjs tests/unit/delivery-test-provider.cjs tests/unit/managed-delivery-checkout-ui-browser.cjs",
  "needs": [],
  "domains": ["checkout", "orders"]
 },
 {
  "name": "Delivery booking, Wolt and merchant delivery regression (#972)",
  "source": "local-ci",
  "run": "node --test --test-concurrency=1 tests/unit/delivery-acceptance-print.cjs tests/unit/delivery-booking-server.cjs tests/unit/delivery-booking-state.cjs tests/unit/delivery-cancellation.cjs tests/unit/delivery-dispatch-route.cjs tests/unit/delivery-dispatcher.cjs tests/unit/delivery-event-server.cjs tests/unit/delivery-event-state.cjs tests/unit/delivery-management-secrets.cjs tests/unit/delivery-management-wolt.cjs tests/unit/delivery-merchant-management.cjs tests/unit/delivery-merchant-runtime.cjs tests/unit/delivery-merchant-ui-browser.cjs tests/unit/delivery-native-lifecycle.cjs tests/unit/delivery-navigation.cjs tests/unit/delivery-platform-management.cjs tests/unit/delivery-refund-worker.cjs tests/unit/delivery-route-receipt.cjs tests/unit/delivery-settings-ui-browser.cjs tests/unit/delivery-settings.cjs tests/unit/delivery-tracking.cjs tests/unit/delivery-wolt-binding.cjs tests/unit/delivery-wolt-inbox.cjs tests/unit/delivery-wolt-reconciliation.cjs tests/unit/next-after-dispatch-lifecycle.cjs tests/unit/wolt-booking.cjs tests/unit/wolt-config.test.cjs tests/unit/wolt-drive-operations.cjs tests/unit/wolt-parcel-details.cjs tests/unit/wolt-provider.cjs tests/unit/wolt-quotes.cjs tests/unit/wolt-webhooks.cjs",
  "needs": [],
  "domains": ["checkout", "orders", "printing"]
 },
 {
  "name": "Worldline payment lifecycle regression (#972)",
  "source": "local-ci",
  "run": "node --test tests/unit/worldline-admin-actions.cjs tests/unit/worldline-admin-settings.cjs tests/unit/worldline-api-key.cjs tests/unit/worldline-callback-completion.cjs tests/unit/worldline-callback-ingress.cjs tests/unit/worldline-callback.cjs tests/unit/worldline-capacity-release-identity.cjs tests/unit/worldline-checkout.cjs tests/unit/worldline-client.cjs tests/unit/worldline-delivery-acceptance.cjs tests/unit/worldline-delivery-dispatcher.cjs tests/unit/worldline-delivery-recovery.cjs tests/unit/worldline-delivery-refund.cjs tests/unit/worldline-expiry-queue.cjs tests/unit/worldline-expiry.cjs tests/unit/worldline-managed-checkout.cjs tests/unit/worldline-managed-lifecycle.cjs tests/unit/worldline-managed-operation-authority.cjs tests/unit/worldline-money-lifecycle.cjs tests/unit/worldline-operations.cjs tests/unit/worldline-response-diagnostics.cjs tests/unit/worldline-return.cjs tests/unit/worldline-save-results.cjs tests/unit/worldline-settings.cjs tests/unit/worldline-settlement.cjs tests/unit/worldline-stale-holds.cjs tests/unit/worldline-verification.cjs",
  "needs": [],
  "domains": ["payments", "checkout", "orders"]
 },
 {
  "name": "Terminal, KDS and reprint regression (#972)",
  "source": "local-ci",
  "run": "node --test --test-concurrency=1 tests/unit/kds-employee-access.cjs tests/unit/kds-mobile-board.cjs tests/unit/kds-scope.cjs tests/unit/kds-settings-server.cjs tests/unit/kds-settings.cjs tests/unit/kitchen-clock.cjs tests/unit/location-terminal-login-browser.cjs tests/unit/location-terminal-operations.cjs tests/unit/merchant-reprint-browser.cjs tests/unit/merchant-reprint.cjs tests/unit/order-mail-diagnostics.cjs tests/unit/order-terminal-browser.cjs tests/unit/sold-out-route.cjs tests/unit/sold-out-server.cjs tests/unit/sold-out.cjs tests/unit/terminal-auth-contract.cjs tests/unit/terminal-auth-orders.cjs tests/unit/terminal-auth-security.cjs tests/unit/terminal-events-client.cjs tests/unit/terminal-events.cjs tests/unit/terminal-feed-browser.cjs tests/unit/terminal-portal-browser.cjs tests/unit/terminal-read.cjs tests/unit/terminal-ready-time.cjs tests/unit/terminal-status.cjs tests/unit/terminal-views-browser.cjs tests/unit/terminal-views.cjs",
  "needs": [],
  "domains": ["orders", "printing", "mail"]
 },
 {
  "name": "Admin access, scoped data and analytics regression (#972)",
  "source": "local-ci",
  "run": "node --test tests/unit/analytics-aggregation.cjs tests/unit/diagnostic-access.cjs tests/unit/native-selector-access.cjs tests/unit/scoped-data.cjs tests/unit/superadmin-promotion-pages.cjs",
  "needs": [],
  "domains": ["admin", "access"]
 },
 {
  "name": "Feedback, games and loyalty regression (#972)",
  "source": "local-ci",
  "run": "node --test --test-concurrency=1 tests/unit/feedback-external-review-flow.cjs tests/unit/feedback-external-review-settings.cjs tests/unit/feedback-google-client.cjs tests/unit/feedback-google-import.cjs tests/unit/feedback-google-manual.cjs tests/unit/feedback-rating-browser.cjs tests/unit/games-dashboard-filter.cjs tests/unit/games-omnisend.cjs tests/unit/games-product-redemption.cjs tests/unit/games-scratch-card.cjs tests/unit/loyalty-internal.cjs tests/unit/merchant-game-redemption.cjs tests/unit/stamp-celebration-browser.cjs tests/unit/stamp-celebration.cjs",
  "needs": [],
  "domains": ["feedback", "games", "loyalty"]
 },
 {
  "name": "Test fixture and Firestore adapter regression (#972)",
  "source": "local-ci",
  "run": "node --test tests/unit/fixture-firestore-reference.cjs tests/unit/server-firestore-compat.cjs tests/unit/test-loader-isolation.cjs",
  "needs": [],
  "domains": ["core", "firestore"]
 },
 {
  "name": "Promotion and reservation regression (#206,",
  "source": "ui-tests",
  "run": "node --test tests/unit/stale-discount-holds-210.cjs tests/unit/promotion-qa-206-219.cjs tests/unit/qa-218-187.cjs tests/unit/brand-subdomains-12.cjs",
  "needs": [],
  "domains": ["checkout"]
 },
 {
  "name": "Printer credential controls and one-time delivery regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-device-credentials-ui.cjs tests/unit/printing-connection-setup.cjs tests/unit/printing-connection-setup-http.cjs tests/unit/printing-connection-status.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Supervised pilot operator controls browser regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-pilot-controls-browser.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Supervised purchase printing regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-manual-*.cjs tests/unit/printing-pilot-status.cjs tests/unit/printing-order-test-policy.cjs tests/unit/printing-order-test-control-http.cjs tests/unit/printing-ordinary-native.cjs tests/unit/printing-order-test-controls-browser.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Dedicated printer action page regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-action-*.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Explicit printer activation browser regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-printer-activation-browser.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Printer routing editor and sample preview regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-routing-editor.cjs tests/unit/printing-routing-ui-browser.cjs",
  "needs": [],
  "domains": ["printing"]
 },
 {
  "name": "Core browser regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/printing-ui-browser.cjs tests/unit/merchant-payment-browser.cjs tests/unit/brand-location-browser.cjs tests/unit/opsfly-login-browser.cjs tests/unit/mpanel-launch-browser.cjs tests/unit/feedback-browser.cjs tests/unit/customer-form-browser.cjs tests/unit/customer-sync-actions-browser.cjs tests/unit/loyalty-admin-browser.cjs tests/unit/loyalty-portal-browser.cjs tests/unit/loyalty-counter-browser.cjs",
  "needs": [],
  "domains": ["core"],
  "always": true
 },
 {
  "name": "Real isolated browser login and native persistence proof",
  "source": "ui-tests",
  "run": "node scripts/local-qa/run-browser.cjs",
  "needs": ["qa-tools"],
  "domains": ["local-qa", "access", "printing"]
 },
 {
  "name": "Real isolated credential metadata and native persistence proof",
  "source": "ui-tests",
  "run": "QA0_CREDENTIAL_METADATA_PROOF=true node scripts/local-qa/run-backend.cjs",
  "needs": ["qa-tools"],
  "domains": ["local-qa", "printing"]
 },
 {
  "name": "Actual isolated pilot native transaction and one-shot delivery proof",
  "source": "ui-tests",
  "run": "node tests/local-qa/pilot-native-transaction.cjs --run",
  "needs": ["qa-tools"],
  "domains": ["local-qa", "printing"]
 },
 {
  "name": "Native intent fixture and launcher safety regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/local-qa-native-intent.cjs tests/unit/local-qa-native-intent-launcher.cjs",
  "needs": [],
  "domains": ["local-qa"]
 },
 {
  "name": "Real isolated atomic settlement and replay proof",
  "source": "ui-tests",
  "run": "node scripts/local-qa/run-native-intents.cjs",
  "needs": ["qa-tools"],
  "domains": ["local-qa", "payments", "checkout", "printing"]
 },
 {
  "name": "QR module behavior, scope and browser regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/qr-*.cjs",
  "needs": [],
  "domains": ["qr"]
 },
 {
  "name": "QR menu card admin and public page browser regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/menu-card-admin.cjs tests/unit/menu-card-admin-browser.cjs tests/unit/product-save-browser.cjs tests/unit/menu-card-public.cjs tests/unit/menu-card-browser.cjs",
  "needs": [],
  "domains": ["menu-card"]
 },
 {
  "name": "Games editor browser regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/games-editor-browser.cjs",
  "needs": [],
  "domains": ["games"]
 },
 {
  "name": "Shared admin access and filter regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/marketing-layout-boundary.cjs tests/unit/endpoint-audit.cjs tests/unit/settings-access.cjs tests/unit/system-cleanup.cjs tests/unit/access-navigation.cjs tests/unit/printing-ui-page.cjs tests/unit/merchant-admin-portal.cjs tests/unit/admin-sales-filters.cjs tests/unit/admin-loading.cjs tests/unit/admin-mobile-header.cjs",
  "needs": [],
  "domains": ["admin", "access"],
  "always": true
 },
 {
  "name": "Shared admin visual regression",
  "source": "ui-tests",
  "run": "node --test tests/unit/admin-overview-browser.cjs tests/unit/system-settings-browser.cjs",
  "needs": [],
  "domains": ["admin"]
 },
 {
  "name": "Club campaign service and browser regressions",
  "source": "ui-tests",
  "run": "node --test --test-concurrency=1 tests/unit/loyalty-signup-notifications.cjs tests/unit/loyalty-signup-notifications-browser.cjs tests/unit/loyalty-campaign-bonus.cjs tests/unit/loyalty-campaign-admin.cjs tests/unit/loyalty-club-signup-integration.cjs tests/unit/loyalty-profile.cjs tests/unit/club-promotion-rules.cjs tests/unit/club-checkout.cjs tests/unit/checkout-availability.cjs tests/unit/loyalty-benefits-browser.cjs tests/unit/loyalty-campaign-admin-browser.cjs tests/unit/loyalty-club-admin-summary.cjs tests/unit/loyalty-club-overview-row.cjs tests/unit/loyalty-club-admin-browser.cjs tests/unit/loyalty-profile-browser.cjs",
  "needs": [],
  "domains": ["loyalty", "checkout", "mail"]
 },
 {
  "name": "Esmeralda homepage Club promotion browser regressions",
  "source": "ui-tests",
  "run": "node --test tests/unit/club-homepage-browser.cjs",
  "needs": [],
  "domains": ["website", "loyalty"]
 },
 {
  "name": "Esmeralda website payload, policy and consent regressions",
  "source": "ui-tests",
  "run": "node --test tests/unit/esmeralda-public-host.cjs tests/unit/web-design-preview.cjs tests/unit/website-tracking-policy.cjs tests/unit/website-consent.cjs tests/unit/website-consent-payload.cjs tests/unit/website-contact-payload.cjs tests/unit/website-critical-bootstrap.cjs tests/unit/website-footer-booking-label.cjs tests/unit/website-home-delivery.cjs tests/unit/website-menu-filter.cjs tests/unit/website-performance-payload.cjs tests/unit/website-response-encoding.cjs tests/unit/website-landing-repairs.cjs tests/unit/website-seo-meta.cjs tests/unit/website-content-fixes.cjs tests/unit/website-light-design.cjs tests/unit/website-light-offers.cjs tests/unit/website-light-products.cjs tests/unit/website-light-info.cjs tests/unit/website-light-menu.cjs tests/unit/website-light-seo.cjs\npython3 -m unittest discover -s tests/unit -p 'test_preview_*.py'\nnode scripts/test-mpanel-host.cjs",
  "needs": [],
  "domains": ["website", "tracking"],
  "inputs": ["tests/unit/test_preview_*.py", "preview/**", "mpanel/**"]
 },
 {
  "name": "Esmeralda website browser regressions",
  "source": "ui-tests",
  "run": "node --test --test-concurrency=1 tests/unit/website-consent-browser.cjs tests/unit/website-footer-booking-label-browser.cjs tests/unit/website-home-delivery-browser.cjs tests/unit/website-menu-filter-browser.cjs tests/unit/website-performance-browser.cjs tests/unit/website-landing-repairs-browser.cjs tests/unit/website-light-design-browser.cjs tests/unit/website-light-info-browser.cjs tests/unit/website-light-menu-browser.cjs",
  "needs": [],
  "domains": ["website"]
 },
 {
  "name": "Orderfly marketing landing browser regressions",
  "source": "ui-tests",
  "run": "node --test tests/unit/orderfly-landing-browser.cjs tests/unit/root-order-entry.cjs",
  "needs": [],
  "domains": ["landing"]
 },
 {
  "name": "Personal discount card service and browser regressions",
  "source": "ui-tests",
  "run": "node --test --test-concurrency=1 tests/unit/discount-card-*.cjs",
  "needs": [],
  "domains": ["loyalty", "checkout"]
 },
 {
  "name": "Build",
  "source": "ui-tests",
  "run": "npm run build",
  "needs": [],
  "domains": ["build"],
  "always": true
 },
 {
  "name": "Esmeralda website HTTP regressions",
  "source": "ui-tests",
  "run": "node --test --test-concurrency=1 tests/unit/esmeralda-public-host-http.cjs tests/unit/web-design-preview-http.cjs tests/unit/storefront-static-assets.cjs",
  "needs": [],
  "domains": ["website"]
 },
 {
  "name": "node --test tests/unit/funnel-tracking.cjs tests/unit/invoic",
  "source": "funnel-regression",
  "run": "node --test tests/unit/funnel-tracking.cjs tests/unit/invoice-attribution.cjs tests/unit/tracking-consent.cjs",
  "needs": [],
  "domains": ["tracking", "checkout"]
 },
 {
  "name": "node --test tests/unit/vendor-tracking-browser.cjs",
  "source": "funnel-regression",
  "run": "node --test tests/unit/vendor-tracking-browser.cjs",
  "needs": [],
  "domains": ["tracking"]
 },
 {
  "name": "node --test tests/unit/admin-loading.cjs tests/unit/analytic",
  "source": "funnel-regression",
  "run": "node --test tests/unit/admin-loading.cjs tests/unit/analytics-loading-browser.cjs",
  "needs": [],
  "domains": ["admin", "tracking"]
 },
 {
  "name": "node --test tests/unit/cookie-consent-management.cjs tests/u",
  "source": "funnel-regression",
  "run": "node --test tests/unit/cookie-consent-management.cjs tests/unit/cookie-consent-browser.cjs",
  "needs": [],
  "domains": ["tracking"]
 },
 {
  "name": "node --test tests/unit/commerce-p2-browser.cjs tests/unit/ch",
  "source": "funnel-regression",
  "run": "node --test tests/unit/commerce-p2-browser.cjs tests/unit/checkout-browser.cjs tests/unit/brand-tracking-browser.cjs",
  "needs": [],
  "domains": ["checkout", "storefront", "tracking"]
 },
 {
  "name": "node --test tests/unit/platform-firestore-preparation.mjs te",
  "source": "platform-firestore-rules",
  "run": "node --test tests/unit/platform-firestore-preparation.mjs tests/unit/firestore-operations.mjs tests/unit/delete-e2e-test-orders.mjs",
  "needs": [],
  "domains": ["firestore"]
 },
 {
  "name": "npm ci --prefix tests/firestore",
  "source": "platform-firestore-rules",
  "run": "npm ci --prefix tests/firestore",
  "needs": [],
  "domains": ["firestore"],
  "inputs": ["tests/firestore/**"]
 },
 {
  "name": "npm test --prefix tests/firestore",
  "source": "platform-firestore-rules",
  "run": "npm test --prefix tests/firestore",
  "needs": [],
  "domains": ["firestore"],
  "inputs": ["tests/firestore/**"]
 },
 {
  "name": "Verify read-only probe safeguards",
  "source": "qr-acceptance",
  "run": "node --test tests/unit/qr-retention-readiness.cjs",
  "needs": [],
  "domains": ["qr"]
 },
 {
  "name": "Actual native QR login, scans, analytics, history and browser download, twice",
  "source": "qr-acceptance",
  "run": "node tests/local-qa/qr-run.cjs",
  "needs": ["qa-tools"],
  "domains": ["qr", "local-qa"]
 }
];
