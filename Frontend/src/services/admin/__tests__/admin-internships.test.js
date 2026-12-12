import { describe, it, expect, vi, beforeEach } from 'vitest';
import PrivateApi from '../../../utils/privateApi';
import {
  getAdminInternships,
  updateAdminInternshipStatus,
  getAdminInternshipApplicants,
  deleteAdminInternship,
} from '../admin-internships';

vi.mock('../../../utils/privateApi', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('admin-internships service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('getAdminInternships', () => {
    it('requests the admin internship list and skips the global error toast', async () => {
      PrivateApi.get.mockResolvedValue({ data: { data: { internships: [{ _id: '1' }] } } });

      const res = await getAdminInternships({ page: 2, limit: 50 });

      expect(PrivateApi.get).toHaveBeenCalledWith('/admin/internship-list', {
        params: { page: 2, limit: 50 },
        skipToast: true,
      });
      expect(res.success).toBe(true);
      expect(res.data.data.internships).toHaveLength(1);
    });

    it('returns an error response when the request fails', async () => {
      PrivateApi.get.mockRejectedValue({
        response: { data: { message: 'Forbidden' } },
      });

      const res = await getAdminInternships();

      expect(res.success).toBe(false);
      expect(res.message).toBe('Forbidden');
    });
  });

  describe('updateAdminInternshipStatus', () => {
    it('patches the internship status', async () => {
      PrivateApi.patch.mockResolvedValue({ data: { data: { status: 'PUBLISHED' } } });

      const res = await updateAdminInternshipStatus('int1', 'PUBLISHED');

      expect(PrivateApi.patch).toHaveBeenCalledWith(
        '/admin/internship-list/int1/status',
        { status: 'PUBLISHED' },
        { skipToast: true }
      );
      expect(res.success).toBe(true);
    });

    it('surfaces the backend message on failure', async () => {
      PrivateApi.patch.mockRejectedValue({
        response: { data: { message: 'Recruiter must be approved first.' } },
      });

      const res = await updateAdminInternshipStatus('int1', 'PUBLISHED');

      expect(res.success).toBe(false);
      expect(res.message).toBe('Recruiter must be approved first.');
    });

    it('sends { status, reason } when rejecting an internship with a comment', async () => {
      PrivateApi.patch.mockResolvedValue({ data: { data: { status: 'REJECTED' } } });

      const res = await updateAdminInternshipStatus('int1', 'REJECTED', {
        reason: 'Missing stipend info',
      });

      expect(PrivateApi.patch).toHaveBeenCalledWith(
        '/admin/internship-list/int1/status',
        { status: 'REJECTED', reason: 'Missing stipend info' },
        { skipToast: true }
      );
      expect(res.success).toBe(true);
    });

    it('soft-deletes an internship via PATCH /admin/internship-list/:id/delete with { reason }', async () => {
      PrivateApi.patch.mockResolvedValue({ data: { data: { status: 'DELETED' } } });

      const res = await deleteAdminInternship('int1', 'Policy violation');

      expect(PrivateApi.patch).toHaveBeenCalledWith(
        '/admin/internship-list/int1/delete',
        { reason: 'Policy violation' },
        { skipToast: true }
      );
      expect(res.success).toBe(true);
    });
  });
});

describe('getAdminInternshipApplicants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('requests the applicants of one internship and skips the global error toast', async () => {
    PrivateApi.get.mockResolvedValue({
      data: { data: { applicants: [{ id: 'a1' }], summary: { total: 1 } } },
    });

    const res = await getAdminInternshipApplicants('int1');

    expect(PrivateApi.get).toHaveBeenCalledWith('/admin/internship-list/int1/applications', {
      skipToast: true,
    });
    expect(res.success).toBe(true);
    expect(res.data.data.applicants).toHaveLength(1);
  });

  it('returns an error response when the request fails', async () => {
    PrivateApi.get.mockRejectedValue({ response: { data: { message: 'Internship not found' } } });

    const res = await getAdminInternshipApplicants('missing');

    expect(res.success).toBe(false);
    expect(res.message).toBe('Internship not found');
  });
});
