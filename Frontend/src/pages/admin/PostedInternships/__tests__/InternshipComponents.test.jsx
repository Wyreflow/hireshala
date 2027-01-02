import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import StatsSection from '../components/StatsSection';
import ViewInternshipModal from '../components/ViewInternshipModal';
import InternshipTable from '../components/InternshipTable';
import { tokenStorage } from '../../../../utils/helper/tokenStorage';

vi.mock('../../../../components/admin/common', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    AdminStatsGrid: ({ stats }) => (
      <div>
        {stats.map((stat) => (
          <span key={stat.title} data-testid={stat.title}>
            {stat.value}
          </span>
        ))}
      </div>
    ),
  };
});

describe('StatsSection', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts internships posted today, this month and this year from real dates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 20, 12, 0, 0));

    const internships = [
      { postedDate: '2026-11-20' },
      { postedDate: '2026-11-02' },
      { postedDate: '2026-03-15' },
      { postedDate: '2025-12-31' },
      { postedDate: '' },
    ];

    render(<StatsSection internships={internships} />);

    expect(screen.getByTestId('Total Internships').textContent).toBe('5');
    expect(screen.getByTestId('Posted Today').textContent).toBe('1');
    expect(screen.getByTestId('Posted This Month').textContent).toBe('2');
    expect(screen.getByTestId('Posted This Year').textContent).toBe('3');
  });

  it('shows zeros when there are no internships instead of fake numbers', () => {
    render(<StatsSection />);

    expect(screen.getByTestId('Total Internships').textContent).toBe('0');
    expect(screen.getByTestId('Posted Today').textContent).toBe('0');
    expect(screen.getByTestId('Posted This Month').textContent).toBe('0');
    expect(screen.getByTestId('Posted This Year').textContent).toBe('0');
  });
});

