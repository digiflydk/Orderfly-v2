# Quality/feedback – core flow follow-up #102

Opdateret 9. september 2026. Denne opfølgning bygger på #88 og gør det prioriterede testflow sammenhængende: brandvalg af aktivt skema, invitation, svar, reminder, moderation/offentlig visning samt central transaktionel mail gennem mPanel/Mailtrap. Eksisterende feedback, produkter og spørgeskemaer migreres eller slettes ikke automatisk.

## Leveret i koden

| Område | Adfærd |
| --- | --- |
| Spørgeskemaer | Samme kanoniske Admin SDK-samling til opret/list/redigér; dokument-ID er autoritativt; sikker timestamp-serialisering. Serverskema afviser tomme/ugyldige spørgsmål, dublerede/reserverede ID'er og ugyldige valgmuligheder/min/max. Oprettelsesdato bevares. |
| Aktivering | Transaktion med fælles låsedokument afviser konfliktende aktive versioner for sprog + pickup/delivery/booking. Et aktivt, sprogkompatibelt skema kan derefter vælges eksplicit pr. brand i Feedbackindstillinger. Uden valg bruges den hidtidige deterministiske standard. |
| Kundesvar | Autoritative spørgsmål, kilde/kunde/brand og oplevelsestype valideres på serveren. Numeriske svar accepterer heltal eller ikke-tomme numeriske strenge, som normaliseres og kontrolleres mod skalaens grænser; ægte NPS=0 bevares. Påkrævede svar og valgmuligheder valideres. Formularindhold bevares ved fejl. |
| Dubletter | Deterministisk feedback-ID pr. brand/kildetype/kilde; transaktion respekterer også gamle ordresvar. Invitationens forbrug og eventuel tak-mail gemmes i samme transaktion som svaret. |
| Adgang | Fælles serververificeret Orderfly-session (Opsfly eller Firebase). Aktuelle centrale rettigheder og brandgrænser kontrolleres ved hver adgang; intet ekstra feedbacklogin. |
| Moderation | Strengt feltskema; eksisterende post og brandadgang kræves. Private svar, offentlig projektion og moderationsaudit opdateres atomisk. Audit indeholder aktør, brand, feedback-ID, handling, feltnavne og tidspunkt; ingen notetekst. |
| Kvalitetsrapport | `/superadmin/feedback/report`: periode, brand, lokation, onlineordre/restaurantbesøg, svarantal, rating, NPS, lave ratings, lokationssammenligning, udvikling pr. dag, CSV og udskrift. Kun aggregater sendes til rapportklienten. |
| Offentlig visning | `/{brandSlug}/{locationSlug}/reviews`: kun godkendte projektioner fra den aktive lokation og det aktive brand. Brandets offentlig-visning-indstilling er fra som standard. Menulink vises først efter aktivering. |
| Feedbackmail | Varig kø til manuel/automatisk invitation, højst én påmindelse og tak efter svar. Adapteren sender en afgrænset request til mPanels centrale notification-kø; Mailtrap-token og skabeloner ejes dér. Ingen simuleret succes. |
| Ordrebekræftelse | Betalingssettlement opretter atomisk én varig bekræftelsesjob. Samme worker og mPanel-afsenderprofil bruges uden at gøre providerlevering til en del af den autoritative betaling. |
| Andre læsere | Kundehistorikkens feedbacksektion bruger samme adgangskontrol og en lille DTO. Dashboardets feedbacktal kommer fra den beskyttede rapport; utilgængeligt tal vises som N/A. Det gamle debug-endpoint returnerer 404 uden databaselæsning. |

## Adgang og afgrænsning

Feedback bruger `verifiedOrderflyIdentity()` fra den fælles administration. Opsfly-sessioner kontrolleres mod den aktive native session; Firebase-sessioner kontrolleres med revokation. Den verificerede identitet sendes til den centrale authority med provider og organisation intakt.

