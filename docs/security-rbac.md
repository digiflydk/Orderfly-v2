# Orderfly — Security & Role-Based Access Control (RBAC)

This document outlines the security model, roles, and permissions strategy for the Orderfly platform.

---

## 1. Core Principles

*   **Least Privilege:** Users are granted only the minimum permissions necessary to perform their job functions. New users default to the most restrictive role.
*   **Server-Side Enforcement:** All permission checks are performed on the server within Server Actions before any data mutation occurs. The client-side UI may hide buttons, but the server is the ultimate authority.
*   **Centralized Permissions:** A single `hasPermission()` utility (or equivalent) is used for all access checks to ensure consistency.

---

## 2. Roles & Permissions Matrix

The platform defines several key roles. The "Superadmin" role has unrestricted access, while other roles are progressively more limited.

| Role | Description | Key Responsibilities |
| :--- | :--- | :--- |
| **Superadmin** | Full platform access. Can manage all brands, users, and system settings. | System configuration and brand onboarding; central user administration is handled in mPanel. |
| **Brand Manager** | Full access to one or more assigned brands. | Manages locations, menus, products, and discounts for their brand. |
| **Location Manager** | Access to manage specific, assigned locations. | Manages orders, staff, and daily operations for a single restaurant. |
| **Viewer** | Read-only access to dashboards and reports. | Views sales data and performance metrics without modification rights. |

---

## 3. Server Actions Guard Strategy

Every Server Action that performs a write, update, or delete operation MUST be guarded with a permission check at the very beginning of the function.

**Example Guard Pattern:**
````typescript
// src/app/superadmin/products/actions.ts

import { hasPermission } from '@/lib/permissions';
import { revalidatePath } from 'next/cache';

export async function createOrUpdateProduct(formData: FormData) {
  // 1. Authenticate user (e.g., from session/cookie)
  // const user = await getCurrentUser();

  // 2. Enforce permission check
  const canPerformAction = hasPermission('products:create');
  if (!canPerformAction) {
    throw new Error('You do not have permission to create or update products.');
  }

  // 3. Proceed with validation and database logic...
  // ...

  revalidatePath('/superadmin/products');
}
````

This ensures that even if a user bypasses client-side UI restrictions, the server will prevent any unauthorized data modification.

---

## 4. Audit & Logging

*   **Logged Actions:** All `create`, `update`, and `delete` operations performed through Server Actions are logged.
*   **Logged Data:** Each log entry includes `userId`, `timestamp`, the action performed (e.g., `product.update`), and the document ID affected.
*   **PII Policy:** Payloads containing Personally Identifiable Information (PII) like customer names or emails are **NOT** logged. Only non-sensitive metadata is recorded.
*   **Retention:** Audit logs are retained for 90 days.

---

## 5. Least-Privilege Defaults & Data Ownership

*   **New Users:** New users created in the Superadmin panel default to the most restrictive role (e.g., "Viewer" or no role). Permissions must be explicitly granted.
*   **Brand Data:** A `Brand Manager` can only modify data associated with their assigned `brandId`. Server actions must include `where('brandId', '==', user.brandId)` clauses in all queries.
*   **Subscription Changes:** Only a `Superadmin` can change a brand's subscription plan (`subscriptionPlanId`). Subscription billing and its Stripe portal action have been retired from Orderfly (see `orderfly-billing-retirement.md`).

---

## 6. Summary: Role × Operation × Collection

| Role | Operation | Brands | Locations | Products | Orders | Customers | Users/Roles | Settings |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Superadmin** | C/R/U/D | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Brand Manager**| Create | ✗ | ✅ | ✅ | ✗ | ✗ | ✗ | ✗ |
| | Read | ✅ | ✅ | ✅ | ✅ | ✅ | ✗ | ✗ |
| | Update | ✗ | ✅ | ✅ | ✅ | ✗ | ✗ | ✗ |
| | Delete | ✗ | ✅ | ✅ | ✗ | ✗ | ✗ | ✗ |
| **Location Mgr** | Read | ✗ | ✅ | ✅ | ✅ | ✗ | ✗ | ✗ |
| | Update | ✗ | ✗ | ✗ | ✅ | ✗ | ✗ | ✗ |
| **Viewer** | Read | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |

---

## Related Code
- Permission utility: `src/lib/permissions.ts`
- Guard usage: called at the start of every write Server Action (e.g., `src/app/superadmin/products/actions.ts`)
---

## QR-menukort (`orderfly.menu_cards`)

`orderfly.menu_cards` has `view` and `edit` and is granted to nobody at rollout; an administrator adds it to roles in mPanel. Every server action in `src/lib/menu-card/admin.ts` checks the exact brand and location with `requireOrderflyAccess`: `view` to read a card, `edit` to save it. A save also requires an active location of the brand, and every product ID on the card (cover included) must be a product of that brand sold at the location. Every menu ID on the card (cover included) must be a `comboMenus` document of that brand that names the location. Neither a save nor a guest visit translates or writes `brands/{brandId}/menuCardTranslations/{locationId}`; that document is written only by reviewed migrations in a release and read server-side for the same brand and location as the card. "Lav QR-kode" is shown only with `orderfly.qr_codes:create`; the QR module rechecks it. Regression: `node --test tests/unit/menu-card-admin.cjs`.

---

## Stripe secrets are write-only (#57)

`platform_settings/payment_gateway` holds the Stripe keys. Only server modules read the secret and webhook keys (`src/lib/server/payment-settings.ts`, `server-only`). The Superadmin settings page receives a redacted view (`src/lib/payment-gateway-secrets.ts`): publishable keys plus `secretKeySet` / `webhookSecretSet` flags, never the secret values. The secret fields are empty and show "Gemt – udfyld kun for at erstatte" when a value is stored. Saving with an empty secret field keeps the stored secret, and only a newly typed value replaces it. The optional webhook secret can be removed with the explicit "Fjern gemt webhook secret" choice. Firestore rules deny all direct client access, so the document is reachable only through these authorized server paths.

Earlier releases sent the stored secret values to the Superadmin browser. Per PO decision (16 Oct 2026), the stored keys are Stripe test-mode keys only, so no rotation is required. If live keys were ever stored, rotate them in Stripe and enter the new values once in Superadmin.

Regression: `node --test tests/unit/settings-access.cjs`.
