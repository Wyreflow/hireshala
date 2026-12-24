import { describe, it, expect, vi, beforeEach } from 'vitest';
import API from '../../../utils/api';
import { tokenStorage } from '../../../utils/helper/tokenStorage';
import {
  getContactUsEnquiryStats,
  getContactUsEnquiries,
  getContactUsEnquiryById,
  updateContactUsEnquiryStatus,
  exportContactUsEnquiries,
} from '../contactUsEnquiryService';

vi.mock('../../../utils/api', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('../../../utils/helper/tokenStorage', () => ({
  tokenStorage: {
    hasToken: vi.fn(),
  },
}));

describe('contactUsEnquiryService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getContactUsEnquiryStats', () => {
    it('returns error response when no token is present', async () => {
      tokenStorage.hasToken.mockReturnValue(false);

      const res = await getContactUsEnquiryStats();

      expect(res.success).toBe(false);
      expect(res.error).toBeDefined();
      expect(API.get).not.toHaveBeenCalled();
    });

    it('returns success response when API call succeeds', async () => {
      tokenStorage.hasToken.mockReturnValue(true);
      const mockData = { total: 10, pending: 4, resolved: 6 };
      API.get.mockResolvedValueOnce({ data: mockData });

      const res = await getContactUsEnquiryStats();

      expect(res.success).toBe(true);
      expect(res.data).toEqual(mockData);
      expect(API.get).toHaveBeenCalledWith('/admin/premium-management/enquiries/contact-us/stats');
    });

    it('returns error response when API call fails', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      tokenStorage.hasToken.mockReturnValue(true);
      API.get.mockRejectedValueOnce(new Error('Network error'));

      const res = await getContactUsEnquiryStats();

      expect(res.success).toBe(false);
      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });
  });

  describe('getContactUsEnquiries', () => {
    it('returns error response when no token is present', async () => {
      tokenStorage.hasToken.mockReturnValue(false);

      const res = await getContactUsEnquiries({ page: 1, limit: 10 });

      expect(res.success).toBe(false);
      expect(API.get).not.toHaveBeenCalled();
    });

    it('returns enquiries list on successful API call', async () => {
      tokenStorage.hasToken.mockReturnValue(true);
      const mockData = { enquiries: [{ _id: '1' }] };
      API.get.mockResolvedValueOnce({ data: mockData });

      const res = await getContactUsEnquiries({ page: 2, limit: 20 });

      expect(res.success).toBe(true);
      expect(res.data).toEqual(mockData);
      expect(API.get).toHaveBeenCalledWith(
        '/admin/premium-management/enquiries/contact-us',
        { params: { page: 2, limit: 20 } }
      );
    });

    it('handles default empty params and returns error on failure', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      tokenStorage.hasToken.mockReturnValue(true);
      API.get.mockRejectedValueOnce(new Error('Server error'));

      const res = await getContactUsEnquiries();

      expect(res.success).toBe(false);
      expect(API.get).toHaveBeenCalledWith(
        '/admin/premium-management/enquiries/contact-us',
        { params: {} }
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe('getContactUsEnquiryById', () => {
    it('returns enquiry details on success', async () => {
      const mockEnquiry = { ticketId: '#TK-12345', fullName: 'Test User' };
      API.get.mockResolvedValueOnce({ data: mockEnquiry });

      const res = await getContactUsEnquiryById('#TK-12345');

      expect(res.success).toBe(true);
      expect(res.data).toEqual(mockEnquiry);
      expect(API.get).toHaveBeenCalledWith(
        '/admin/premium-management/enquiries/contact-us/%23TK-12345'
      );
    });

    it('returns error on failure', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      API.get.mockRejectedValueOnce(new Error('Not found'));

      const res = await getContactUsEnquiryById('ENQ999');

      expect(res.success).toBe(false);
      consoleErrorSpy.mockRestore();
    });
  });

  describe('updateContactUsEnquiryStatus', () => {
    it('updates enquiry status successfully', async () => {
      API.patch.mockResolvedValueOnce({ data: { message: 'Updated' } });

      const res = await updateContactUsEnquiryStatus('#TK-12345', 'RESOLVED');

      expect(res.success).toBe(true);
      expect(API.patch).toHaveBeenCalledWith(
        '/admin/premium-management/enquiries/contact-us/%23TK-12345/status',
        { status: 'RESOLVED' }
      );
    });

    it('handles status update error gracefully', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      API.patch.mockRejectedValueOnce(new Error('Update failed'));

      const res = await updateContactUsEnquiryStatus('ENQ123', 'RESOLVED');

      expect(res.success).toBe(false);
      consoleErrorSpy.mockRestore();
    });
  });

  describe('exportContactUsEnquiries', () => {
    it('returns blob data on export success', async () => {
      const mockBlob = new Blob(['sample,csv'], { type: 'text/csv' });
      API.get.mockResolvedValueOnce({ data: mockBlob });

      const res = await exportContactUsEnquiries();

      expect(res).toBe(mockBlob);
      expect(API.get).toHaveBeenCalledWith(
        '/admin/premium-management/enquiries/contact-us/export',
        { responseType: 'blob' }
      );
    });

    it('returns null and logs error on export failure', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      API.get.mockRejectedValueOnce(new Error('Export failed'));

      const res = await exportContactUsEnquiries();

      expect(res).toBeNull();
      consoleErrorSpy.mockRestore();
    });
  });
});
