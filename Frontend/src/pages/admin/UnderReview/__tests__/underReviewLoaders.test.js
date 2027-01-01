import { describe, it, expect, vi, beforeEach } from 'vitest';
import toast from 'react-hot-toast';
import {
  REVIEW_QUEUE_STATUSES,
  REVIEW_JOB_QUEUE_STATUSES,
  isInReviewQueue,
  loadReviewJobs,
  loadReviewInternships,
  saveStatusChange,
} from '../utils/underReviewLoaders';
import { getAdminJobs } from '../../../../services/admin/admin-jobs';
import { getAdminInternships } from '../../../../services/admin/admin-internships';

vi.mock('../../../../services/admin/admin-jobs', () => ({ getAdminJobs: vi.fn() }));
vi.mock('../../../../services/admin/admin-internships', () => ({ getAdminInternships: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

const job = (id, status) => ({ _id: id, title: `Job ${id}`, status, workMode: 'REMOTE' });
const internship = (id, status) => ({ _id: id, title: `Intern ${id}`, status, workMode: 'REMOTE' });

describe('review queue statuses', () => {
  it('covers under review, rejected and recheck for jobs and internships', () => {
    expect(REVIEW_QUEUE_STATUSES).toEqual(['UNDER_REVIEW', 'REJECTED', 'RECHECK']);
    expect(REVIEW_JOB_QUEUE_STATUSES).toEqual(['UNDER_REVIEW', 'REJECTED', 'RECHECK']);
  });

  it('keeps under review, rejected and recheck items and drops everything else', () => {
    ['Under Review', 'Rejected', 'Recheck'].forEach((status) =>
      expect(isInReviewQueue({ status })).toBe(true)
    );
    ['Live', 'Closed', 'On Hold', 'Expired', ''].forEach((status) =>
      expect(isInReviewQueue({ status })).toBe(false)
    );
  });
});

describe('loadReviewJobs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks for each queue status and merges the results', async () => {
    getAdminJobs.mockImplementation(async ({ status }) => ({
      success: true,
      data: {
        data: [
          job(
            status === 'UNDER_REVIEW' ? 'a' : status === 'REJECTED' ? 'b' : 'c',
            status
          ),
        ],
      },
    }));

    const { items, error } = await loadReviewJobs();

    expect(getAdminJobs).toHaveBeenCalledWith({ status: 'UNDER_REVIEW' });
    expect(getAdminJobs).toHaveBeenCalledWith({ status: 'REJECTED' });
    expect(getAdminJobs).toHaveBeenCalledWith({ status: 'RECHECK' });
    expect(error).toBe('');
    expect(items.map((item) => item.status).sort()).toEqual([
      'Recheck',
      'Rejected',
      'Under Review',
    ]);
  });

  it('handles a response without data', async () => {
    getAdminJobs.mockResolvedValue({ success: true, data: {} });

    expect(await loadReviewJobs()).toEqual({ items: [], error: '' });
  });

  it('returns the error when a request fails', async () => {
    getAdminJobs.mockResolvedValueOnce({ success: true, data: { data: [] } });
    getAdminJobs.mockResolvedValueOnce({ success: false, message: 'Forbidden' });

    expect(await loadReviewJobs()).toEqual({ items: [], error: 'Forbidden' });
  });

  it('falls back to a generic message', async () => {
    getAdminJobs.mockResolvedValue({ success: false });

    expect((await loadReviewJobs()).error).toBe('Failed to load jobs');
  });

  it('ignores 400 validation errors for RECHECK while keeping under review and rejected jobs', async () => {
    getAdminJobs.mockImplementation(async ({ status }) =>
      status === 'RECHECK'
        ? { success: false, message: 'Validation failed', error: { status: 400 } }
        : { success: true, data: { data: [job(status, status)] } }
    );

    const { items, error } = await loadReviewJobs();

    expect(error).toBe('');
    expect(items.map((item) => item.status).sort()).toEqual(['Rejected', 'Under Review']);
  });

  it('deduplicates overlapping IDs when RECHECK returns UNDER_REVIEW records', async () => {
    getAdminJobs.mockImplementation(async ({ status }) => ({
      success: true,
      data: {
        data:
          status === 'REJECTED'
            ? [job('r1', 'REJECTED')]
            : [job('u1', 'UNDER_REVIEW'), job('u2', 'UNDER_REVIEW')],
      },
    }));

    const { items, error } = await loadReviewJobs();

    expect(error).toBe('');
    expect(items.map((item) => item.id)).toEqual(['u1', 'u2', 'r1']);
  });
});

describe('loadReviewInternships', () => {
  beforeEach(() => vi.clearAllMocks());

  it('walks every page of each queue status', async () => {
    getAdminInternships.mockImplementation(async ({ page, status }) => ({
      success: true,
      data: {
        data: {
          internships: [internship(`${status}-${page}`, status)],
          pagination: { totalPages: status === 'REJECTED' ? 2 : 1 },
        },
      },
    }));

    const { items, error } = await loadReviewInternships();

    expect(error).toBe('');
    expect(items).toHaveLength(4);
    expect(getAdminInternships).toHaveBeenCalledWith({ page: 1, limit: 50, status: 'UNDER_REVIEW' });
    expect(getAdminInternships).toHaveBeenCalledWith({ page: 2, limit: 50, status: 'REJECTED' });
    expect(getAdminInternships).toHaveBeenCalledWith({ page: 1, limit: 50, status: 'RECHECK' });
  });

  it('handles a response without data', async () => {
    getAdminInternships.mockResolvedValue({ success: true, data: {} });

    expect(await loadReviewInternships()).toEqual({ items: [], error: '' });
  });

  it('returns the error when a request fails', async () => {
    getAdminInternships.mockResolvedValue({ success: false, message: 'Server error' });

    expect(await loadReviewInternships()).toEqual({ items: [], error: 'Server error' });
  });

  it('falls back to a generic message', async () => {
    getAdminInternships.mockResolvedValue({ success: false });

    expect((await loadReviewInternships()).error).toBe('Failed to load internships');
  });

  it('ignores 400 validation errors for RECHECK while keeping under review and rejected internships', async () => {
    getAdminInternships.mockImplementation(async ({ status }) =>
      status === 'RECHECK'
        ? { success: false, message: 'Validation failed', error: { status: 400 } }
        : {
            success: true,
            data: {
              data: {
                internships: [internship(status, status)],
                pagination: { totalPages: 1 },
              },
            },
          }
    );

    const { items, error } = await loadReviewInternships();

    expect(error).toBe('');
    expect(items.map((item) => item.status).sort()).toEqual(['Rejected', 'Under Review']);
  });

  it('deduplicates overlapping internship IDs across status queries', async () => {
    getAdminInternships.mockImplementation(async ({ status }) => ({
      success: true,
      data: {
        data: {
          internships:
            status === 'REJECTED' ? [internship('ir1', 'REJECTED')] : [internship('iu1', 'UNDER_REVIEW')],
          pagination: { totalPages: 1 },
        },
      },
    }));

    const { items, error } = await loadReviewInternships();

    expect(error).toBe('');
    expect(items.map((item) => item.id)).toEqual(['iu1', 'ir1']);
  });
});

describe('saveStatusChange', () => {
  const base = {
    id: 'x1',
    label: 'Job',
    toBackendStatus: (status) => (status === 'Live' ? 'PUBLISHED' : null),
    toUiStatus: (status) => (status === 'PUBLISHED' ? 'Live' : null),
  };

  beforeEach(() => vi.clearAllMocks());

  it('refuses a status the backend does not support', async () => {
    const update = vi.fn();

    expect(await saveStatusChange({ ...base, newStatus: 'Recheck', update })).toBeNull();
    expect(update).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Invalid status selected.');
  });

  it('shows the backend message when saving fails', async () => {
    const update = vi.fn().mockResolvedValue({ success: false, message: 'Recruiter must be approved' });

    expect(await saveStatusChange({ ...base, newStatus: 'Live', update })).toBeNull();
    expect(toast.error).toHaveBeenCalledWith('Recruiter must be approved');
  });

  it('falls back to a generic failure message', async () => {
    const update = vi.fn().mockResolvedValue({ success: false });

    await saveStatusChange({ ...base, newStatus: 'Live', update });

    expect(toast.error).toHaveBeenCalledWith('Failed to update job status');
  });

  it('returns the saved status and confirms with a toast', async () => {
    const update = vi.fn().mockResolvedValue({ success: true, data: { data: { status: 'PUBLISHED' } } });

    expect(await saveStatusChange({ ...base, newStatus: 'Live', update })).toBe('Live');
    expect(update).toHaveBeenCalledWith('x1', 'PUBLISHED');
    expect(toast.success).toHaveBeenCalledWith('Job status updated to "Live"');
  });

  it('falls back to the requested status when the response has none', async () => {
    const update = vi.fn().mockResolvedValue({ success: true, data: {} });

    expect(await saveStatusChange({ ...base, newStatus: 'Live', update })).toBe('Live');
  });
});
