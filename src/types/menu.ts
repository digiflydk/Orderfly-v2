import type { Category, Product } from '@/types';

/** A location's menu as getMenuForRender builds it on the server (full records; the client gets createMenuPayload). */
export interface MenuForRender {
  categories: Category[];
  productsByCategory: Record<string, Product[]>;
  fallbackUsed: boolean;
}