- Centrale superbrugere har adgang til alle brands og globale spørgeskemaer.
- Andre brugere kræver den konkrete `orderfly.feedback:view` eller `orderfly.feedback:edit`-rettighed med branddækkende grant. Lokationsbegrænsede grants giver ikke adgang til det branddækkende feedbackmodul.
- Globale spørgsmål kræver superbruger; en brand-editor kan ikke ændre dem.
- Manglende/ugyldig session fører til `/admin-login`. En logget ind bruger uden feedbackrettigheder får adgang afvist.
- `/feedback-admin/login` er kun en viderestilling til `/superadmin/feedback`. Den tidligere særskilte formular er fjernet. Det gamle session-API bevares kompatibelt med samme origin-, token- og rettighedskontrol.
- `ORDERFLY_FEEDBACK_ACCESS` og `ORDERFLY_FEEDBACK_TEST_ACCESS` giver ingen adgang og må ikke bruges som omgåelse.
- Audit bevarer Firebase UID for eksisterende Firebase-brugere. Opsfly-handlinger bruger den centrale `actorId`, der entydigt inkluderer provider og organisation i principalnøglen.

## Rapportdefinitioner

- Periode følger `receivedAt` i `Europe/Copenhagen`, inklusive hele slutdatoen og korrekt sommer-/vintertid. Standard: seneste 30 kalenderdage; højst 366 dage.
- Rating: gennemsnit af gyldige stjernesvar (1–5) i hver besvarelse, derefter gennemsnit af de enkelte besvarelser. Hver besvarelse vægter lige. Gamle numeriske ratings bruges som fallback; manglende/0 tæller ikke som en rating.
- NPS: `100 × (antal 9–10 − antal 0–6) / antal gyldige NPS-svar`. 7–8 er passive og indgår i nævneren. Ved flere NPS-spørgsmål bruges det første gyldige svar. Manglende/ugyldige svar tæller ikke som nul.
- Lave ratings: besvarelser med samlet rating højst 2. Det er en rapportindikator, ikke et automatisk opfølgningssystem.
- Alle private besvarelser i det valgte udsnit tæller med, uanset offentlig godkendelse. Manglende dato udelades; ugyldig lokation fremgår særskilt og medtages i totalen.
- Ved over 5.000 svar afvises rapporten med besked om et mindre udsnit; der vises ikke KPI'er fra et tavst afkortet datasæt. Flerbrandsforespørgsler læser højst 5.001 pr. tildelt brand før samlet kontrol.
- CSV indeholder total og lokationsaggregater, periode og gyldige svarantal; ingen kundedata eller kommentarer. Celler beskyttes mod formelfortolkning.
- Svarprocent vises ikke. En accepteret besked i mPanels kø beviser ikke leveret mail, og gamle invitationer har ingen sammenlignelig historik. Det må ikke præsenteres som en målt leverings- eller svarprocent.

## Offentlige anmeldelser

Publicering kræver både eksplicit godkendelse af den enkelte anmeldelse og `feedbackSettings/{brandId}.publicReviewsEnabled = true`. Gamle `showPublicly`-flag publiceres ikke automatisk: der kræves godkendelsesmetadata og en ny projektion.

`publicFeedbackReviews/{feedbackId}` indeholder kun brand/lokation, visningsnavn, offentlig tekst, rating, modtagelsesdato og godkendelsesdato. Den offentlige DTO udelader også de interne referencefelter. Offentlige læsninger går ikke til `customers` eller private `feedback`-dokumenter.

Nye godkendelser er anonyme som standard. En editor kan eksplicit vælge fornavn; kun kundens første navn fra samme brand bruges. Der findes et særskilt felt til offentlig tekst. E-mails, URL'er og talmønstre fjernes automatisk, men editor skal stadig kontrollere fri tekst for personoplysninger. Original kommentar og interne noter forbliver private.

Visningen er et kurateret udvalg, hvilket fremgår på siden. Højst 20 anmeldelser pr. side med stabil dokument-ID-baseret pagination. Det er ikke en påstand om kronologisk sortering. Skjul/slet fjerner projektionen atomisk. Deaktivering af brand/lokation/offentlig visning skjuler siden ved næste forespørgsel; ingen offentlig cache skal bevare tidligere indhold.

## Mailforløb