describe('ViewInternshipModal status actions', () => {
  const internship = {
    id: 'i1',
    title: 'Frontend Intern',
    company: 'Acme',
    status: 'Under Review',
    recruiter: { name: 'Asha Rao' },
  };

  const setup = (onStatusChange, onDeletePost = vi.fn()) => {
    const onClose = vi.fn();
    render(
      <ViewInternshipModal
        isOpen
        onClose={onClose}
        internship={internship}
        onStatusChange={onStatusChange}
        onDeletePost={onDeletePost}
        onOpenApplications={vi.fn()}
      />
    );
    return { onClose, onDeletePost };
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    tokenStorage.setVerifiedUser({ role: 'admin', canExportCsv: true });
  });

  it('closes after the status change is saved', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(true);
    const { onClose } = setup(onStatusChange);

    fireEvent.click(screen.getByText('✓ Approve / Live'));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Live' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onStatusChange).toHaveBeenCalledWith('i1', 'Live');
  });

  it('stays open when the status change fails', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(false);
    const { onClose } = setup(onStatusChange);

    fireEvent.click(screen.getByText('Reject'));
    const confirmBtn = screen.getByRole('button', { name: 'Confirm Reject' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Reason for rejection/i), {
      target: { value: 'Missing stipend details' },
    });
    fireEvent.click(confirmBtn);

    await waitFor(() =>
      expect(onStatusChange).toHaveBeenCalledWith('i1', 'Rejected', {
        reason: 'Missing stipend details',
      })
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('asks for confirmation and required reason before deleting and closes once saved', async () => {
    const onDeletePost = vi.fn().mockResolvedValue(true);
    const { onClose } = setup(vi.fn(), onDeletePost);

    fireEvent.click(screen.getByText('Delete post'));
    fireEvent.change(screen.getByLabelText(/Reason for deletion/i), {
      target: { value: 'Policy violation found' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onDeletePost).toHaveBeenCalledWith('i1', 'Policy violation found');
  });

  it('does nothing when the delete confirmation is cancelled', () => {
    const onDeletePost = vi.fn();
    const { onClose } = setup(vi.fn(), onDeletePost);

    fireEvent.click(screen.getByText('Delete post'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onDeletePost).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not throw when no status handler is provided', async () => {
    const { onClose } = setup(undefined);

    fireEvent.click(screen.getByText('Reject'));
    fireEvent.change(screen.getByLabelText(/Reason for rejection/i), {
      target: { value: 'Incomplete internship duration' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }));

    await Promise.resolve();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('displays rejectionReason when internship is Rejected and deletionReason when Deleted', () => {
    const { rerender } = render(
      <ViewInternshipModal
        isOpen
        onClose={vi.fn()}
        internship={{ ...internship, status: 'Rejected', rejectionReason: 'Missing stipend info' }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByTestId('admin-rejection-reason-banner')).toHaveTextContent(
      'Missing stipend info'
    );
    expect(screen.getByRole('button', { name: /Recheck \/ Need improvement/i })).toBeEnabled();

    rerender(
      <ViewInternshipModal
        isOpen
        onClose={vi.fn()}
        internship={{ ...internship, status: 'Deleted', deletionReason: 'Expired internship' }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByTestId('admin-deletion-reason-banner')).toHaveTextContent(
      'Expired internship'
    );
  });

  it('hides Approve and Recheck and shows This internship is already expired on Expired internships', () => {
    render(
      <ViewInternshipModal
        isOpen
        onClose={vi.fn()}
        internship={{
          ...internship,
          status: 'Expired',
          applicationEndDate: '2020-01-01',
          rawApplicationDeadline: '2020-01-01T00:00:00.000Z',
        }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByTestId('admin-expired-deadline-note')).toHaveTextContent(
      /This internship is already expired/i
    );
    expect(screen.getByTestId('footer-expired-notice')).toHaveTextContent(
      'This internship is already expired'
    );
    expect(screen.queryByRole('button', { name: /Approve \/ Live/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Recheck \/ Need improvement/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete post' })).toBeEnabled();
  });
});

describe('InternshipTable data source', () => {
  const internship = {
    id: 'i1',
    uniqueId: 'HSPI01',
    title: 'Frontend Intern',
    company: 'Acme',
    stipend: '₹10,000 /month',
    openings: 6,
    mode: 'remote',
    status: 'Under Review',
    postedDate: '2026-11-18',
    recruiterName: 'Asha Rao',
    recruiter: { name: 'Asha Rao', email: 'asha@acme.com' },
  };

  it('shows a loading message while internships are being fetched', () => {
    render(<InternshipTable internships={[]} isLoading />);

    expect(screen.getByText('Loading internship posts...')).toBeTruthy();
  });

  it('shows the empty state instead of fake rows when there are no internships', () => {
    render(<InternshipTable internships={[]} />);

    expect(
      screen.getByText('No internship posts found matching your search and filter criteria.')
    ).toBeTruthy();
  });

  it('renders the Internship ID column immediately after Internship Profile and falls back gracefully', () => {
    render(
      <InternshipTable
        internships={[
          internship,
          {
            ...internship,
            id: 'i2',
            uniqueId: 'HSPI02',
            title: 'Design Intern',
            recruiterName: 'Rohan Mehta',
            recruiter: { name: 'Rohan Mehta', email: 'rohan@acme.com' },
            openings: null,
          },
          {
            ...internship,
            id: 'i3',
            uniqueId: '',
            title: 'Legacy Intern',
            recruiterName: 'Meera Nair',
            recruiter: { name: 'Meera Nair', email: 'meera@acme.com' },
          },
        ]}
      />
    );

    expect(screen.getByText('Frontend Intern')).toBeTruthy();
    expect(screen.getByText('Asha Rao')).toBeTruthy();

    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers.slice(0, 9)).toEqual([
      'S.No',
      'Internship Profile',
      'Internship ID',
      'Recruiter Name',
      'Recruiter ID',
      'Company Name',
      'Mobile No.',
      'Email ID',
      'Stipend',
    ]);
    expect(headers[headers.length - 1]).toBe('Action');

    const internshipIdIdx = headers.indexOf('Internship ID');
    const stipendIdx = headers.indexOf('Stipend');
    const openingsIdx = headers.indexOf('No. of Openings');
    const modeIdx = headers.indexOf('Work Mode');
    expect(stipendIdx).toBeGreaterThan(-1);
    expect(openingsIdx).toBe(stipendIdx + 1);
    expect(modeIdx).toBe(openingsIdx + 1);

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0].querySelectorAll('td')[internshipIdIdx].textContent).toBe('HSPI01');
    expect(rows[1].querySelectorAll('td')[internshipIdIdx].textContent).toBe('HSPI02');
    expect(rows[2].querySelectorAll('td')[internshipIdIdx].textContent).toBe('-');
    expect(rows[0].querySelectorAll('td')[openingsIdx].textContent).toBe('6');
    expect(rows[1].querySelectorAll('td')[openingsIdx].textContent).toBe('-');
  });

  it('filters internships by Internship ID search term', () => {
    render(
      <InternshipTable
        internships={[
          internship,
          {
            ...internship,
            id: 'i2',
            uniqueId: 'HSPI02',
            title: 'Design Intern',
            recruiterName: 'Rohan Mehta',
            recruiter: { name: 'Rohan Mehta', email: 'rohan@acme.com' },
          },
        ]}
      />
    );

    const search = screen.getByPlaceholderText(/search internship/i);
    fireEvent.change(search, { target: { value: 'HSPI02' } });

    expect(screen.queryByText('Frontend Intern')).toBeNull();
    expect(screen.getByText('Design Intern')).toBeTruthy();
    expect(screen.getByText('HSPI02')).toBeTruthy();
  });

  it('defaults to an empty list when no internships prop is passed', () => {
    render(<InternshipTable />);

    expect(
      screen.getByText('No internship posts found matching your search and filter criteria.')
    ).toBeTruthy();
  });

  it('includes NO. OF OPENINGS between STIPEND and WORK MODE in CSV export', () => {
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const origBlob = globalThis.Blob;
    let csvContent = '';
    globalThis.Blob = class MockBlob extends origBlob {
      constructor(parts, opts) {
        super(parts, opts);
        csvContent = parts.join('');
      }
    };

    try {
      render(<InternshipTable internships={[internship]} />);
      fireEvent.click(screen.getByRole('button', { name: /export data/i }));
      expect(csvContent).toContain('"STIPEND","NO. OF OPENINGS","WORK MODE"');
      expect(csvContent).toContain('"₹10,000 /month","6","remote"');
    } finally {
      globalThis.Blob = origBlob;
      clickSpy.mockRestore();
    }
  });
});
