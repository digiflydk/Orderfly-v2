/** A catalog row that can be dragged into a new position. */
export type SortableRow = { id: string; sortOrder?: number | null };

/**
 * Moves `activeId` to the position of `overId` within the visible rows only.
 * The visible rows keep the sort slots they already hold, so rows hidden by a
 * filter (other brands, categories or search hits) never move. Returns the new
 * visible order and only the rows whose sortOrder changes.
 */
export function reorderVisibleRows<T extends SortableRow>(visible: T[], activeId: string, overId: string) {
  const from = visible.findIndex(row => row.id === activeId);
  const to = visible.findIndex(row => row.id === overId);
  if (from < 0 || to < 0 || from === to) return { rows: visible, changes: [] as { id: string; sortOrder: number }[] };
  const moved = [...visible];
  moved.splice(to, 0, ...moved.splice(from, 1));
  const current = visible.map(row => row.sortOrder);
  const usable = current.every(value => Number.isInteger(value) && value! >= 0) && new Set(current).size === current.length;
  const integers = current.filter((value): value is number => Number.isInteger(value) && value >= 0);
  const base = integers.length ? Math.min(...integers) : 0;
  const slots = usable ? (current as number[]).slice().sort((a, b) => a - b) : visible.map((_, index) => base + index);
  const rows = moved.map((row, index) => ({ ...row, sortOrder: slots[index] }));
  const changes = rows.filter((row, index) => moved[index].sortOrder !== row.sortOrder).map(row => ({ id: row.id, sortOrder: row.sortOrder }));
  return { rows, changes };
}
