import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ViewJobModal from '../components/ViewJobModal';
import { getAdminJobApplicants } from '../../../../services/admin/admin-jobs';

vi.mock('../../../../services/admin/admin-jobs', () => ({
  getAdminJobApplicants: vi.fn(),
}));

const job = {
  id: 'j1',
  job_id: 'j1',
  jobTitle: 'Backend Engineer',
  company: 'Acme',
  status: 'Under Review',
  recruiter: { name: 'Asha Rao' },
};

const setup = (onStatusChange, onDeletePost = vi.fn()) => {
  const onClose = vi.fn();
  render(
    <ViewJobModal
      isOpen
      onClose={onClose}
      job={job}
      onStatusChange={onStatusChange}
      onDeletePost={onDeletePost}
      onOpenApplications={vi.fn()}
    />
  );
  return { onClose, onDeletePost };
};

const expectActivityOverview = ({ total, selected, rejected, pending }) => {
  expect(screen.getByText('Total applications').nextSibling.textContent).toBe(String(total));
  expect(screen.getByText('Selected').nextSibling.textContent).toBe(String(selected));
  expect(screen.getByText('Rejected').nextSibling.textContent).toBe(String(rejected));
  expect(screen.getByText('Pending interview').nextSibling.textContent).toBe(String(pending));
};

describe('ViewJobModal status actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('closes after the status change is saved', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(true);
    const { onClose } = setup(onStatusChange);

    fireEvent.click(screen.getByText('✓ Approve / Live'));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Live' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onStatusChange).toHaveBeenCalledWith('j1', 'Live');
  });

  it('stays open when the status change fails', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(false);
    const { onClose } = setup(onStatusChange);

    fireEvent.click(screen.getByText('Reject'));
    const confirmBtn = screen.getByRole('button', { name: 'Confirm Reject' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Reason for rejection/i), {
      target: { value: 'Salary band is unclear' },
    });
    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);

    await waitFor(() =>
      expect(onStatusChange).toHaveBeenCalledWith('j1', 'Rejected', {
        reason: 'Salary band is unclear',
      })
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('asks for confirmation and required reason before deleting and closes once saved', async () => {
    const onDeletePost = vi.fn().mockResolvedValue(true);
    const { onClose } = setup(vi.fn(), onDeletePost);

    fireEvent.click(screen.getByText('Delete post'));
    const confirmBtn = screen.getByRole('button', { name: 'Confirm Delete' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Reason for deletion/i), {
      target: { value: 'Duplicate job post' },
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onDeletePost).toHaveBeenCalledWith('j1', 'Duplicate job post');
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
      target: { value: 'Unclear requirements' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }));

    await Promise.resolve();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('displays rejectionReason when job is Rejected and deletionReason when Deleted', () => {
    const { rerender } = render(
      <ViewJobModal
        isOpen
        onClose={vi.fn()}
        job={{ ...job, status: 'Rejected', rejectionReason: 'Incomplete role responsibilities' }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByTestId('admin-rejection-reason-banner')).toHaveTextContent(
      'Incomplete role responsibilities'
    );
    expect(screen.getByRole('button', { name: /Recheck \/ Need improvement/i })).toBeEnabled();

    rerender(
      <ViewJobModal
        isOpen
        onClose={vi.fn()}
        job={{ ...job, status: 'Deleted', deletionReason: 'Duplicate job listing' }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByTestId('admin-deletion-reason-banner')).toHaveTextContent(
      'Duplicate job listing'
    );
  });

  it('hides Approve and Recheck and shows This job is already expired on Expired jobs', () => {
    render(
      <ViewJobModal
        isOpen
        onClose={vi.fn()}
        job={{
          ...job,
          status: 'Expired',
          deadline: '2020-01-01',
          rawApplicationEndDate: '2020-01-01T00:00:00.000Z',
        }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByTestId('admin-expired-deadline-note')).toHaveTextContent(
      /This job is already expired/i
    );
    expect(screen.getByTestId('footer-expired-notice')).toHaveTextContent(
      'This job is already expired'
    );
    expect(screen.queryByRole('button', { name: /Approve \/ Live/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Recheck \/ Need improvement/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete post' })).toBeEnabled();
  });

  it('renders HTML description and responsibilities as formatted elements instead of raw tags', () => {
    const htmlJob = {
      ...job,
      description:
        '<p><strong>Experience:</strong> 5+ Years</p><h3>About the Role</h3><p>Lead academic operations.</p>',
      responsibilities:
        '<h3>Key Responsibilities</h3><ul><li><p>Oversee school operations.</p></li><li><p>Support teachers.</p></li></ul>',
    };

    const { container } = render(
      <ViewJobModal
        isOpen
        onClose={vi.fn()}
        job={htmlJob}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(
      screen.getAllByText('About the Role').some((element) => element.tagName === 'H3'),
    ).toBe(true);
    expect(screen.getByText('Key Responsibilities').tagName).toBe('H3');
    expect(screen.getByText('Oversee school operations.')).toBeTruthy();
    expect(container.textContent).not.toContain('<h3>');
    expect(container.textContent).not.toContain('<ul>');
  });

  it('uses provided backend activity counts without hardcoded 58/5/22/12 fallbacks', () => {
    render(
      <ViewJobModal
        isOpen
        onClose={vi.fn()}
        job={{
          ...job,
          status: 'Live',
          application: 2,
          activity: {
            totalApplications: 2,
            selected: 0,
            rejected: 1,
            pendingInterview: 1,
          },
        }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(getAdminJobApplicants).not.toHaveBeenCalled();
    expect(screen.queryByText('58')).toBeNull();
    expect(screen.queryByText('5')).toBeNull();
    expect(screen.queryByText('22')).toBeNull();
    expect(screen.queryByText('12')).toBeNull();
    expectActivityOverview({ total: 2, selected: 0, rejected: 1, pending: 1 });
  });

  it('fetches live applicant breakdown for Live jobs when job.activity is missing and never shows 58 for 0 apps', async () => {
    getAdminJobApplicants.mockResolvedValue({
      success: true,
      data: {
        data: {
          applicants: [],
          summary: { total: 2, selected: 1, rejected: 0, pending: 1 },
        },
      },
    });

    render(
      <ViewJobModal
        isOpen
        onClose={vi.fn()}
        job={{ ...job, status: 'Live', application: 0 }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    // Before fetch resolves, 0 applications must display 0 (not 58) and placeholders instead of 5/22/12
    expect(screen.queryByText('58')).toBeNull();
    expect(screen.queryByText('22')).toBeNull();

    await waitFor(() => expect(getAdminJobApplicants).toHaveBeenCalledWith('j1'));
    await waitFor(() =>
      expectActivityOverview({ total: 2, selected: 1, rejected: 0, pending: 1 })
    );
  });
});