1. En manuel invitation kræver feedback-editoradgang til ordren. Automatisk ordrekø dannes idempotent ved opdatering til `Completed`/`Delivered`; den er en systemsideeffekt og kræver ikke en særskilt feedbacksession. Andre ordreopdateringer bliver ikke gjort afhængige af mailkøen.
2. Ordren skal være betalt og gennemført, uden registreret refundering. Kunde og lokation skal høre til brandet, og der skal være et aktivt spørgeskema på det valgte sprog.
3. Nye ordreinvitationer har HMAC-signeret token, 30 dages udløb og en serverregistreret kilde. Gamle `orderId`/`customerId`-links bevares for kompatibilitet, men kræver nu også gennemført/betalt ordre ved visning og gemning. De gamle links er stadig ikke signerede; en overgang/dato for lukning kræver en særskilt aftale.
4. Bookingintegrationens eksisterende maskinautentificerede invitation kan oprette et job, hvis automatik er aktiveret. Ventetid regnes fra `starts_at`. Integrationens tilbagekaldelse/udløb respekteres. Det er ikke selvstændigt bevis for fysisk fremmøde; aflyste bookinger skal tilbagekaldes af integrationen.
5. Worker kontrollerer brand/lokation, kilde, svarstatus og en gyldig e-mail på kunden. Feedbackinvitationen behandles som kommunikation om den gennemførte oplevelse og er teknisk adskilt fra nyhedsbrev/retention; marketing-samtykke ændres ikke. Workeren sender kun en afgrænset, server-til-server besked til mPanels Orderfly-endpoint; mPanel ejer Mailtrap-token, afsenderprofil, skabelon og endelig leveringsstatus.
6. Højst én invitation og én påmindelse registreres pr. kilde. Påmindelse oprettes atomisk med registrering af accepteret invitation og stoppes efter svar, afmelding, deaktivering eller ugyldig kilde. Valg af nul påmindelser stopper også en allerede planlagt påmindelse.
7. Tak-mail registreres atomisk med et svar, når indstillingen er aktiv og der findes en gyldig invitation. Den sender ikke et nyt feedbacklink.

Indstillinger pr. brand: mail til/fra, automatisk invitation til/fra, ventetid 0–168 timer, sprog da/en, 0 eller 1 påmindelse, påmindelse efter 24–336 timer samt tak til/fra. Alt er fra som standard. Ændring af ventetid flytter ikke allerede planlagte jobs. Slås automatik fra, stoppes nye automatiske jobs; brug mail til/fra for at stoppe al endnu ikke afsendt mail.

### Tilstande og genforsøg

`pending` → `preparing` (120 sekunders lease) → `dispatching` → `accepted` / `failed` / `uncertain`. Uegnede modtagere/kilder bliver `suppressed`.

- `accepted` betyder kun, at mPanel har accepteret beskeden i sin centrale kø. Det er ikke dokumentation for e-maillevering; den endelige Mailtrap-status kontrolleres i mPanel, og `autoResponseSent` sættes ikke på dette grundlag.
- HTTP 429 genforsøges højst tre gange. Permanente afvisninger kræver kontrol. Timeout, netværksfejl, HTTP 5xx eller tabt worker under afsendelse bliver `uncertain` og sendes ikke automatisk igen.
- Før afsendelse genforsøges midlertidige Firestore-læsefejl højst tre gange. mPanel HTTP 429 kan genforsøges; permanente adgangs- og valideringsfejl afsluttes uden automatisk genforsøg. Denne regel ændrer ikke håndteringen efter en mulig afsendelse.
- En udløbet `preparing`-lease kan overtages; en udløbet `dispatching`-lease må ikke føre til blind genafsendelse.
- Orderfly bruger varig kø, lease og deterministisk idempotensnøgle. Et usikkert resultat kræver menneskelig kontrol på tværs af Orderfly-jobbet og mPanels notification-log. Settings viser job-ID til opslag samt højst 50 nylige feedbackjobs pr. brand, uden mailadresse eller invitationstoken.
- Manuel genstart kræver editoradgang og eksplicit bekræftelse af, at udbyderen ikke har modtaget hændelsen. Handlingens aktør/tid gemmes. Accepterede eller aktive jobs kan ikke genstartes på denne måde.

Udbyderkontrakten er mPanels beskyttede Orderfly-endpoint fra den koordinerede mPanel-opgave. Adapteren sender kun allow-listede skabelonnøgler, modtager, locale, relateret entitet, idempotensnøgle og afgrænsede variabler. Skabelonerne er `orderfly.order.confirmation`, `orderfly.feedback.invitation`, `orderfly.feedback.reminder` og `orderfly.feedback.thank_you`. Mailtrap-kald og API-token findes aldrig i Orderfly.

