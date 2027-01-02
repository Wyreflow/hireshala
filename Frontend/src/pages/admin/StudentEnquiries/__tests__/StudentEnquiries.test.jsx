import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ContactUsEnquiries from '../StudentEnquiries';
import toast from 'react-hot-toast';
import {
  getContactUsEnquiries,
  updateContactUsEnquiryStatus,
} from '../../../../services/admin/contactUsEnquiryService';

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../../../services/admin/contactUsEnquiryService', () => ({
  getContactUsEnquiries: vi.fn(),
  updateContactUsEnquiryStatus: vi.fn(),
}));

vi.mock('../../../../components/admin/enquiry/EnquiryModule', () => ({
  default: (props) => (
    <div data-testid="mock-enquiry-module">
      <span data-testid="export-filename">{props.exportFilename}</span>
      <span data-testid="category-column-key">{props.categoryColumn?.key}</span>
      <span data-testid="category-column-label">{props.categoryColumn?.label}</span>
      <span data-testid="search-placeholder">{props.searchPlaceholder}</span>
      <button
        data-testid="status-change-resolved-btn"
        onClick={() => props.onStatusChange && props.onStatusChange(props.initialData?.[0]?.id, 'Resolved')}
      >
        Resolve
      </button>
      <button
        data-testid="status-change-pending-btn"
        onClick={() => props.onStatusChange && props.onStatusChange(props.initialData?.[0]?.id, 'Pending')}
      >
        Pending
      </button>
      <button
        data-testid="status-change-closed-btn"
        onClick={() => props.onStatusChange && props.onStatusChange(props.initialData?.[0]?.id, 'Closed')}
      >
        Close
      </button>
      <button
        data-testid="status-change-invalid-btn"
        onClick={() => props.onStatusChange && props.onStatusChange('non-existent-id', 'Resolved')}
      >
        Invalid
      </button>
      <div data-testid="enquiry-rows">
        {props.initialData?.map((item) => (
          <div key={item.id} data-testid={`row-${item.id}`}>
            <span data-testid={`sNo-${item.id}`}>{item.sNo}</span>
            <span data-testid={`uniqueId-${item.id}`}>{item.uniqueId}</span>
            <span data-testid={`studentId-${item.id}`}>{item.studentId}</span>
            <span data-testid={`name-${item.id}`}>{item.name}</span>
            <span data-testid={`email-${item.id}`}>{item.email}</span>
            <span data-testid={`mobile-${item.id}`}>{item.mobile}</span>
            <span data-testid={`whatsapp-${item.id}`}>{item.whatsapp}</span>
            <span data-testid={`subject-${item.id}`}>{item.subject}</span>
            <span data-testid={`status-${item.id}`}>{item.status}</span>
            <span data-testid={`enquiryDate-${item.id}`}>{item.enquiryDate}</span>
            <span data-testid={`rawDate-${item.id}`}>{item.rawDate}</span>
            <span data-testid={`desc-${item.id}`}>{item.description}</span>
          </div>
        ))}
      </div>
    </div>
  ),
}));
const mockApiResponse = (enquiries = []) => ({
  success: true,
  data: { data: { enquiries } },
});

const mockStatusEnquiry = {
  _id: 'enq-001',
  enquiryId: 'ENQ12345',
  ticketId: '#TK-12345',
  fullName: 'John Doe',
  status: 'PENDING',
};

const renderStatusChange = async ({ updateError } = {}) => {
  getContactUsEnquiries.mockResolvedValueOnce(
    mockApiResponse([mockStatusEnquiry])
  );
  if (updateError) {
    updateContactUsEnquiryStatus.mockRejectedValueOnce(updateError);
  } else {
    updateContactUsEnquiryStatus.mockResolvedValueOnce({ success: true });
  }

  render(<ContactUsEnquiries />);

  await waitFor(() => {
    expect(screen.getByTestId('uniqueId-enq-001')).toBeDefined();
  });
};

