import { vi } from 'vitest';

const mockPrivateApi = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock('../utils/privateApi', () => ({ default: mockPrivateApi }));
vi.mock('../components/admin/enquiry/EnquiryModule', async () => ({
  default: (await import('./MockEnquiryModule')).default,
}));
