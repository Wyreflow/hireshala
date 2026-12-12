import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OpportunityModalFooter from '../OpportunityModalFooter';
import ViewJobModal from '../../../../pages/admin/PostedJobs/components/ViewJobModal';
import ViewInternshipModal from '../../../../pages/admin/PostedInternships/components/ViewInternshipModal';

describe('OpportunityModalFooter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('triggers Recheck and closes modal on success', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(true);
    const onClose = vi.fn();

    render(
      <OpportunityModalFooter
        itemId="opp-1"
        isLive={false}
        deleteConfirmMessage="Delete?"
        onStatusChange={onStatusChange}
        onClose={onClose}
      />
    );

    expect(screen.queryByRole('button', { name: /^On hold$/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Recheck \/ Need improvement/i }));

    await waitFor(() => {
      expect(onStatusChange).toHaveBeenCalledWith('opp-1', 'Recheck');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('prevents duplicate submissions while status update is in flight', async () => {
    let resolveUpdate;
    const onStatusChange = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    const onClose = vi.fn();

    render(
      <OpportunityModalFooter
        itemId="opp-1"
        isLive={false}
        deleteConfirmMessage="Delete?"
        onStatusChange={onStatusChange}
        onClose={onClose}
      />
    );

    const recheckBtn = screen.getByRole('button', { name: /Recheck \/ Need improvement/i });
    const approveBtn = screen.getByRole('button', { name: /Approve \/ Live/i });

    fireEvent.click(recheckBtn);
    fireEvent.click(recheckBtn);
    fireEvent.click(approveBtn);

    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(recheckBtn).toBeDisabled();
    expect(approveBtn).toBeDisabled();

    resolveUpdate(true);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it.each([
    { label: 'ViewJobModal', Component: ViewJobModal, propKey: 'job', id: 'j1' },
    { label: 'ViewInternshipModal', Component: ViewInternshipModal, propKey: 'internship', id: 'i1' },
  ])('$label supports Recheck and omits On hold', async ({ Component, propKey, id }) => {
    const onStatusChange = vi.fn().mockResolvedValue(true);
    const onClose = vi.fn();
    const props = { isOpen: true, onClose, onStatusChange, onOpenApplications: vi.fn(), [propKey]: { id, status: 'Under Review' } };

    render(<Component {...props} />);
    expect(screen.queryByRole('button', { name: /^On hold$/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Recheck \/ Need improvement/i }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onStatusChange).toHaveBeenCalledWith(id, 'Recheck');
  });

  it.each(['Rejected', 'On Hold', 'Closed', 'Live'])(
    'shows and enables Recheck when post status is %s',
    (status) => {
      render(
        <OpportunityModalFooter
          itemId="opp-1"
          status={status}
          isLive={status === 'Live'}
          deleteConfirmMessage="Delete?"
          onStatusChange={vi.fn()}
          onClose={vi.fn()}
        />
      );

      const recheckBtn = screen.getByRole('button', { name: /Recheck \/ Need improvement/i });
      expect(recheckBtn).toBeEnabled();
    }
  );

  it('hides Approve and Recheck and shows an expired notice when post status is Expired', () => {
    render(
      <OpportunityModalFooter
        itemId="opp-1"
        status="Expired"
        isLive={false}
        entityLabel="job"
        deleteConfirmMessage="Delete?"
        onStatusChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /Approve \/ Live/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Recheck \/ Need improvement/i })).toBeNull();
    expect(screen.getByTestId('footer-expired-notice')).toHaveTextContent(
      'This job is already expired'
    );
  });

  it('requires at least 5 characters in the rejection comment modal before submitting trimmed reason', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(true);
    const onClose = vi.fn();

    render(
      <OpportunityModalFooter
        itemId="opp-1"
        status="Live"
        isLive
        deleteConfirmMessage="Delete?"
        onStatusChange={onStatusChange}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onStatusChange).not.toHaveBeenCalled();

    const submitBtn = screen.getByRole('button', { name: 'Confirm Reject' });
    expect(submitBtn).toBeDisabled();

    const textarea = screen.getByLabelText(/Reason for rejection/i);
    fireEvent.change(textarea, { target: { value: '  bad  ' } });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(textarea, { target: { value: '  Needs salary range  ' } });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(onStatusChange).toHaveBeenCalledWith('opp-1', 'Rejected', {
        reason: 'Needs salary range',
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
