"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/utils/cn";

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
  width?: number;
};

type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: string;
  virtual?: boolean;
  maxHeight?: number | string;
  rowHeight?: number;
  overscan?: number;
  selectable?: boolean;
  selectedRows?: Set<string>;
  onSelectionChange?: (selected: Set<string>) => void;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty = "No results",
  virtual = false,
  maxHeight = "70vh",
  rowHeight = 56,
  overscan = 8,
  selectable = false,
  selectedRows,
  onSelectionChange,
}: DataTableProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewportH(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [virtual]);

  const { start, end } = useMemo(() => {
    if (!virtual || viewportH === 0) return { start: 0, end: rows.length };
    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
    const end = Math.min(rows.length, Math.ceil((scrollTop + viewportH) / rowHeight) + overscan);
    return { start, end };
  }, [virtual, scrollTop, viewportH, rows.length, rowHeight, overscan]);

  const visible = rows.slice(start, end);
  const topPad = start * rowHeight;
  const bottomPad = (rows.length - end) * rowHeight;

  return (
    <div className="overflow-x-auto rounded-rmd border border-line bg-surface">
      <div
        ref={scrollRef}
        onScroll={virtual ? (e) => setScrollTop((e.target as HTMLDivElement).scrollTop) : undefined}
        className={cn("overflow-y-auto", virtual && "overscroll-contain")}
        style={virtual ? { maxHeight } : undefined}
      >
        <table className={cn("w-full border-collapse text-left", virtual && "table-fixed min-w-[640px]")}>
          <thead>
            <tr className="border-b border-line">
              {selectable && (
                <th className="px-4 py-3 text-micro font-semibold text-ink-3" style={{ width: 44 }}>
                  <div className="flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={rows.length > 0 && rows.every((r) => selectedRows?.has(rowKey(r)))}
                      onChange={(e) => {
                        if (!onSelectionChange) return;
                        if (e.target.checked) {
                          onSelectionChange(new Set(rows.map((r) => rowKey(r))));
                        } else {
                          onSelectionChange(new Set());
                        }
                      }}
                      aria-label="Select all"
                    />
                  </div>
                </th>
              )}
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={col.width ? { width: col.width } : undefined}
                  className={cn(
                    "px-4 py-3 text-micro font-semibold text-ink-3",
                    virtual && "sticky top-0 z-overlay bg-surface",
                    col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="px-4 py-10 text-center text-label text-ink-3">
                  {empty}
                </td>
              </tr>
            )}
            {virtual && topPad > 0 && <tr aria-hidden="true" style={{ height: topPad }} />}
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                // Rows are the only path to a record, so they must be reachable
                // without a pointer. The implicit row role is kept on purpose  - 
                // overriding it with role="link" would break table navigation.
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                aria-label={onRowClick ? `Open ${rowKey(row)}` : undefined}
                style={virtual ? { height: rowHeight } : undefined}
                className={cn(
                  "border-b border-line last:border-0 transition-colors duration-state ease-calm",
                  onRowClick && "cursor-pointer hover:bg-white/4",
                  selectedRows?.has(rowKey(row)) && "bg-white/4"
                )}
              >
                {selectable && (
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-center">
                      <input
                        type="checkbox"
                        checked={selectedRows?.has(rowKey(row)) ?? false}
                        onChange={(e) => {
                          if (!onSelectionChange) return;
                          const next = new Set(selectedRows ?? []);
                          if (e.target.checked) {
                            next.add(rowKey(row));
                          } else {
                            next.delete(rowKey(row));
                          }
                          onSelectionChange(next);
                        }}
                        aria-label={`Select ${rowKey(row)}`}
                      />
                    </div>
                  </td>
                )}
                {columns.map((col) => (
                  <td
                    key={col.key}
                    style={col.width ? { width: col.width } : undefined}
                    className={cn("px-4 py-3 text-label text-ink", col.className)}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
            {virtual && bottomPad > 0 && <tr aria-hidden="true" style={{ height: bottomPad }} />}
          </tbody>
        </table>
      </div>
    </div>
  );
}
