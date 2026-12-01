import {
  computed,
  nextTick,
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
    const root =
      currentElement instanceof HTMLElement
        ? currentElement
        : currentElement instanceof Element
          ? null
          : currentElement?.$el;
    const headerCells = root instanceof HTMLElement ? Array.from(root.querySelectorAll("thead th")) : [];

    if (!headerCells.length) return;

    const measuredSizes = columns.value.reduce<Record<string, number>>((sizes, column, index) => {
      const key = columnKey(column);
      const width = headerCells[index]?.getBoundingClientRect().width;

      if (key && width && width > 0) sizes[key] = Math.round(width);

      return sizes;
    }, {});

    columnSizing.value = { ...columnSizing.value, ...measuredSizes };
  }

  function setTableElement(element: ComponentPublicInstance | Element | null) {
    tableElement.value = element;
  }

  watch(
    columns,
    () => {
      synchronizeColumnSizing();
      void nextTick(synchronizeMeasuredColumnSizing);
    },
    { immediate: true, flush: "post" },
  );

  onMounted(() => {
    void nextTick(synchronizeMeasuredColumnSizing);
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

  return { columnSizing, contentProps, setTableElement };
}
