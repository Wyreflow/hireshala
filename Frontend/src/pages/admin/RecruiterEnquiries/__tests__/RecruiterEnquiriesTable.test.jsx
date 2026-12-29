import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import RecruiterEnquiriesTable from '../components/RecruiterEnquiriesTable';
import RecruiterEnquiryModal from '../components/RecruiterEnquiryModal';

const mockEnquiry = {
  id: 'enq-1',
  ticketId: 'TKT-2026-001',
  recruiterId: 'HSR000111',
  uniqueId: 'HSR000111',
  recruiterName: 'John Doe',
  companyName: 'Acme Corp',
  email: 'john@acme.com',
  mobile: '9876543210',
  designation: 'HR Lead',
  enquiryDate: '23 Nov 2026',
  category: 'Job Posting',
  subject: 'Cannot post job',
  pendingDays: 3,
  status: 'Pending',
  message: 'Details about the issue',
};

describe('RecruiterEnquiriesTable', () => {
  it('shows loading message when isLoading is true', () => {
    render(<RecruiterEnquiriesTable enquiries={[]} isLoading={true} />);

    expect(screen.getByText('Loading recruiter enquiries...')).toBeTruthy();
  });

  it('shows empty state message when enquiries array is empty', () => {
    render(<RecruiterEnquiriesTable enquiries={[]} isLoading={false} />);

    expect(
      screen.getByText('No recruiter enquiries found matching your criteria.')
    ).toBeTruthy();
  });

  it('renders enquiries properly when provided', () => {
    const handleViewDetails = vi.fn();
    const handleSort = vi.fn();
    render(
      <RecruiterEnquiriesTable
        enquiries={[mockEnquiry]}
        totalItems={1}
        currentPage={1}
        rowsPerPage={10}
        onPendingDaysSortChange={handleSort}
        onViewDetails={handleViewDetails}
      />
    );

    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers.slice(0, 4)).toEqual(['S.No.', 'Ticket ID', 'Recruiter Name', 'Recruiter ID']);
    const pendingIdx = headers.indexOf('Pending Days');
    expect(pendingIdx).toBeGreaterThan(-1);
    expect(headers[pendingIdx + 1]).toBe('Status');
    expect(screen.getByText('3 Days')).toBeTruthy();
    fireEvent.click(screen.getByRole('columnheader', { name: /Pending Days/i }));
    expect(handleSort).toHaveBeenCalledWith('asc');
    expect(screen.queryByText('Unique ID')).toBeNull();
    const ticketCell = screen.getByText('TKT-2026-001');
    expect(ticketCell.className).toContain('font-bold');
    expect(ticketCell.className).toContain('text-[#2563EB]');
    expect(screen.getByText('HSR000111')).toBeTruthy();
    expect(screen.getByText('John Doe')).toBeTruthy();
    expect(screen.getByText('Acme Corp')).toBeTruthy();
    expect(screen.getByText('Job Posting')).toBeTruthy();

    const viewBtn = screen.getByText('View Details');
    fireEvent.click(viewBtn);
    expect(handleViewDetails).toHaveBeenCalledWith(mockEnquiry);
  });

  it('shows Ticket ID, Recruiter ID, and custom Other category in the enquiry details modal only', () => {
    const otherEnquiry = {
      ...mockEnquiry,
      category: 'Other',
      customCategory: 'Billing Clarification',
    };

    const { rerender } = render(
      <RecruiterEnquiriesTable
        enquiries={[otherEnquiry]}
        totalItems={1}
        currentPage={1}
        rowsPerPage={10}
        onViewDetails={vi.fn()}
      />
    );

    expect(screen.getByText('Other')).toBeTruthy();
    expect(screen.queryByText('Other - Billing Clarification')).toBeNull();

    rerender(
      <RecruiterEnquiryModal
        isOpen
        onClose={vi.fn()}
        enquiry={otherEnquiry}
        onToggleStatus={vi.fn()}
      />
    );

    expect(screen.getByText('TKT-2026-001')).toBeTruthy();
    expect(screen.getByText('Recruiter ID: HSR000111')).toBeTruthy();
    expect(screen.getByText('Other - Billing Clarification')).toBeTruthy();
  });

  it('handles default props without crashing', () => {
    render(<RecruiterEnquiriesTable />);
    expect(
      screen.getByText('No recruiter enquiries found matching your criteria.')
    ).toBeTruthy();
  });
});
