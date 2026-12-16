'use client';

import { useTransition, type Dispatch, type SetStateAction } from 'react';
import { KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { reorderVisibleRows, type SortableRow } from '@/lib/catalog/reorder';
import { useToast } from '@/hooks/use-toast';

const bySortOrder = (a: SortableRow, b: SortableRow) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER);

/**
 * Drag-and-drop reordering for a filtered catalog list: moves the row among the
 * visible rows only, updates the list optimistically, saves only the changed rows
 * and restores the previous list when saving fails.
 */
export function useCatalogReorder<T extends SortableRow>(
  rows: T[],
  setRows: Dispatch<SetStateAction<T[]>>,
  save: (changes: { id: string; sortOrder: number }[]) => Promise<{ error: boolean; message: string }>,
) {
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (visible: T[], { active, over }: DragEndEvent) => {
    if (!over || pending) return;
    const { changes } = reorderVisibleRows(visible, String(active.id), String(over.id));
    if (!changes.length) return;
    const previous = rows;
    const next = new Map(changes.map(change => [change.id, change.sortOrder]));
    setRows(rows.map(row => next.has(row.id) ? { ...row, sortOrder: next.get(row.id) } : row).sort(bySortOrder));
    startTransition(async () => {
      const failed = (message: string) => { setRows(previous); toast({ variant: 'destructive', title: 'Rækkefølgen blev ikke gemt', description: message }); };
      try {
        const result = await save(changes);
        if (result.error) failed(result.message);
        else toast({ title: 'Rækkefølgen er gemt', description: result.message });
      } catch {
        failed('Prøv igen.');
      }
    });
  };
  return { sensors, pending, onDragEnd };
}
