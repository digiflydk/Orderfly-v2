import type { Category, Product } from '@/types';

/** A location's menu as getMenuForRender builds it on the server (full records; the client gets createMenuPayload). */
export interface MenuForRender {
  categories: Category[];
  productsByCategory: Record<string, Product[]>;
  fallbackUsed: boolean;
  /** Available online products of hidden categories, never menu items. The QR menu card places dishes by its own sections;
   *  the browser gets only those that combo menus or options refer to (`createMenuPayload`). */
  offMenuProducts: Product[];
}
