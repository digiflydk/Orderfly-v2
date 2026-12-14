/** Sold on its own in the webshop: neither a combo component (comboOnly) nor restaurant-only (dineInOnly, shown on the QR menu card only). */
export function orderableOnline(product: { comboOnly?: boolean | null; dineInOnly?: boolean | null }): boolean {
  return product.comboOnly !== true && product.dineInOnly !== true;
}
