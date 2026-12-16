'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';

type Props = {
  name: string;
  idPrefix: string;
  items: { id: string; label: string }[];
  value: string[];
  onChange: (value: string[]) => void;
};

/** Scrollable checkbox list that submits each checked id under `name`. */
export function IdCheckboxList({ name, idPrefix, items, value, onChange }: Props) {
  return (
    <ScrollArea className="h-40 rounded-md border">
      <div className="p-4">
        {items.filter(item => item.id).map(item => (
          <div key={item.id} className="mb-2 flex flex-row items-start space-x-3 space-y-0">
            <Checkbox
              id={`${idPrefix}-${item.id}`}
              name={name}
              value={item.id}
              checked={value.includes(item.id)}
              onCheckedChange={checked => onChange(checked === true
                ? [...new Set([...value, item.id])]
                : value.filter(id => id !== item.id))}
            />
            <Label htmlFor={`${idPrefix}-${item.id}`} className="font-normal">{item.label}</Label>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}
