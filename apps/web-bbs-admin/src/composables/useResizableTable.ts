import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type ComponentPublicInstance,
  type ComputedRef,
  type CSSProperties,
} from "vue";
import type { TableBaseData } from "@vean/aria/table";
import type { TableColumn } from "@vean/ui";

type SizableColumn = {
  accessorKey?: string;
  id?: string;
  minSize?: number;
  size?: number;
};

const fallbackColumnWidth = 160;

function columnKey(column: SizableColumn) {
  return column.id || column.accessorKey;
}

function columnWidth(column: SizableColumn) {
  return column.size ?? column.minSize ?? fallbackColumnWidth;
}

/**
 * Keeps every column controlled from the first render. Without the initial
 * sizing map, the browser's automatic table layout can redistribute sibling
 * columns on the first resize frame.
 */
export function useResizableTable<T extends TableBaseData>(columns: ComputedRef<TableColumn<T>[]>) {
  const columnSizing = ref<Record<string, number>>({});
  const tableElement = ref<ComponentPublicInstance | Element | null>(null);
  let pendingColumnSizing: Record<string, number> | undefined;
  let sizingFrame: number | undefined;
  let resizeObserver: ResizeObserver | undefined;

  function flushColumnSizing() {
    sizingFrame = undefined;
    if (!pendingColumnSizing) return;
    columnSizing.value = pendingColumnSizing;
    pendingColumnSizing = undefined;
  }

  function updateColumnSizing(value: Record<string, number>) {
    const current = pendingColumnSizing ?? columnSizing.value;
    const changedColumn = columns.value.find((column) => {
      const key = columnKey(column);
      return key && value[key] !== undefined && value[key] !== current[key];
    });
    const changedKey = changedColumn && columnKey(changedColumn);
    if (!changedColumn || !changedKey || changedColumn.resizable === false) {
      pendingColumnSizing = value;
    } else {
      const next = { ...current, [changedKey]: value[changedKey] };
      const delta = next[changedKey] - (current[changedKey] ?? columnWidth(changedColumn));
      const changedIndex = columns.value.indexOf(changedColumn);
      const candidates = columns.value
        .map((column, index) => ({ column, index, key: columnKey(column) }))
        .filter(
          (candidate): candidate is { column: TableColumn<T>; index: number; key: string } =>
            Boolean(candidate.key) && candidate.key !== changedKey && candidate.column.resizable !== false,
        )
        .sort((left, right) => {
          const leftDistance = Math.abs(left.index - changedIndex);
          const rightDistance = Math.abs(right.index - changedIndex);
          if (leftDistance !== rightDistance) return leftDistance - rightDistance;
          return left.index > changedIndex ? -1 : 1;
        });

      let remaining = Math.abs(delta);
      for (const candidate of candidates) {
        if (remaining <= 0) break;
        const currentWidth = next[candidate.key] ?? columnWidth(candidate.column);
        const minimumWidth = candidate.column.minSize ?? 0;
        const capacity = delta > 0 ? currentWidth - minimumWidth : Number.POSITIVE_INFINITY;
        const adjustment = Math.min(remaining, capacity);
        if (adjustment <= 0) continue;
        next[candidate.key] = currentWidth + (delta > 0 ? -adjustment : adjustment);
        remaining -= adjustment;
      }
      pendingColumnSizing = next;
    }

    if (sizingFrame === undefined) sizingFrame = requestAnimationFrame(flushColumnSizing);
  }

  function synchronizeColumnSizing() {
    const defaults = columns.value.reduce<Record<string, number>>((sizes, column) => {
      const key = columnKey(column);
      if (key) sizes[key] = columnWidth(column);
      return sizes;
    }, {});

    columnSizing.value = { ...defaults, ...columnSizing.value };
  }

  function synchronizeMeasuredColumnSizing() {
    const currentElement = tableElement.value;
    const root = currentElement instanceof Element ? currentElement : currentElement?.$el;
    if (!(root instanceof HTMLElement)) return;

    const headerCells = Array.from(root.querySelectorAll("thead tr:last-child th"));
    if (headerCells.length !== columns.value.length) return;

    const measuredSizes = columns.value.reduce<Record<string, number>>((sizes, column, index) => {
      const key = columnKey(column);
      const width = headerCells[index]?.getBoundingClientRect().width;
      if (key && width && width > 0) sizes[key] = width;
      return sizes;
    }, {});

    columnSizing.value = { ...columnSizing.value, ...measuredSizes };
  }

  function setTableElement(element: ComponentPublicInstance | Element | null) {
    tableElement.value = element;
  }

  function observeTableSize() {
    const currentElement = tableElement.value;
    const root = currentElement instanceof Element ? currentElement : currentElement?.$el;
    if (!(root instanceof HTMLElement)) return;
    const scrollContainer = root.querySelector<HTMLElement>("[data-vean-table-scroll]");
    if (!scrollContainer || typeof ResizeObserver === "undefined") return;
    resizeObserver?.disconnect();
    resizeObserver = new ResizeObserver(() => void nextTick(synchronizeMeasuredColumnSizing));
    resizeObserver.observe(scrollContainer);
  }

  watch(
    columns,
    () => {
      synchronizeColumnSizing();
      void nextTick(synchronizeMeasuredColumnSizing);
    },
    { immediate: true, flush: "post" },
  );

  onMounted(() => void nextTick(synchronizeMeasuredColumnSizing));

  onMounted(() => void nextTick(observeTableSize));

  onBeforeUnmount(() => {
    if (sizingFrame !== undefined) cancelAnimationFrame(sizingFrame);
    resizeObserver?.disconnect();
  });

  const tableWidth = computed(() =>
    columns.value.reduce((width, column) => {
      const key = columnKey(column);
      return width + (key ? (columnSizing.value[key] ?? columnWidth(column)) : columnWidth(column));
    }, 0),
  );

  const contentProps = computed<{ style: CSSProperties }>(() => ({
    style: {
      tableLayout: "fixed" as const,
      width: `max(100%, ${tableWidth.value}px)`,
    },
  }));

  return { columnSizing, contentProps, setTableElement, updateColumnSizing };
}
