"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export const TABLE_PAGE_SIZE = 50;

export function useTablePagination<T>(items: T[]) {
  const [storedPage, setStoredPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(items.length / TABLE_PAGE_SIZE));
  const page = Math.min(storedPage, pageCount - 1);
  const setPage = (nextPage: number) => {
    setStoredPage(Math.max(0, Math.min(nextPage, pageCount - 1)));
  };

  return {
    page,
    pageCount,
    pageSize: TABLE_PAGE_SIZE,
    pageItems: items.slice(page * TABLE_PAGE_SIZE, (page + 1) * TABLE_PAGE_SIZE),
    setPage,
  };
}

export function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);

  return (
    <div className="flex items-center justify-end gap-3 border-t border-border/40 px-4 py-2 text-xs text-muted-foreground">
      <span>
        {first}–{last} of {total}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page === 0}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page >= pageCount - 1}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}
