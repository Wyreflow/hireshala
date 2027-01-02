export const displayStatus = (status) => {
  const normalized = String(status || '').toUpperCase();
  const labels = {
    NEW: 'Pending',
    PENDING: 'Pending',
    IN_PROGRESS: 'In Progress',
    RESOLVED: 'Resolved',
    CLOSED: 'Closed',
  };
  return labels[normalized] || 'Pending';
};

