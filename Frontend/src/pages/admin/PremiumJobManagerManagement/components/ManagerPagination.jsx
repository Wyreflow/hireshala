import { CommonPagination } from "../../../../components/admin/common";

export default function ManagerPagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 5,
  onPageChange,
  onPageSizeChange,
  onRowsPerPageChange,
}) {
  // if (totalItems === 0) return null;
  const handleSizeChange = onPageSizeChange ?? onRowsPerPageChange;

  return (
    <CommonPagination
      currentPage={currentPage}
      totalPages={totalPages}
      totalItems={totalItems}
      rowsPerPage={pageSize}
      onPageChange={onPageChange}
      onRowsPerPageChange={handleSizeChange}
      pageSizeOptions={[5, 10, 25, 50]}
      itemLabel="managers"
    />
  );
}
