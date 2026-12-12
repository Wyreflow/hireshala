import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import toast from 'react-hot-toast';
import PostedJobs from '../PostedJobs';
import { getAdminJobs, updateAdminJobStatus, deleteAdminJob } from '../../../../services/admin/admin-jobs';

vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../../../../services/admin/admin-jobs', () => ({
  getAdminJobs: vi.fn(),
  updateAdminJobStatus: vi.fn(),
  deleteAdminJob: vi.fn(),
}));

vi.mock('../components/StatsSection', () => ({
  default: ({ jobs }) => <div data-testid="stats">{jobs.length}</div>,
}));

vi.mock('../components/JobsTable', () => ({
  default: ({ jobs, onStatusChange, onDeletePost, isLoading }) => (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      {jobs.map((job) => (
        <span key={job.id} data-testid={`status-${job.id}`}>
          {job.status}
        </span>
      ))}
      <button onClick={() => onStatusChange('j1', 'Live')}>approve</button>
      <button onClick={() => onStatusChange('j1', 'Recheck')}>recheck</button>
      <button onClick={() => onStatusChange('j1', 'Rejected', { reason: 'Missing salary breakdown' })}>reject-with-reason</button>
      <button onClick={() => onStatusChange('j1', 'Archived')}>unsupported</button>
      <button onClick={() => onDeletePost?.('j1', 'Fake posting details')}>delete</button>
    </div>
  ),
}));

const backendJob = (overrides = {}) => ({
  _id: 'j1',
  title: 'Backend Engineer',
  status: 'ON_HOLD',
  workMode: 'REMOTE',
  ...overrides,
});

describe('PostedJobs page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads jobs from the API and hides drafts', async () => {
    getAdminJobs.mockResolvedValue({
      success: true,
      data: { data: [backendJob(), backendJob({ _id: 'j2', status: 'DRAFT' })] },
    });

    render(<PostedJobs />);

    await waitFor(() => expect(screen.getByTestId('stats').textContent).toBe('1'));
    expect(screen.getByTestId('status-j1').textContent).toBe('On Hold');
    expect(screen.getByTestId('loading').textContent).toBe('false');
  });

  it('shows an error banner and retries on request failure', async () => {
    getAdminJobs.mockResolvedValueOnce({ success: false, message: 'Server down' });
    getAdminJobs.mockResolvedValueOnce({ success: true, data: { data: [backendJob()] } });

    render(<PostedJobs />);

    expect(await screen.findByText('Server down')).toBeTruthy();

    fireEvent.click(screen.getByText('Retry'));

    await waitFor(() => expect(screen.getByTestId('status-j1')).toBeTruthy());
    expect(screen.queryByText('Server down')).toBeNull();
    expect(getAdminJobs).toHaveBeenCalledTimes(2);
  });

  it('saves an approval through the API and updates the row', async () => {
    getAdminJobs.mockResolvedValue({ success: true, data: { data: [backendJob()] } });
    updateAdminJobStatus.mockResolvedValue({
      success: true,
      data: { data: { status: 'PUBLISHED' } },
    });

    render(<PostedJobs />);
    await screen.findByTestId('status-j1');

    fireEvent.click(screen.getByText('approve'));

    await waitFor(() => expect(screen.getByTestId('status-j1').textContent).toBe('Live'));
    expect(updateAdminJobStatus).toHaveBeenCalledWith('j1', 'PUBLISHED');
    expect(toast.success).toHaveBeenCalled();
  });

  it('keeps the row unchanged and shows the backend error when the update fails', async () => {
    getAdminJobs.mockResolvedValue({ success: true, data: { data: [backendJob()] } });
    updateAdminJobStatus.mockResolvedValue({
      success: false,
      message: 'Recruiter must be approved first.',
    });

    render(<PostedJobs />);
    await screen.findByTestId('status-j1');

    fireEvent.click(screen.getByText('approve'));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Recruiter must be approved first.')
    );
    expect(screen.getByTestId('status-j1').textContent).toBe('On Hold');
  });

  it('saves a recheck status update through the API as UNDER_REVIEW and moves the job to the review queue', async () => {
    getAdminJobs.mockResolvedValue({ success: true, data: { data: [backendJob()] } });
    updateAdminJobStatus.mockResolvedValue({
      success: true,
      data: { data: { status: 'UNDER_REVIEW' } },
    });

    render(<PostedJobs />);
    await screen.findByTestId('status-j1');

    fireEvent.click(screen.getByText('recheck'));

    await waitFor(() => expect(screen.queryByTestId('status-j1')).toBeNull());
    expect(updateAdminJobStatus).toHaveBeenCalledWith('j1', 'UNDER_REVIEW');
    expect(toast.success).toHaveBeenCalledWith('Job status updated to "Under Review"');
  });

  it('rejects a job with a mandatory reason and moves it to the review queue', async () => {
    getAdminJobs.mockResolvedValue({ success: true, data: { data: [backendJob()] } });
    updateAdminJobStatus.mockResolvedValue({
      success: true,
      data: { data: { status: 'REJECTED', rejectionReason: 'Missing salary breakdown' } },
    });

    render(<PostedJobs />);
    await screen.findByTestId('status-j1');

    fireEvent.click(screen.getByText('reject-with-reason'));

    await waitFor(() => expect(screen.queryByTestId('status-j1')).toBeNull());
    expect(updateAdminJobStatus).toHaveBeenCalledWith('j1', 'REJECTED', {
      reason: 'Missing salary breakdown',
    });
    expect(toast.success).toHaveBeenCalledWith('Job status updated to "Rejected"');
  });

  it('soft-deletes a job with reason and removes it from the active table', async () => {
    getAdminJobs.mockResolvedValue({ success: true, data: { data: [backendJob()] } });
    deleteAdminJob.mockResolvedValue({ success: true, data: { data: { status: 'DELETED' } } });

    render(<PostedJobs />);
    await screen.findByTestId('status-j1');

    fireEvent.click(screen.getByText('delete'));

    await waitFor(() => expect(screen.queryByTestId('status-j1')).toBeNull());
    expect(deleteAdminJob).toHaveBeenCalledWith('j1', 'Fake posting details');
    expect(toast.success).toHaveBeenCalledWith('Job post deleted successfully');
  });

  it('rejects labels the backend does not support without calling the API', async () => {
    getAdminJobs.mockResolvedValue({ success: true, data: { data: [backendJob()] } });

    render(<PostedJobs />);
    await screen.findByTestId('status-j1');

    fireEvent.click(screen.getByText('unsupported'));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('"Archived" is not supported yet')
    );
    expect(updateAdminJobStatus).not.toHaveBeenCalled();
  });
});
