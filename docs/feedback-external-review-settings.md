# External review invitation settings

Related tasks: #774 (coordinator), #775 (settings).

The existing `feedbackSettings/{brandId}` document stores:

| Field | Default | Validation / meaning |
| --- | --- | --- |
| `externalReviewsEnabled` | `false` | Boolean, independent from mail and public-review publishing settings |
| `googleReviewUrl` | empty | Optional approved HTTPS Google review/maps URL, max 2048 characters |
| `trustpilotReviewUrl` | empty | Optional approved HTTPS Trustpilot review/evaluate URL, max 2048 characters |

Settings are edited per brand at `/superadmin/feedback/settings`. Existing `feedback:view`, `feedback:edit`, brand ownership and server authorization remain authoritative. The write transaction validates the effective settings and requires at least one valid URL when enabled, including partial updates. `updatedAt` and `updatedBy` retain their existing audit semantics. Disabling preserves the configured links. No migration or production data write is needed; existing brands default to disabled.

`externalReviewSettingsSchema` validates writes. `externalReviewSettings(raw)` returns safe defaults if stored configuration is invalid. `externalReviewLinks(raw)` returns the configured provider links if enabled and at least one link exists. The customer's rating is not an input. A stored `externalReviewsMinRating` from releases before 1.32.1 is ignored.

Links accept explicit hosts only. Google: `g.page/r/{id}/review`, `maps.app.goo.gl/{id}`, `goo.gl/maps/{id}`, `search.google.com/local/writereview?placeid=...`, and `/maps` paths on google.com/www.google.com/google.dk/www.google.dk/maps.google.com. Trustpilot: `/review/{business}` or `/evaluate/{business}` on trustpilot.com/www.trustpilot.com/dk.trustpilot.com. Credentials, non-HTTPS schemes, nonstandard ports, fragments, hostname lookalikes and generic Google redirect endpoints are rejected. Shortlink destination ownership cannot be proven from syntax; administrators must use their own business's review link.

The customer flow is handled by #776. That function is shared by the authoritative submission path and thank-you presentation. It must never trust a client-supplied brand. Feedback persistence and optional review invitation are separate outcomes: review links are only presented after successful feedback storage, with no automatic submission to either provider.

Google and Trustpilot prohibit selectively soliciting reviews based on positive feedback. The earlier score filter was removed by owner decision on 2027-01-01, so every customer sees the invitation. No concealment, automatic reviews, incentives or review-content manipulation is implemented.

Validation: `node --test tests/unit/feedback-external-review-settings.cjs` covers defaults, the ignored old threshold, provider URLs, invalid stored data, authenticated brand-scoped persistence and rejected partial updates. `feedback-browser.cjs` provides real Chromium settings-flow regression coverage with synthetic database/auth fixtures. These tests do not verify production login, business link destinations or live customer submissions. Release follows current-head independent review and green CI, serial merge/deploy, actual commit verification and separate live acceptance.
