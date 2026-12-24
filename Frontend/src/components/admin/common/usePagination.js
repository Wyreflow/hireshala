import { useState, useMemo, useCallback } from "react";

/**
 * Reusable client-side pagination hook designed to pair with CommonPagination.
 * Supports optional `resetDeps` (either as 2nd arg array or 3rd arg) to reset to page 1.
 */
export function usePagination(items = [], initialRowsPerPageOrResetDeps = 10, maybeRowsOrResetDeps) {
  const isResetDepsSecond = Array.isArray(initialRowsPerPageOrResetDeps);
  const resetDeps = isResetDepsSecond
    ? initialRowsPerPageOrResetDeps
    : Array.isArray(maybeRowsOrResetDeps)
      ? maybeRowsOrResetDeps
      : [];
  const initialRowsPerPage = isResetDepsSecond
    ? (typeof maybeRowsOrResetDeps === "number" ? maybeRowsOrResetDeps : 10)
    : (typeof initialRowsPerPageOrResetDeps === "number" ? initialRowsPerPageOrResetDeps : 10);

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(initialRowsPerPage);
  const [prevResetDeps, setPrevResetDeps] = useState(resetDeps);

  if (resetDeps.length > 0 || prevResetDeps.length > 0) {
    const hasResetChanged =
      prevResetDeps.length !== resetDeps.length ||
      resetDeps.some((dep, index) => dep !== prevResetDeps[index]);

    if (hasResetChanged) {
      setPrevResetDeps(resetDeps);
      setCurrentPage(1);
    }
  }

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems);

  const paginatedItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex]
  );

  const handlePageChange = useCallback(
    (nextPage) => {
      const clamped = Math.min(Math.max(1, nextPage), totalPages);
      setCurrentPage(clamped);
    },
    [totalPages]
  );

  const handleRowsPerPageChange = useCallback((nextSize) => {
    setRowsPerPage(nextSize);
    setCurrentPage(1);
  }, []);

  const resetPage = useCallback(() => {
    setCurrentPage(1);
  }, []);

  const paginationProps = useMemo(
    () => ({
      currentPage: safeCurrentPage,
      totalPages,
      totalItems,
      rowsPerPage,
      onPageChange: handlePageChange,
      onRowsPerPageChange: handleRowsPerPageChange,
    }),
    [safeCurrentPage, totalPages, totalItems, rowsPerPage, handlePageChange, handleRowsPerPageChange]
  );

  return {
    paginatedItems,
    currentRecords: paginatedItems,
    currentPage: safeCurrentPage,
    totalPages,
    totalItems,
    totalEntries: totalItems,
    rowsPerPage,
    startIndex,
    endIndex,
    setCurrentPage: handlePageChange,
    setRowsPerPage: handleRowsPerPageChange,
    resetPage,
    paginationProps,
  };
}

