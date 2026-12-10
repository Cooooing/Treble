import { h } from "vue";

export function directoryTableText(value: string | number | null | undefined, className?: string) {
  return h(
    "span",
    { class: ["directory-table-cell-text", className] },
    value === undefined || value === null || value === "" ? "-" : String(value),
  );
}
