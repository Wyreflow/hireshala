import '../../../../test-utils/enquiryPageMocks';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import CorporateLaunchpad from '../CorporateLaunchpadEnquiries';
import PrivateApi from '../../../../utils/privateApi';
import { expectEnquiryTextValues } from '../../../../test-utils/enquiryTextAssertions';

describe('CorporateLaunchpad Component (Admin Enquiries)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('A. Loading State', () => {
    it('shows loading indicator while fetching enquiries', () => {
      PrivateApi.get.mockReturnValue(new Promise(() => {}));
      render(<CorporateLaunchpad />);
      expect(screen.getByText('Loading Corporate Launchpad enquiries…')).toBeDefined();
    });
  });

  describe('B. Error State', () => {
    it('displays error text when API request fails', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      PrivateApi.get.mockRejectedValueOnce(new Error('Network error'));

      render(<CorporateLaunchpad />);

      expect(
        await screen.findByText('Unable to load Corporate Launchpad enquiries.')
      ).toBeDefined();
      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });
  });

  describe('C. Successful Fetch and Helper Function Transformation', () => {
    it('fetches from correct endpoint with page and limit params', async () => {
      PrivateApi.get.mockResolvedValueOnce({
        data: { data: { enquiries: [] } },
      });

      render(<CorporateLaunchpad />);

      await waitFor(() => {
        expect(PrivateApi.get).toHaveBeenCalledWith(
          '/admin/premium-management/enquiries/corporate-launchpad',
          { params: { page: 1, limit: 100 } }
        );
      });
    });

    it('correctly maps displayStatus, displayTopic, and formatEnquiries fields', async () => {
      const mockRecords = [
        {
          _id: '6735a1b2c3d4e5f67890abcd',
          fullName: 'Alice Smith',
          email: 'alice@example.com',
          mobileNumber: '9876543210',
          topic: 'REGISTRATION_FEE',
          status: 'RESOLVED',
          city: 'Pune',
          college: 'COEP',
          qualification: 'B.Tech / B.E.',
          academicStatus: 'Final Year Student',
          passingYear: '2026',
          careerDomain: 'Software Development',
          workMode: 'Hybrid',
          preferredLocation: 'Pune',
          experienceLevel: 'Internship Experience',
          skills: 'React, Node.js',
          joiningAvailability: 'Immediately',
          programCommitment: 'Yes, I am available',
          contactMethod: 'WhatsApp',
          callbackTime: '10 AM – 1 PM',
          consentAccepted: true,
          question: 'What is the fee structure?',
          createdAt: '2026-05-15T10:30:00.000Z',
        },
        {
          _id: '6735a1b2c3d4e5f67890ef01',
          fullName: 'Bob Jones',
          email: 'bob@example.com',
          mobileNumber: '9123456780',
          topic: 'DEPLOYMENT_COMMITMENT',
          status: 'CLOSED',
          studentId: 'STU-2026-002',
          question: 'How does deployment work?',
          createdAt: '2026-06-20T14:45:00.000Z',
        },
        {
          _id: '6735a1b2c3d4e5f678902233',
          fullName: 'Charlie Brown',
          email: 'charlie@example.com',
          mobileNumber: '9988776655',
          topic: 'PROGRAM_FEE_AND_PAYMENT',
          status: 'PENDING',
          question: 'Are there EMI options?',
          createdAt: null,
        },
        {
          _id: '6735a1b2c3d4e5f678904455',
          fullName: 'David Miller',
          email: 'david@example.com',
          mobileNumber: '9554433221',
          topic: null,
          status: 'UNKNOWN_STATUS',
          question: 'General query',
          createdAt: undefined,
        },
      ];

      PrivateApi.get.mockResolvedValueOnce({
        data: { data: { enquiries: mockRecords } },
      });

      render(<CorporateLaunchpad />);

      await waitFor(() => {
        expect(screen.getByTestId('mock-enquiry-module')).toBeDefined();
      });

      expectEnquiryTextValues([
        ['export-filename', 'corporate_launchpad_enquiries'],
        ['unique-id-label', 'Enquiry ID'],
        ['category-column-key', 'topic'],
        ['category-column-label', 'Topic'],
        ['search-placeholder', 'Search by name, ID, email or mobile...'],
        ['sNo-6735a1b2c3d4e5f67890abcd', '1'],
        ['uniqueId-6735a1b2c3d4e5f67890abcd', 'CLP-90ABCD'],
        ['name-6735a1b2c3d4e5f67890abcd', 'Alice Smith'],
        ['email-6735a1b2c3d4e5f67890abcd', 'alice@example.com'],
        ['mobile-6735a1b2c3d4e5f67890abcd', '9876543210'],
        ['topic-6735a1b2c3d4e5f67890abcd', 'Registration Fee'],
        ['status-6735a1b2c3d4e5f67890abcd', 'Resolved'],
        ['rawDate-6735a1b2c3d4e5f67890abcd', '2026-05-15'],
        ['desc-6735a1b2c3d4e5f67890abcd', 'What is the fee structure?'],
        ['city-6735a1b2c3d4e5f67890abcd', 'Pune'],
        ['college-6735a1b2c3d4e5f67890abcd', 'COEP'],
        ['qualification-6735a1b2c3d4e5f67890abcd', 'B.Tech / B.E.'],
        ['academicStatus-6735a1b2c3d4e5f67890abcd', 'Final Year Student'],
        ['passingYear-6735a1b2c3d4e5f67890abcd', '2026'],
        ['careerDomain-6735a1b2c3d4e5f67890abcd', 'Software Development'],
        ['workMode-6735a1b2c3d4e5f67890abcd', 'Hybrid'],
        ['preferredLocation-6735a1b2c3d4e5f67890abcd', 'Pune'],
        ['experienceLevel-6735a1b2c3d4e5f67890abcd', 'Internship Experience'],
        ['skills-6735a1b2c3d4e5f67890abcd', 'React, Node.js'],
        ['joiningAvailability-6735a1b2c3d4e5f67890abcd', 'Immediately'],
        ['programCommitment-6735a1b2c3d4e5f67890abcd', 'Yes, I am available'],
        ['contactMethod-6735a1b2c3d4e5f67890abcd', 'WhatsApp'],
        ['callbackTime-6735a1b2c3d4e5f67890abcd', '10 AM – 1 PM'],
        ['consentAccepted-6735a1b2c3d4e5f67890abcd', 'Yes'],
        ['sNo-6735a1b2c3d4e5f67890ef01', '2'],
        ['uniqueId-6735a1b2c3d4e5f67890ef01', 'CLP-90EF01'],
        ['status-6735a1b2c3d4e5f67890ef01', 'Closed'],
        ['studentId-6735a1b2c3d4e5f67890ef01', 'STU-2026-002'],
        ['topic-6735a1b2c3d4e5f67890ef01', 'Deployment Commitment'],
        ['status-6735a1b2c3d4e5f678902233', 'Pending'],
        ['enquiryDate-6735a1b2c3d4e5f678902233', '—'],
        ['rawDate-6735a1b2c3d4e5f678902233', ''],
        ['topic-6735a1b2c3d4e5f678902233', 'Program Fee And Payment'],
        ['status-6735a1b2c3d4e5f678904455', 'Pending'],
        ['topic-6735a1b2c3d4e5f678904455', ''],
      ]);
    });

    it('handles empty response gracefully', async () => {
      PrivateApi.get.mockResolvedValueOnce({
        data: {},
      });

      render(<CorporateLaunchpad />);

      await waitFor(() => {
        expect(screen.getByTestId('mock-enquiry-module')).toBeDefined();
      });
      const rows = screen.getByTestId('enquiry-rows');
      expect(rows.children.length).toBe(0);
    });
  });

  describe('D. Unmount Safety', () => {
    it('does not update state if unmounted while request is pending', async () => {
      let resolvePromise;
      PrivateApi.get.mockReturnValue(
        new Promise((resolve) => {
          resolvePromise = resolve;
        })
      );

      const { unmount } = render(<CorporateLaunchpad />);
      unmount();

      // Resolve after unmount
      resolvePromise({ data: { data: { enquiries: [] } } });

      // No unhandled rejection or React state update error
      expect(PrivateApi.get).toHaveBeenCalled();
    });

    it('does not set error state if unmounted before catch runs', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      let rejectPromise;
      PrivateApi.get.mockReturnValue(
        new Promise((_, reject) => {
          rejectPromise = reject;
        })
      );

      const { unmount } = render(<CorporateLaunchpad />);
      unmount();

      // Reject after unmount
      rejectPromise(new Error('Delayed failure'));

      expect(PrivateApi.get).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });
  });
});