## Releasekonfiguration – skal udføres af releaseansvarlig

Ingen af nedenstående runtimeændringer er udført fra Work.

| Konfiguration | Krav |
| --- | --- |
| Data/Auth | Eksisterende **orderfly-39325**; må ikke flyttes til App Hosting-projektet |
| Hosting | Eksisterende **orderfly-v21-10334086-b3076**; produktbilledlager fra #90 bevares uændret |
| `ORDERFLY_FEEDBACK_ACCESS` | Udfaset; ignoreres. Brug den centrale adgangspolitik. |
| `ORDERFLY_FEEDBACK_TEST_ACCESS` | Udfaset; ignoreres. Ingen test-bypass. |
| `ORDERFLY_NOTIFICATION_ENDPOINT` | Fast server-runtimeværdi: `https://bdemvarwpfcxyczunchx.supabase.co/functions/v1/orderfly-notification-enqueue`; ingen query/hash eller browseradgang |
| `ORDERFLY_NOTIFICATION_ORGANIZATION_ID` | Fast server-runtimeværdi: `aaa94d25-3ca6-4ebf-a673-164608db6c55` for Esmeralda Pizza & Restaurant |
| `ORDERFLY_NOTIFICATION_SECRET` | Refererer i `apphosting.yaml` til den eksisterende Secret Manager-secret `ORDERFLY_ESMERALDA_INTEGRATION_SECRET`; værdien kopieres ikke og eksponeres aldrig i browser/Git |
| `ORDERFLY_FEEDBACK_TOKEN_SECRET` | Tilfældig hemmelig værdi på mindst 32 tegn; rotation ugyldiggør gamle signerede ordrelinks |
| `ORDERFLY_FEEDBACK_WORKER_SECRET` | Separat tilfældig hemmelig værdi på mindst 32 tegn til worker; aldrig i browser eller Git |
| `ORDERFLY_FEEDBACK_ORIGIN` | Valgfri betroet HTTPS-origin uden sti; standard `https://orderfly.dk` |
| Worker heartbeat | POST `/api/internal/feedback/send`, `Authorization: Bearer <worker-secret>`. Den eksisterende mPanel notification-worker må alternativt bruge den fælles `ORDERFLY_NOTIFICATION_SECRET`, så dens eksisterende Supabase Cron kan behandle feedback- og ordrebekræftelsesjobs uden en ekstra scheduler. Ingen automatisk historisk backfill. |
| mPanel/Mailtrap | mPanel #263 genbruger Esmeraldas aktive `info@esmeraldapizza.com`-afsender og eksisterende Vault-token, fire skabeloner, beskyttet enqueue-endpoint og synlig leveringsstatus. En accepteret enqueue er ikke leveringsbevis. |
| Firestore-indexer | Flet de nødvendige indexer fra `docs/feedback-firestore-indexes.json` ind i projektets eksisterende konfiguration. Erstat ikke de eksisterende indexer. |
| Firestore-regler | Verificér at browserklienter ikke kan læse/skrive private feedbackdata, grants, settings, invitationer, mailjobs, audit eller offentlige projektioner direkte. Serverruter bruger Admin SDK. En bred eksisterende allow-regel kan ikke ophæves med en snæver deny-regel; gennemgå den samlede regelsamling. |

Samlinger: `feedback`, `feedbackQuestionsVersion`, `feedbackConfiguration`, `feedbackSettings`, `feedbackInvitations`, `feedbackMailJobs`, `orderNotificationJobs`, `feedbackModerationAudit`, `publicFeedbackReviews`, samt eksisterende `integrationFeedbackInvitations`. Verificér også eksisterende single-field-indexer for de brugte filter-/sorteringsfelter.

Aktivér først mail for et brand, når konfiguration, relevante spørgeskemaer og skabeloner er godkendt. Offentlig visning og mail er separate indstillinger; rapport/moderation kræver ikke aktiveret mail.

## Målrettet validering

- `npm run typecheck`: bestået.
- `node --test tests/unit/feedback-readiness.cjs tests/unit/feedback-report-public.cjs tests/unit/feedback-mail.cjs tests/unit/promotion-review.cjs`: **72/72**.
- `CART_CHROMIUM_PATH=/path/to/chromium node --test tests/unit/feedback-browser.cjs`: **10/10**.
- Den eksisterende Esmeralda-feedbackintegration er dækket af sin særskilte integrationssuite og ændres ikke af denne PR.

