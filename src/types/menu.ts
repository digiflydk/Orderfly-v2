import type { Category, Product } from '@/types';

/** A location's menu as getMenuForRender builds it on the server (full records; the client gets createMenuPayload). */
export interface MenuForRender {
  categories: Category[];
  productsByCategory: Record<string, Product[]>;
  fallbackUsed: boolean;
  /** Server-only: available online products of hidden categories. The QR menu card places dishes by its own sections. */
  offMenuProducts: Product[];
}
