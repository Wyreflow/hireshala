import { describe, it, expect, vi, beforeEach } from 'vitest';
import PrivateApi from '../../../utils/privateApi';
import { getAdminJobs, updateAdminJobStatus, getAdminJobApplicants, deleteAdminJob } from '../admin-jobs';
import { getAdminVacanciesSummary } from '../admin-vacancies';

vi.mock('../../../utils/privateApi', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('admin-jobs service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('getAdminJobs', () => {
    it('requests the admin job list and skips the global error toast', async () => {
      PrivateApi.get.mockResolvedValue({ data: { data: [{ _id: '1' }] } });

      const res = await getAdminJobs({ status: 'UNDER_REVIEW' });

      expect(PrivateApi.get).toHaveBeenCalledWith('/admin/jobs', {
        params: { status: 'UNDER_REVIEW' },
        skipToast: true,
      });
      expect(res.success).toBe(true);
      expect(res.data.data).toHaveLength(1);
    });

    it('returns an error response when the request fails', async () => {
      PrivateApi.get.mockRejectedValue({
        response: { data: { message: 'Forbidden' } },
      });

      const res = await getAdminJobs();

      expect(res.success).toBe(false);
      expect(res.message).toBe('Forbidden');
    });
  });

  describe('updateAdminJobStatus', () => {
    it('patches the job status', async () => {
      PrivateApi.patch.mockResolvedValue({ data: { data: { status: 'PUBLISHED' } } });

      const res = await updateAdminJobStatus('job1', 'PUBLISHED');

      expect(PrivateApi.patch).toHaveBeenCalledWith(
        '/admin/jobs/job1',
        { status: 'PUBLISHED' },
        { skipToast: true }
      );
      expect(res.success).toBe(true);
    });

    it('surfaces the backend message on failure', async () => {
      PrivateApi.patch.mockRejectedValue({
        response: { data: { message: 'Recruiter must be approved first.' } },
      });

      const res = await updateAdminJobStatus('job1', 'PUBLISHED');

      expect(res.success).toBe(false);
      expect(res.message).toBe('Recruiter must be approved first.');
    });

    it('sends { status, reason } when rejecting a job with a comment', async () => {
      PrivateApi.patch.mockResolvedValue({ data: { data: { status: 'REJECTED' } } });

      const res = await updateAdminJobStatus('job1', 'REJECTED', { reason: 'Unclear JD details' });

      expect(PrivateApi.patch).toHaveBeenCalledWith(
        '/admin/jobs/job1',
        { status: 'REJECTED', reason: 'Unclear JD details' },
        { skipToast: true }
      );
      expect(res.success).toBe(true);
    });

    it('soft-deletes a job via PATCH /admin/jobs/:id/delete with { reason }', async () => {
      PrivateApi.patch.mockResolvedValue({ data: { data: { status: 'DELETED' } } });

      const res = await deleteAdminJob('job1', 'Duplicate posting');

      expect(PrivateApi.patch).toHaveBeenCalledWith(
        '/admin/jobs/job1/delete',
        { reason: 'Duplicate posting' },
        { skipToast: true }
      );
      expect(res.success).toBe(true);
    });
  });
});

describe('getAdminJobApplicants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('requests the applicants of one job and skips the global error toast', async () => {
    PrivateApi.get.mockResolvedValue({
      data: { data: { applicants: [{ id: 'a1' }], summary: { total: 1 } } },
    });

    const res = await getAdminJobApplicants('job1');

    expect(PrivateApi.get).toHaveBeenCalledWith('/admin/jobs/job1/applications', {
      skipToast: true,
    });
    expect(res.success).toBe(true);
    expect(res.data.data.applicants).toHaveLength(1);
  });

  it('returns an error response when the request fails', async () => {
    PrivateApi.get.mockRejectedValue({ response: { data: { message: 'Job not found' } } });

    const res = await getAdminJobApplicants('missing');

    expect(res.success).toBe(false);
    expect(res.message).toBe('Job not found');
  });
});

describe('getAdminVacanciesSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('requests the vacancy summary without the global error toast', async () => {
    const payload = { data: { totalOpenings: 0, totalVacancies: 0 } };
    PrivateApi.get.mockResolvedValue({ data: payload });

    const result = await getAdminVacanciesSummary();

    expect(PrivateApi.get).toHaveBeenCalledWith('/admin/vacancies/summary', {
      skipToast: true,
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual(payload);
  });

  it('returns an error response when the request fails', async () => {
    PrivateApi.get.mockRejectedValue({
      response: { data: { message: 'Unavailable' } },
    });

    const result = await getAdminVacanciesSummary();

    expect(result.success).toBe(false);
    expect(result.message).toBe('Unavailable');
  });
});