Browserne bruger de faktiske React-komponenter og serverhandlinger med syntetisk I/O og produktions-Tailwind; mobil 390 px og desktop 1280 px. Der testes opret/genåbn/redigér, bevaret kladde ved transportfejl, kundesvar, moderation og offentlig anonym visning/tilbagetrækning, rapportfiltre/CSV samt gemte mailindstillinger og eksplicit genstart. Serverfixtures tester adgang/brandgrænser, DST/NPS, publiceringsrollback, samtidige køkørsler, afmelding/svar-stop, tokenfejl, atomisk tak, timeout/429/5xx og workerautentificering.

Fixtures erstatter Firebase/mPanel/Mailtrap I/O. De beviser ikke produktions-IAM, distribuerede Firestore-låse, faktiske mailskabeloner eller e-maillevering. Ingen produktionsdata, mails/SMS, secrets, IAM, merge, deployment, bred CI-matrix eller workflow dispatch er udført.

## Resterende produktvalg og driftsaccept

- Spørgeskemaer er fortsat globale pr. sprog/oplevelse. Brand-/lokationsspecifikke skabeloner, fuld publicér/arkiv-model og historiske aktive konflikter kræver særskilt beslutning.
- Legacy unsigned ordrelinks, platformens øvrige adgangskontrol og Firestore-regler er udtrykkelige afgrænsninger; de må ikke beskrives som løst af modulsessionen.
- Indbakken læser alle svar inden for brugerens tilladte brands. Stor-skala inbox-pagination, opbevaringspolitik og automatisk opfølgning på lave ratings er ikke leveret her.
- Der er ikke bygget leveringswebhook, historisk kø-backfill eller en troværdig leveringsbaseret svarprocent.
- Før Done: uafhængigt review → PO-accept → releaseansvarlig merger/deployer → verificér fælles Opsfly-/Firebase-login uden ekstra feedbacklogin, korrekt aktøridentitet, afvisning af revokeret session ved næste request, afvisning på tværs af brands, rapport fra kendte svar, individuel godkendelse/tilbagetrækning og deaktiveret offentlig side. Kontrolleret mailtest skal bruge særskilt godkendt testmodtager og verificere Orderfly-job, mPanel-job **og** faktisk Mailtrap-mail.

Orderfly-issue #102 og den koordinerede mPanel-opgave forbliver åbne indtil den aftalte liveverifikation. Work merger eller deployer ikke sin egen PR.

## mPanel read-only order mail diagnostics (#109)

POST `/api/integrations/esmeralda/notifications/status` accepts the existing `x-esmeralda-integration-secret` and strict `{organization_id, brand_id, order_id}` input. The server fixes the currently supported Esmeralda binding to organization `aaa94d25-3ca6-4ebf-a673-164608db6c55` and brand `oeypKaMyYcQjIwaa1PtV`, checked against mPanel's active mapping during implementation. Adding another brand needs an explicit server-side binding. Runtime organization must match, and Admin SDK must address data project `orderfly-39325`.

Both Firestore reads filter brand and exact document ID with a limit of one. The confirmation job uses the same deterministic SHA256 key as settlement. A job whose order/location do not match is refused. Responses expose only payment/eligibility, notification readiness, state, attempts, allowlisted error codes and timestamps. Missing job is distinct from failed or uncertain; accepted is only mPanel acceptance, never inbox delivery. No recipient, credential, provider payload, or raw exception is returned. Responses are no-store.

This endpoint never sends, retries or mutates an order. It adds no scheduler, secret or database index migration. mPanel #267 adds the operator UI and a separate central delivery lookup. Deploy this endpoint before that UI; older servers show endpoint unavailable. Rollback reverts the endpoint release without data cleanup.

Verification: `npm run typecheck`; `node --test tests/unit/order-mail-diagnostics.cjs tests/unit/feedback-mail.cjs`. Diagnostics tests execute production route/helpers with isolated I/O fixtures, covering auth, unknown input, scope injection, wrong data project, absent jobs, uncertain/accepted state, eligibility, safe projection and no-store failures. Companion mPanel tests exercise desktop/mobile interaction. Production verification is a read-only lookup of ORD-416719, not another purchase or resend.

