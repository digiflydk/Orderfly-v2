# Epson Server Direct Print (#944)

Epson TM-m30II (-NT/-S/-SL/-H) and TM-m30III with 80 mm paper print orders, reprints and the one-click testbon through **Epson Server Direct Print (SDP)**. Like Star CloudPRNT HTTP, the printer polls Orderfly over HTTPS: no inbound port, no PC. Analysis and plan: [epson-sdp-analyse-og-plan.md](epson-sdp-analyse-og-plan.md).

## Configuration

`src/lib/printing/models.ts` (client-safe) is the single source of supported hardware:

| Manufacturer | Models | Transport | Paper |
|---|---|---|---|
| `star` | `mc-print2` | `cloudprnt-http` | 58 mm |
| `star` | `mc-print3` | `cloudprnt-http`, `cloudprnt-mqtt` | 58/80 mm |
| `epson` | `tm-m30ii`, `tm-m30iii` | `epson-sdp` | 80 mm |

- `supportedPrinterProfile` validates the combination. `printerConfigurationSchema`, the routing editor and the SuperAdmin forms all use it.
- `serverPolledOutput` (Star CloudPRNT HTTP or Epson SDP) replaces every former `star` + `cloudprnt-http` guard: automatic print targets, manual/merchant/terminal reprints, routing test windows, pilot status and the one-click testbon.
- The stored configuration has no new keys. Stored Star printers validate unchanged.
- Epson uses the shared 203 dpi layout (576 dots at 80 mm). TM-T88 (180 dpi, 512 dots) is not supported.
- The supervised Star firmware ceremony (`stario_firmware_query`, `pilot-qualification.ts`) stays Star-only. Epson printers are qualified with the existing one-click testbon (`direct-test-print.ts`), whose result the printer reports itself.

## Protocol subset

Routes (POST only; GET/DELETE/HEAD return 405):

| Route | Lane | Flag |
|---|---|---|
| `/api/epson-sdp/{brandId}/{locationId}/{printerId}` | orders and reprints (manual lane, then ordinary lane, exactly as CloudPRNT) | `ORDERFLY_PRINTER_ORDER_TEST_OUTPUT_ENABLED` |
| `/api/epson-sdp-pilot/{brandId}/{locationId}/{printerId}` | synthetic testbon | `ORDERFLY_PRINTER_PILOT_OUTPUT_ENABLED` |

Each request goes through these steps:

1. **Request checks.** Each request is an `application/x-www-form-urlencoded` POST of at most 16 KiB, over HTTPS, with no query string.
2. **Authentication.** The request carries the printer's Basic credential (username `orderfly`, the issued secret). This is the same credential, rotation and `printerRevision` binding as CloudPRNT. Path identifiers only select the scope.
3. **Rate limit and contact.** The CloudPRNT admission limiter applies. Every authenticated POST records contact (`connection/current`, endpoint `live`/`test`).
4. **Parsing.** `src/lib/printing/epson-sdp.ts` does strict, bounded parsing. Unknown form fields and extra simple `<Parameter>` children are ignored. DTDs, entities, comments and CDATA are rejected.
5. **The two exchanges:**
   - **`ConnectionType=GetRequest`:** the handler polls and downloads in one request, then answers `200 text/xml` with `PrintRequestInfo Version="2.00"`. The answer holds one `ePOSPrint`: `devid=local_printer`, `timeout=60000`, a fresh 30-character `printjobid`, and the frozen PNG converted to a 1-bit ePOS `<image mode="mono">` (1 = black, rows of 72 bytes) followed by `<cut type="feed"/>`. With no work, or with output disabled, the answer is an empty `200`.
   - **`ConnectionType=SetResponse`:** the `ResponseFile` (`PrintResponseInfo Version="2.00"`, 1–8 blocks) maps `success="true"` to `confirmed` and `success="false"` to `reported_failure` (the code is kept only in the parse result). The answer is an empty `200`. When output is disabled the answer is `409`.

**Job ids and tokens.** Epson limits `printjobid` to 30 characters. The native lanes keep their 43-character delivery token, derived by the adapter as `HMAC-SHA256(Basic credential, ['orderfly-epson-sdp-v1', brand, location, printer, printjobid])`. The native poll functions accept this token as an optional `deliveryToken`. No plaintext token or secret is stored, and only the authenticated printer can reproduce it. The PNG and its sha256 stay the frozen content identity in dispatches, deliveries, history and results; the ePOS image is derived when the job is sent.

**Result recording is protocol-neutral.** `recordOrdinaryPrintResult`, `recordManualPrintResult` and `preparePrintConfirmation` take `{ token, outcome: 'confirmed' | 'reported_failure' | 'uncertain' }`. The CloudPRNT adapter parses its DELETE query itself. Star behaviour is unchanged.

**Conservative rules (unchanged).**
- A job that was sent without a later result becomes unknown at its deadline and blocks.
- A reported failure blocks and is never retried automatically.
- A result for an unknown or foreign `printjobid` returns 409.
- A contradictory result for a terminal job is refused.

## Printer setup (Web Config)

SuperAdmin → Printere shows the address and a short guide. On the printer's Web Config (`https://<printer IP>`):
1. TM-i Settings → Services → Server Direct Print: **Enable**. Server 1 URL is the Test address for the testbon, then the Live address. Interval is 5 seconds. ID and password are the Orderfly username and password (Basic authentication).
2. Device Admin: Device ID `local_printer`.

## Verification status

- Covered: `node --test tests/unit/printing-epson-sdp.cjs tests/unit/printing-epson-sdp-http.cjs` (protocol, image and the real route through the native pilot lane), configuration tests, and the unchanged Star suites (`npm run ci` step "Epson Server Direct Print protocol and route regression").
- Not verified on a physical printer:
  - certificate trust of the App Hosting chain;
  - whether the firmware sends Basic credentials from the SDP ID/password fields;
  - the empty-body "no job" answer;
  - image output.

  These are the separate pilot behind the existing flags and must not be marked passed without a real TM-m30II/III.
- Sources:
  - Epson Server Direct Print User's Manual Rev.U (model list) and Rev.J/K extracts (GetRequest/SetResponse, PrintRequestInfo 2.00);
  - the ePOS-Print XML reference (`<image>`, `<response>`, `printjobid` 1–30 characters);
  - the Odoo SDP setup guide.

  The complete Epson manual could not be downloaded in the build session.
