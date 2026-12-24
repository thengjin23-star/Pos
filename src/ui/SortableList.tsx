import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMemo, useState, type ReactNode } from 'react';
import { reorder, type Sortable } from '../domain/sorting';
import { useToast } from './components';

const SCREEN_READER = {
  draggable: '按空白鍵拿起，用方向鍵移動，再按空白鍵放下，按 Esc 取消。',
};

/**
 * 可拖曳排序的清單。disabled 時就是一般清單。
 * 放手後先照新順序顯示，等存檔完成再改用伺服器的順序，避免畫面跳動。
 */
export function SortableList<T extends Sortable & { name: string }>({
  items,
  disabled,
  layout = 'list',
  label,
  onReorder,
  renderItem,
}: {
  items: T[];
  disabled?: boolean;
  layout?: 'list' | 'grid';
  label: string;
  onReorder: (changes: { id: string; sort: number }[]) => Promise<void>;
  renderItem: (item: T, handle: ReactNode) => ReactNode;
}) {
  const toast = useToast();
  const [pending, setPending] = useState<string[] | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const shown = useMemo(() => {
    if (!pending) return items;
    const byId = new Map(items.map((i) => [i.id, i]));
    const ordered = pending.flatMap((id) => byId.get(id) ?? []);
    return ordered.length === items.length ? ordered : items;
  }, [items, pending]);

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = shown.map((i) => i.id);
    const changes = reorder(shown, String(active.id), String(over.id));
    setPending(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
    try {
      await onReorder(changes);
    } catch (error) {
      toast.fail(error);
    } finally {
      setPending(null);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{ screenReaderInstructions: SCREEN_READER }}
    >
      <SortableContext
        items={shown.map((i) => i.id)}
        strategy={layout === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}
        disabled={disabled}
      >
        <ul className={`sortable sortable-${layout}`} aria-label={label}>
          {shown.map((item) => (
            <Row key={item.id} item={item} disabled={disabled} renderItem={renderItem} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function Row<T extends Sortable & { name: string }>({
  item,
  disabled,
  renderItem,
}: {
  item: T;
  disabled?: boolean;
  renderItem: (item: T, handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const handle = disabled ? null : (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className="drag-handle"
      {...attributes}
      {...listeners}
      aria-label={`拖曳調整「${item.name}」的順序`}
    >
      <svg width="16" height="22" viewBox="0 0 16 22" aria-hidden="true">
        {[3, 11, 19].map((y) => [4, 12].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" />))}
      </svg>
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'dragging' : undefined}
    >
      {renderItem(item, handle)}
    </li>
  );
}