## Paid checkout confirmation outbox repair (#111)

A legacy confirmation endpoint updated `paymentStatus=Paid` independently, without the confirmation outbox or accounting transaction. Subsequent webhook processing returned immediately for Paid orders, so a missing job could never be repaired. Production diagnosis of ORD-416719 establishes Paid + no job; it does not establish which historical request caused that state.

The confirmation endpoint now verifies the session with Stripe, requires exact stored session/order/brand/location binding, accepts only `payment_status=paid` (not merely checkout `complete`), and calls the common atomic settlement. Signed `checkout.session.async_payment_succeeded` events use the same settlement. Non-routed legacy source mirrors re-export canonical routes.

Within settlement, a Paid order can acquire only its missing deterministic confirmation job, after exact session binding and job-scope checks. Customer totals, discount counters, capacity reservations and analytics are not replayed. Existing jobs, including accepted/uncertain/failed, are untouched. Canceled orders do not enqueue. New settlement and outbox creation remain atomic; failures remain retryable. Existing financial discrepancies from the legacy bypass are not guessed or backfilled.

A valid guest receipt now also reconciles Paid orders against Stripe, allowing that one order's missing job to be repaired when the original receipt is revisited. Stripe outage preserves the stored Paid receipt. This is an intentional side effect of a capability-protected receipt read; it can result in normal transactional confirmation delivery through the existing worker. Diagnostic endpoints remain read-only. No automatic historical scan or manual resend is introduced. An old missing job remains missing until a verified receipt/confirmation request or signed payment event is processed.

Validation: `npm run typecheck`; `node --test tests/unit/payment-confirmation-job.cjs tests/unit/promotion-review.cjs tests/unit/commerce-p1.cjs tests/unit/feedback-mail.cjs`. Fixtures cover paid repair, duplicates, existing job preservation, unpaid-complete sessions, cross-scope rejection, atomic rollback, signed async payment and safe receipt failures. Postmerge live-smoke config now lives in the checkout root so `@playwright/test` resolves; assertions are unchanged. Production acceptance is read-only; no historical order is sent or modified as part of deployment verification.


## Planned-end booking feedback (issues Orderfly #152 / mPanel #295)

Booking feedback is scheduled from `bookings.ends_at`, without requiring manual completion. Confirmed, arrived, seated and completed bookings are eligible; cancellation and no-show stop delivery. Orderfly owns invitation/reminder scheduling. mPanel never falls back to the legacy `booking.feedback` sender.

Booking automation is a separate opt-in, disabled by default. `bookingDelayMinutes` is X (0–10080, default 120); `bookingReminderAfterMinutes` is Y (1–20160, default 1440); `bookingMaxReminders` permits zero or one reminder (default zero). UI accepts minutes or hours. Jobs freeze timing settings. Invitations wait until current planned end + X; reminders wait until the initial message was accepted by the provider + Y and never precede the current booking end. Worker cadence can add latency. Provider acceptance is not proof of inbox delivery.

All email content stays in Notification Center: `orderfly.feedback.invitation`, `orderfly.feedback.reminder`, `orderfly.feedback.thank_you`, with existing published DA/EN versions and preview/edit/publish flow. Queued legacy `booking.feedback` sends are suppressed. An already sent legacy invitation prevents a second invitation. Thank-you remains conditional on the existing automatic-reply setting.

Before provider delivery, mPanel checks current booking status/end, recipient, tenant/location/customer mapping and calls Orderfly's read-only, shared-secret protected `POST /api/integrations/esmeralda/feedback/delivery-check`. Orderfly checks the exact event/job, scope, current settings and whether feedback has been submitted. Replies stop invitations/reminders; lookup failures retry without sending. Suppression uses the existing terminal failed state with `booking_feedback_suppressed`; intentional waiting does not consume attempts. Pending central messages recheck within 60 seconds, including bookings moved earlier. Orderfly's preliminary worker may enqueue after a concurrent schedule change; this final check enforces the current authoritative end.

Migration `20260923055845_booking_feedback_planned_end.sql` adds `schedule_version` (old rows remain 0). Only future existing visits are seeded as version 1; past history is not replayed. Booking changes reschedule the one booking job. The trigger preserves booking operations if integration bookkeeping fails. The sync worker skips old-version jobs and requires `automation_owner: orderfly` in the handoff response. Handoff success is not email delivery (`notification_enqueued_at` remains null).

