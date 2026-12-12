import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import toast from 'react-hot-toast';
import PostedInternships from '../PostedInternships';
import {
  getAdminInternships,
  updateAdminInternshipStatus,
  deleteAdminInternship,
} from '../../../../services/admin/admin-internships';

vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../../../../services/admin/admin-internships', () => ({
  getAdminInternships: vi.fn(),
  updateAdminInternshipStatus: vi.fn(),
  deleteAdminInternship: vi.fn(),
}));

vi.mock('../components/StatsSection', () => ({
  default: ({ internships }) => <div data-testid="stats">{internships.length}</div>,
}));

vi.mock('../components/InternshipTable', () => ({
  default: ({ internships, onStatusChange, onDeletePost, isLoading }) => (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      {internships.map((item) => (
        <span key={item.id} data-testid={`status-${item.id}`}>
          {item.status}
        </span>
      ))}
      <button onClick={() => onStatusChange('i1', 'Live')}>approve</button>
      <button onClick={() => onStatusChange('i1', 'Recheck')}>recheck</button>
      <button onClick={() => onStatusChange('i1', 'Rejected', { reason: 'Unclear stipend details' })}>reject-with-reason</button>
      <button onClick={() => onStatusChange('i1', 'Archived')}>unsupported</button>
      <button onClick={() => onDeletePost?.('i1', 'Duplicate internship post')}>delete</button>
    </div>
  ),
}));

const backendInternship = (overrides = {}) => ({
  _id: 'i1',
  title: 'Frontend Intern',
  status: 'ON_HOLD',
  workMode: 'REMOTE',
  ...overrides,
});

const pageResponse = (internships, totalPages = 1) => ({
  success: true,
  data: { data: { internships, pagination: { totalPages } } },
});