describe('ContactUsEnquiries Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('A. Props and Layout Configuration', () => {
    it('passes correct configuration props to EnquiryModule', async () => {
      getContactUsEnquiries.mockResolvedValueOnce(
        mockApiResponse()
      );

      render(<ContactUsEnquiries />);

      expect(screen.getByTestId('mock-enquiry-module')).toBeDefined();
      expect(screen.getByTestId('export-filename').textContent).toBe('contact_us_enquiries');
      expect(screen.getByTestId('category-column-key').textContent).toBe('subject');
      expect(screen.getByTestId('category-column-label').textContent).toBe('Subject');
      expect(screen.getByTestId('search-placeholder').textContent).toBe(
        'Search by name, ID, email or mobile...'
      );
    });
  });

  describe('B. Data Fetching and Fallbacks', () => {
    it('sets empty enquiries list when API returns success = false', async () => {
      getContactUsEnquiries.mockResolvedValueOnce({
        success: false,
      });

      render(<ContactUsEnquiries />);

      await waitFor(() => {
        expect(getContactUsEnquiries).toHaveBeenCalledWith({ limit: 100 });
      });

      const rows = screen.getByTestId('enquiry-rows');
      expect(rows.children.length).toBe(0);
    });

    it('sets empty enquiries list when API returns empty enquiries list', async () => {
      getContactUsEnquiries.mockResolvedValueOnce(
        mockApiResponse()
      );

      render(<ContactUsEnquiries />);

      await waitFor(() => {
        expect(getContactUsEnquiries).toHaveBeenCalled();
      });

      const rows = screen.getByTestId('enquiry-rows');
      expect(rows.children.length).toBe(0);
    });

    it('sets empty enquiries list and logs warning when API throws an error', async () => {
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      getContactUsEnquiries.mockRejectedValueOnce(new Error('Network failure'));

      render(<ContactUsEnquiries />);

      await waitFor(() => {
        expect(consoleWarnSpy).toHaveBeenCalled();
      });

      const rows = screen.getByTestId('enquiry-rows');
      expect(rows.children.length).toBe(0);
      consoleWarnSpy.mockRestore();
    });
  });

  describe('C. Data Transformation and Mapping', () => {
    it('correctly maps backend enquiry fields to table schema', async () => {
      const mockEnquiries = [
        {
          _id: 'enq-001',
          enquiryId: 'ENQ12345',
          ticketId: '#TK-12345',
          fullName: 'John Doe',
          email: 'john@example.com',
          whatsappNumber: '9876543210',
          supportSubject: 'Course Query',
          createdAt: '2026-05-15T14:30:00.000Z',
          status: 'RESOLVED',
          messageDescription: 'Need details about course',
        },
        {
          _id: 'enq-002',
          enquiryId: 'ENQ12346',
          fullName: 'Jane Smith',
          email: 'jane@example.com',
          whatsappNumber: '9123456780',
          querySummary: 'Payment Issue',
          createdAt: '2026-06-20T00:15:00.000Z',
          status: 'CLOSED',
          messageDescription: 'Payment failed twice',
        },
        {
          _id: 'enq-003',
          fullName: '',
          email: '',
          whatsappNumber: '',
          createdAt: 'invalid-date',
          status: 'PENDING',
        },
        {
          _id: 'enq-004',
          createdAt: null,
          status: 'OTHER',
        },
      ];

      getContactUsEnquiries.mockResolvedValueOnce(
        mockApiResponse(mockEnquiries)
      );

      render(<ContactUsEnquiries />);

      await waitFor(() => {
        expect(screen.getByTestId('uniqueId-enq-001').textContent).toBe('TK-12345');
      });

      // Record 1 (Resolved, PM format)
      expect(screen.getByTestId('sNo-enq-001').textContent).toBe('1');
      expect(screen.getByTestId('name-enq-001').textContent).toBe('John Doe');
      expect(screen.getByTestId('email-enq-001').textContent).toBe('john@example.com');
      expect(screen.getByTestId('mobile-enq-001').textContent).toBe('9876543210');
      expect(screen.getByTestId('whatsapp-enq-001').textContent).toBe('9876543210');
      expect(screen.getByTestId('subject-enq-001').textContent).toBe('Course Query');
      expect(screen.getByTestId('status-enq-001').textContent).toBe('Resolved');
      expect(screen.getByTestId('rawDate-enq-001').textContent).toBe('2026-05-15');
      expect(screen.getByTestId('desc-enq-001').textContent).toBe('Need details about course');

      // Closed remains distinct from Resolved when reloaded from the API.
      expect(screen.getByTestId('status-enq-002').textContent).toBe('Closed');

      // Record 3 (Fallbacks: Anonymous, —, General Inquiry, Invalid date fallback)
      expect(screen.getByTestId('name-enq-003').textContent).toBe('Anonymous');
      expect(screen.getByTestId('email-enq-003').textContent).toBe('—');
      expect(screen.getByTestId('subject-enq-003').textContent).toBe('General Inquiry');
      expect(screen.getByTestId('status-enq-003').textContent).toBe('Pending');
      expect(screen.getByTestId('enquiryDate-enq-003').textContent).toBe('invalid-date');

      // Record 4 (Null date -> —, Pending)
      expect(screen.getByTestId('enquiryDate-enq-004').textContent).toBe('—');
      expect(screen.getByTestId('rawDate-enq-004').textContent).toBe('');
      expect(screen.getByTestId('status-enq-004').textContent).toBe('Pending');
      expect(screen.getByTestId('desc-enq-004').textContent).toBe('No description provided.');
    });
  });

  describe('D. Status Change Handler', () => {
    it('updates enquiry status to RESOLVED and shows success toast', async () => {
      await renderStatusChange();

      fireEvent.click(screen.getByTestId('status-change-resolved-btn'));

      await waitFor(() => {
        expect(updateContactUsEnquiryStatus).toHaveBeenCalledWith('#TK-12345', 'RESOLVED');
        expect(toast.success).toHaveBeenCalledWith('Enquiry status updated to Resolved');
      });
    });

    it('updates enquiry status to PENDING when requested', async () => {
      await renderStatusChange();

      fireEvent.click(screen.getByTestId('status-change-pending-btn'));

      await waitFor(() => {
        expect(updateContactUsEnquiryStatus).toHaveBeenCalledWith('#TK-12345', 'PENDING');
      });
    });
    it('sends CLOSED when the admin closes an enquiry', async () => {
      await renderStatusChange();

      fireEvent.click(screen.getByTestId('status-change-closed-btn'));

      await waitFor(() => {
        expect(updateContactUsEnquiryStatus).toHaveBeenCalledWith('#TK-12345', 'CLOSED');
        expect(toast.success).toHaveBeenCalledWith('Enquiry status updated to Closed');
      });
    });

    it('handles status change errors gracefully', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      await renderStatusChange({ updateError: new Error('Update failed') });

      fireEvent.click(screen.getByTestId('status-change-resolved-btn'));

      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalled();
      });

      consoleErrorSpy.mockRestore();
    });

    it('ignores status change when item is not found', async () => {
      getContactUsEnquiries.mockResolvedValueOnce(
        mockApiResponse()
      );

      render(<ContactUsEnquiries />);

      fireEvent.click(screen.getByTestId('status-change-invalid-btn'));

      expect(updateContactUsEnquiryStatus).not.toHaveBeenCalled();
    });
  });

  describe('E. Student Unique ID Mapping', () => {
    it('maps backend studentId for registered students and preserves fallback when absent', async () => {
      getContactUsEnquiries.mockResolvedValueOnce(
        mockApiResponse([
          {
            _id: 'enq-stu-1',
            ticketId: '#TK-101',
            studentId: 'HS2026001',
            fullName: 'Asha Rao',
            email: 'asha@example.com',
          },
          {
            _id: 'enq-stu-2',
            ticketId: '#TK-102',
            studentId: 'HS2026002',
            fullName: 'Vikram Nair',
            email: 'vikram@example.com',
          },
          {
            _id: 'enq-guest-3',
            ticketId: '#TK-103',
            studentId: '',
            fullName: 'Guest User',
            email: 'guest@example.com',
          },
        ])
      );

      render(<ContactUsEnquiries />);

      await waitFor(() => {
        expect(screen.getByTestId('studentId-enq-stu-1')).toHaveTextContent('HS2026001');
        expect(screen.getByTestId('studentId-enq-stu-2')).toHaveTextContent('HS2026002');
        expect(screen.getByTestId('studentId-enq-guest-3')).toHaveTextContent('');
      });
    });
  });
});