Rollout is coordinated: deploy Orderfly's new contract and delivery check with booking automation disabled, then apply the mPanel migration and deploy notification-worker with both shared helpers. Verify the two matching revisions and existing central templates before enabling the booking switch. Do not enable during a mixed-version rollout. No production activation or mail send is part of these changes. Post-deployment verification starts only after deployment evidence; rollback disables booking automation first, since reverting to the old sender can recreate duplicates.


Local verification (2026-09-23): TypeScript typecheck passed; 53 targeted booking/mail/readiness tests passed; 12 browser flows passed, including booking minute/hour persistence at 390px and 1280px. Tests use isolated fixtures and do not send production mail. The companion mPanel R3 gates and independent review remain required before release. GitHub publication was blocked by automatic approval review pending explicit approval for the destination repositories. No merge, deployment or activation was performed.

Orderfly CI now runs the 53 targeted booking/mail/readiness tests and feedback browser flows on every candidate, including the new mobile/desktop timing controls.


Reschedule hardening: new booking links use a v2 signed immutable scope with expiry checked on the server record. Initial expiry is 30 days after the later of now/planned end; an authorized active reschedule may extend it. V1 links retain their signed expiry deadline. Pending jobs receive the current token on handoff. Central delivery waits for the rescheduled version-1 handoff to complete, so an old queued URL is not suppressed before the server expiry refresh. Future visits remain pending in mPanel until planned end even during disabled rollout; enabling never backfills visits that ended while disabled. Tests cover long-lead links, reschedules, revocation/tampering/expiry and no premature future handoff.

## OF-154: Fælles feedbacklogin

Årsag: Feedback forsøgte at verificere enhver `__session` som Firebase, selv når den allerede var en gyldig Opsfly-session. Rettelsen genbruger den fælles identitetsverifikation og bevarer central autorisation.

Regression: `feedback-central-access.cjs` tester begge providers, superbruger, brandafgrænsning, inaktiv/revokeret/manglende session og globale spørgsmål. `opsfly-login-browser.cjs` tester ét login efterfulgt af feedbackadgang, gamle bookmarks og afvisning efter revokation på mobil og desktop. Browsermiljøet bruger syntetisk auth/data, aldrig produktion.

Release: PR til main → CI og uafhængigt review → PO-accept → merge → deployment → læsende livekontrol. Ingen produktionsændring eller aktivering af mails er del af den lokale rettelse.

Reviewopfølgning: Den fælles identitetsverifikation anvender React `cache` inden for den enkelte server-rendering. Layout, side og brandhjælpere genbruger én verificering. Ingen identitet caches på tværs af requests; næste request kontrollerer native session eller Firebase-revokation igen.


## Issue #126: scoped questionnaires and new-feedback notifications

Question versions have `scope: default|brand` and optional `brandId`; legacy documents without scope remain default. A brand version requires a real brand ID; default versions cannot carry one. Platform administrators manage both scopes. The list labels, sorts and filters scope/brand. Brand settings only receive default and authorized brand versions; selecting another brand's version is rejected on the server.

For each language and pickup/delivery/booking experience, an active version for the actual brand wins, followed by a compatible active default. A stored selection only applies if it remains compatible; choosing a booking-only form never disables pickup/delivery. Activation conflicts are checked within scope + brand + language + overlapping experience, under the shared version lock. Submission resolves again inside the feedback transaction and rejects concurrent form changes before persisting answers.

Feedback view and edit grants remain separate and company-scoped. Inbox switches/deletion, detail controls and per-brand settings derive edit capability for that specific brand. A user who edits one brand and views another cannot edit the second brand. Location-only grants do not expand to a company aggregate.

`feedbackSettings` additionally supports `adminNotificationsEnabled` and `adminNotificationEmail`. These settings are independent of customer invitations, reminders and thank-you automation. A new canonical feedback record atomically creates one deterministic `<feedbackId>-adminNotification` job in `feedbackMailJobs`. Resubmission and legacy duplicate detection never create another internal notification. Jobs retain recipient snapshot, source IDs and an event UUID; the answer content is read and composed only at dispatch time from the current feedback record, never persisted on the job.