describe('PostedInternships page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads internships from the API and hides drafts', async () => {
    getAdminInternships.mockResolvedValue(
      pageResponse([backendInternship(), backendInternship({ _id: 'i2', status: 'DRAFT' })])
    );

    render(<PostedInternships />);

    await waitFor(() => expect(screen.getByTestId('stats').textContent).toBe('1'));
    expect(screen.getByTestId('status-i1').textContent).toBe('On Hold');
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(getAdminInternships).toHaveBeenCalledWith({ page: 1, limit: 50 });
  });

  it('fetches every page when the backend has more than one', async () => {
    getAdminInternships
      .mockResolvedValueOnce(pageResponse([backendInternship()], 2))
      .mockResolvedValueOnce(pageResponse([backendInternship({ _id: 'i2' })], 2));

    render(<PostedInternships />);

    await waitFor(() => expect(screen.getByTestId('stats').textContent).toBe('2'));
    expect(getAdminInternships).toHaveBeenCalledTimes(2);
    expect(getAdminInternships).toHaveBeenLastCalledWith({ page: 2, limit: 50 });
  });

  it('shows an error banner and retries on request failure', async () => {
    getAdminInternships.mockResolvedValueOnce({ success: false, message: 'Server down' });
    getAdminInternships.mockResolvedValueOnce(pageResponse([backendInternship()]));

    render(<PostedInternships />);

    expect(await screen.findByText('Server down')).toBeTruthy();

    fireEvent.click(screen.getByText('Retry'));

    await waitFor(() => expect(screen.getByTestId('status-i1')).toBeTruthy());
    expect(screen.queryByText('Server down')).toBeNull();
    expect(getAdminInternships).toHaveBeenCalledTimes(2);
  });

  it('falls back to a default error message when the API gives none', async () => {
    getAdminInternships.mockResolvedValue({ success: false });

    render(<PostedInternships />);

    expect(await screen.findByText('Failed to load internships')).toBeTruthy();
  });

  it('saves an approval through the API and updates the row', async () => {
    getAdminInternships.mockResolvedValue(pageResponse([backendInternship()]));
    updateAdminInternshipStatus.mockResolvedValue({
      success: true,
      data: { data: { status: 'PUBLISHED' } },
    });

    render(<PostedInternships />);
    await screen.findByTestId('status-i1');

    fireEvent.click(screen.getByText('approve'));

    await waitFor(() => expect(screen.getByTestId('status-i1').textContent).toBe('Live'));
    expect(updateAdminInternshipStatus).toHaveBeenCalledWith('i1', 'PUBLISHED');
    expect(toast.success).toHaveBeenCalled();
  });

  it('keeps the row unchanged and shows the backend error when the update fails', async () => {
    getAdminInternships.mockResolvedValue(pageResponse([backendInternship()]));
    updateAdminInternshipStatus.mockResolvedValue({
      success: false,
      message: 'Cannot publish internship: Recruiter must be approved first.',
    });

    render(<PostedInternships />);
    await screen.findByTestId('status-i1');

    fireEvent.click(screen.getByText('approve'));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Cannot publish internship: Recruiter must be approved first.'
      )
    );
    expect(screen.getByTestId('status-i1').textContent).toBe('On Hold');
  });

  it('uses a default message when the status update fails without one', async () => {
    getAdminInternships.mockResolvedValue(pageResponse([backendInternship()]));
    updateAdminInternshipStatus.mockResolvedValue({ success: false });

    render(<PostedInternships />);
    await screen.findByTestId('status-i1');

    fireEvent.click(screen.getByText('approve'));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Failed to update internship status')
    );
  });

  it('saves a recheck status update through the API as UNDER_REVIEW and moves the internship to the review queue', async () => {
    getAdminInternships.mockResolvedValue(pageResponse([backendInternship()]));
    updateAdminInternshipStatus.mockResolvedValue({
      success: true,
      data: { data: { status: 'UNDER_REVIEW' } },
    });

    render(<PostedInternships />);
    await screen.findByTestId('status-i1');

    fireEvent.click(screen.getByText('recheck'));

    await waitFor(() => expect(screen.queryByTestId('status-i1')).toBeNull());
    expect(updateAdminInternshipStatus).toHaveBeenCalledWith('i1', 'UNDER_REVIEW');
    expect(toast.success).toHaveBeenCalledWith('Internship status updated to "Under Review"');
  });

  it('rejects an internship with a mandatory reason and moves it to the review queue', async () => {
    getAdminInternships.mockResolvedValue(pageResponse([backendInternship()]));
    updateAdminInternshipStatus.mockResolvedValue({
      success: true,
      data: { data: { status: 'REJECTED', rejectionReason: 'Unclear stipend details' } },
    });

    render(<PostedInternships />);
    await screen.findByTestId('status-i1');

    fireEvent.click(screen.getByText('reject-with-reason'));

    await waitFor(() => expect(screen.queryByTestId('status-i1')).toBeNull());
    expect(updateAdminInternshipStatus).toHaveBeenCalledWith('i1', 'REJECTED', {
      reason: 'Unclear stipend details',
    });
    expect(toast.success).toHaveBeenCalledWith('Internship status updated to "Rejected"');
  });

  it('soft-deletes an internship with reason and removes it from the active table', async () => {
    getAdminInternships.mockResolvedValue(pageResponse([backendInternship()]));
    deleteAdminInternship.mockResolvedValue({ success: true, data: { data: { status: 'DELETED' } } });

    render(<PostedInternships />);
    await screen.findByTestId('status-i1');

    fireEvent.click(screen.getByText('delete'));

    await waitFor(() => expect(screen.queryByTestId('status-i1')).toBeNull());
    expect(deleteAdminInternship).toHaveBeenCalledWith('i1', 'Duplicate internship post');
    expect(toast.success).toHaveBeenCalledWith('Internship post deleted successfully');
  });

  it('rejects labels the backend does not support without calling the API', async () => {
    getAdminInternships.mockResolvedValue(pageResponse([backendInternship()]));

    render(<PostedInternships />);
    await screen.findByTestId('status-i1');

    fireEvent.click(screen.getByText('unsupported'));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('"Archived" is not supported yet')
    );
    expect(updateAdminInternshipStatus).not.toHaveBeenCalled();
  });
});