Runtime `ORDERFLY_FEEDBACK_ADMIN_NOTIFICATIONS` explicitly maps each enabled brand to its central organization UUID and default recipient. Esmeralda (`oeypKaMyYcQjIwaa1PtV`) maps to `aaa94d25-3ca6-4ebf-a673-164608db6c55` and `ok@esmeraldapizza.dk`. Missing settings inherit that binding; explicit false disables it. Other brands require their own reviewed binding, active central mapping, approved sender and template publications before activation. There is no global recipient fallback.

Before dispatch, the worker rereads the actual feedback, active brand/location and current recipient setting. Deleted feedback, disabled notifications, changed recipient or mismatching source/brand/location suppress the old job. Invitation/reminder dispatch similarly rechecks that a compatible active form remains available, including after remote eligibility checks. Once the central provider accepts a message, later setting changes cannot recall it. Existing uncertainty handling, event idempotency, leases and privileged retry remain in force.

The private central template is `orderfly.feedback.received`, DA/EN, related entity `feedback`. It contains brand/location, a fixed authenticated `https://orderfly.dk/superadmin/feedback/<sha256-id>` link, and (#1016) a server-composed plain-text `feedbackSummary` variable with the respondent's name and email (for booking/commerce; Dully shows "Dully-kunde" with no email), the source, and every question/answer plus the free-text comment. The summary is plain text capped at 6000 characters; the platform HTML-escapes it on render, so customer text cannot inject markup. No invitation/login token or public moderation link is ever sent. The recipient is the configured, brand-scoped admin address, which is the data controller for its own customers' feedback. Admin mail is queued asynchronously; saving feedback does not depend on provider delivery. Central acceptance means queued, not delivered.

Verification uses the actual server actions/worker with synthetic I/O: `feedback-scopes.cjs`, `feedback-admin-notifications.cjs`, all existing feedback regressions and `feedback-browser.cjs` at mobile/desktop widths. Cases cover legacy scope, per-experience fallback, activation conflicts, unauthorized brands, stale forms, one-job creation, recipient changes, deletion/disable, provider ambiguity and mixed view/edit rights. Browser fixture changes are not production data writes.

Release regression correction: the shared calendar uses the Danish month label `september 2026`; the cookie-consent browser fixture now selects that same exact month/year case-insensitively. Existing day, date-range, asynchronous transport and retry assertions are preserved. No calendar runtime code changes.

The shared-login browser fixture supplies Next's real `SearchParamsContext`, as the deployed router does. This lets the actual login component resolve its destination while preserving all login, logout, feedback-bookmark and revoked-session assertions. No login runtime or authentication rule changes.


Review corrections: a retained admin-notification job is read before writes. Deleting/recreating feedback for the same source can save again without a duplicate-create collision or another send for an already notified source. Notification history and its event UUID are preserved. Orderfly settings/worker accept only the explicit brand-bound recipient; the recipient control shows that configured address read-only. The private bridge independently validates it against `orderfly_organization_mappings.feedback_admin_email`. Esmeralda uses `ok@esmeraldapizza.dk`; other central internal alerts retain their existing recipients. Provision both sides together before enabling a new brand.

The review adapter binds inline findings to `original_commit_id` (with `commit_id` only as a compatibility fallback). GitHub can update a prior comment's current `commit_id` when mapping it onto a later diff; that does not create a review of the new head. New-head originating findings still reject CLEAN, even when later remapped. Executable adapter contracts cover both directions. A post-green exact-head independent clean signal remains mandatory.

The configured reviewer can also return an explicit `Codex Review: Didn't find any major issues.` comment. The adapter accepts that trusted-bot format only after the green-head request and after GitHub resolves its review commit reference to the full exact candidate SHA. Current-head findings still reject CLEAN. Evidence records the actual verdict URL; unrelated, older, unresolved and finding-bearing comments are rejected by executable contracts.

Release-evidence review correction: reactions never authorize CLEAN, because their request body can be edited after the reaction. Only the configured bot's explicit verdict is accepted; its commit resolves to the exact head, and both the post-green request and verdict must be unedited (`created_at == updated_at`). Tests reject stale/edited requests, edited verdicts and a retained bot reaction with no commit-bound verdict. Current-head findings and changed head/base remain blocking.
