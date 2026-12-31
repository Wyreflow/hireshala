import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import toast from 'react-hot-toast';
import RecruiterAccounts from '../RecruiterAccounts';
import {
  getAdminRecruiters,
  getAdminRecruiterById,
  getAdminRecruiterOverview,
  updateAdminRecruiterStatus,
  updateAdminRecruiterAccess,
} from '../../../../services/admin/admin-recruiters';
import { updateAdminRecruiterPlan } from '../../../../services/admin/admin-recruiter-plans';

vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../../../../services/admin/admin-recruiters', () => ({
  getAdminRecruiters: vi.fn(),
  getAdminRecruiterById: vi.fn(),
  getAdminRecruiterOverview: vi.fn(),
  updateAdminRecruiterStatus: vi.fn(),
  updateAdminRecruiterAccess: vi.fn(),
}));

vi.mock('../../../../services/admin/admin-recruiter-plans', () => ({
  updateAdminRecruiterPlan: vi.fn(),
}));

vi.mock('../Components/StatsOverview', () => ({
  default: ({ stats }) => (
    <div>
      <span data-testid="total">{stats.total}</span>
      <span data-testid="today">{stats.createdToday}</span>
      <span data-testid="month">{stats.createdThisMonth}</span>
      <span data-testid="year">{stats.createdThisYear}</span>
    </div>
  ),
}));

vi.mock('../Components/SearchFilter', () => ({
  default: ({ onLastLoginFilterChange }) => (
    <div>
      {['Today', 'This Week', 'This Month', 'Never'].map((option) => (
        <button key={option} onClick={() => onLastLoginFilterChange(option)}>
          {`login:${option}`}
        </button>
      ))}
    </div>
  ),
}));

vi.mock('../Components/ViewRecruiterModal', () => ({
  default: () => null,
}));

vi.mock('../../../../components/admin/common/CommonPagination', () => ({
  default: () => null,
}));

vi.mock('../Components/RecruiterTable', () => ({
  default: ({ rows, onViewRecruiter }) => (
    <div>
      {rows.map((row) => (
        <button key={row.id} onClick={() => onViewRecruiter(row)}>
          {`${row.name} - ${row.status}`}
        </button>
      ))}
    </div>
  ),
}));

vi.mock('../Components/RecruiterAccountDetails', () => ({
  default: ({ recruiter, onUpdateStatus, onAccessAction, onUpdatePlan, onDelete, onBack }) => (
    <div>
      <span data-testid="detail-status">{recruiter.status}</span>
      <span data-testid="detail-industry">{recruiter.industry}</span>
      <span data-testid="detail-posts">{recruiter.stats?.totalPosts}</span>
      <span data-testid="detail-failed">{String(Boolean(recruiter.overviewFailed))}</span>
      <span data-testid="detail-plan-type">{recruiter.plan?.planType || 'Default'}</span>
      <span data-testid="detail-plan-limit">{String(recruiter.plan?.customFreeLimit ?? '')}</span>
      <button onClick={() => onUpdateStatus(recruiter.id, 'Verified', 'Not blocked')}>verify</button>
      <button onClick={() => onUpdateStatus(recruiter.id, 'Rejected', undefined, 'Docs unclear')}>reject</button>
      <button onClick={() => onUpdateStatus(recruiter.id, 'Blacklist')}>unsupported</button>
      <button onClick={() => onAccessAction(recruiter.id, 'block', 'Spam')}>block</button>
      <button onClick={() => onAccessAction(recruiter.id, 'unblock')}>unblock</button>
      <button onClick={() => onAccessAction(recruiter.id, 'blacklist', 'Fraud')}>blacklist</button>
      <button onClick={() => onAccessAction(recruiter.id, 'unblacklist')}>unblacklist</button>
      <button
        onClick={() =>
          onUpdatePlan(recruiter.id, {
            planType: 'Custom',
            customFreeLimit: 25,
            customAppLimitType: 'Number',
            customAppLimitNumber: 200,
            customVisibilityDays: 45,
            customPlanPrice: 4999,
            customValidFrom: '2026-12-01',
            customValidTo: '2027-06-30',
          })
        }
      >
        save-custom-plan
      </button>
      <button onClick={() => onUpdatePlan(recruiter.id, { planType: 'Default' })}>
        switch-free-plan
      </button>
      <button onClick={() => onDelete(recruiter.id, 'Left')}>delete</button>
      <span data-testid="detail-access">{recruiter.accessState}</span>
      <span data-testid="detail-blocked">{String(recruiter.accessBlocked)}</span>
      <button onClick={onBack}>back</button>
    </div>
  ),
}));

const row = (overrides = {}) => ({
  id: 'rec1',
  recruiterName: 'Asha Rao',
  companyName: 'Acme',
  joiningDate: '2026-11-18T10:00:00.000Z',
  companyEmail: 'hr@acme.com',
  contactNumber: '9999999999',
  lastLogin: null,
  accountStatus: 'under_review',
  ...overrides,
});

const listResponse = (recruiters, totalPages = 1) => ({
  success: true,
  data: { data: { recruiters, pagination: { totalPages } } },
});

const openFirstRecruiter = async () => {
  fireEvent.click(await screen.findByText('Asha Rao - Pending Verification'));
  await screen.findByTestId('detail-status');
};

describe('RecruiterAccounts page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminRecruiterById.mockResolvedValue({ success: false });
    getAdminRecruiterOverview.mockResolvedValue({ success: false });
    updateAdminRecruiterAccess.mockResolvedValue({ success: false });
    updateAdminRecruiterPlan.mockResolvedValue({ success: false });
  });

  it('loads recruiters from the API', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));

    render(<RecruiterAccounts />);

    expect(await screen.findByText('Asha Rao - Pending Verification')).toBeTruthy();
    expect(screen.getByTestId('total').textContent).toBe('1');
    expect(getAdminRecruiters).toHaveBeenCalledWith({ page: 1, limit: 100 });
  });

  it('fetches every page when the backend has more than one', async () => {
    getAdminRecruiters
      .mockResolvedValueOnce(listResponse([row()], 2))
      .mockResolvedValueOnce(listResponse([row({ id: 'rec2', recruiterName: 'Ben Roy' })], 2));

    render(<RecruiterAccounts />);

    await waitFor(() => expect(screen.getByTestId('total').textContent).toBe('2'));
    expect(getAdminRecruiters).toHaveBeenCalledTimes(2);
    expect(getAdminRecruiters).toHaveBeenLastCalledWith({ page: 2, limit: 100 });
  });

  it('shows an error banner and retries when loading fails', async () => {
    getAdminRecruiters
      .mockResolvedValueOnce({ success: false, message: 'Server down' })
      .mockResolvedValueOnce(listResponse([row()]));

    render(<RecruiterAccounts />);

    expect(await screen.findByText('Server down')).toBeTruthy();

    fireEvent.click(screen.getByText('Retry'));

    expect(await screen.findByText('Asha Rao - Pending Verification')).toBeTruthy();
    expect(screen.queryByText('Server down')).toBeNull();
  });

  it('enriches the recruiter with company details when opened', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    getAdminRecruiterById.mockResolvedValue({
      success: true,
      data: { data: { industry: 'Software' } },
    });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    await waitFor(() => expect(screen.getByTestId('detail-industry').textContent).toBe('Software'));
    expect(getAdminRecruiterById).toHaveBeenCalledWith('rec1');
  });

  it('adds the real profile, counts and hired candidates from the overview', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    getAdminRecruiterOverview.mockResolvedValue({
      success: true,
      data: { data: { profile: {}, company: {}, stats: { totalPosts: 7 }, hiredCandidates: [] } },
    });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    await waitFor(() => expect(screen.getByTestId('detail-posts').textContent).toBe('7'));
    expect(getAdminRecruiterOverview).toHaveBeenCalledWith('rec1');
    expect(screen.getByTestId('detail-failed').textContent).toBe('false');
  });

  it('marks the overview as failed when it cannot be loaded', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    await waitFor(() => expect(screen.getByTestId('detail-failed').textContent).toBe('true'));
  });

  it('saves a verification through the API and updates the status', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterStatus.mockResolvedValue({
      success: true,
      data: { data: { accountStatus: 'approved' } },
    });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('verify'));

    await waitFor(() => expect(screen.getByTestId('detail-status').textContent).toBe('Verified'));
    expect(updateAdminRecruiterStatus).toHaveBeenCalledWith('rec1', 'approved', undefined);
    expect(toast.success).toHaveBeenCalled();
  });

  it('keeps the status and shows the backend error when the update fails', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterStatus.mockResolvedValue({ success: false, message: 'Not allowed' });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('verify'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not allowed'));
    expect(screen.getByTestId('detail-status').textContent).toBe('Pending Verification');
  });

  it('does not call the API for statuses the backend does not support', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('unsupported'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Invalid recruiter status selected.'));
    expect(updateAdminRecruiterStatus).not.toHaveBeenCalled();
  });

  it('sends the reason when rejecting a recruiter', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterStatus.mockResolvedValue({
      success: true,
      data: { data: { accountStatus: 'rejected' } },
    });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('reject'));

    await waitFor(() => expect(screen.getByTestId('detail-status').textContent).toBe('Rejected'));
    expect(updateAdminRecruiterStatus).toHaveBeenCalledWith('rec1', 'rejected', 'Docs unclear');
  });

  it('blocks and unblocks a recruiter through the access endpoint', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterAccess.mockResolvedValueOnce({
      success: true,
      data: { data: { accessStatus: 'blocked', accessReason: 'Spam' } },
    });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('block'));

    await waitFor(() => expect(screen.getByTestId('detail-access').textContent).toBe('blocked'));
    expect(updateAdminRecruiterAccess).toHaveBeenCalledWith('rec1', 'block', 'Spam');
    expect(screen.getByTestId('detail-blocked').textContent).toBe('true');
    expect(screen.getByTestId('detail-status').textContent).toBe('Pending Verification');

    updateAdminRecruiterAccess.mockResolvedValueOnce({
      success: true,
      data: { data: { accessStatus: 'active', accessReason: '' } },
    });
    fireEvent.click(screen.getByText('unblock'));

    await waitFor(() => expect(screen.getByTestId('detail-access').textContent).toBe('active'));
    expect(screen.getByTestId('detail-blocked').textContent).toBe('false');
    expect(toast.success).toHaveBeenCalledTimes(2);
  });

  it('lists a blacklisted recruiter under Blacklist and restores the old status when removed', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterAccess.mockResolvedValueOnce({
      success: true,
      data: { data: { accessStatus: 'blacklisted', accessReason: 'Fraud' } },
    });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('blacklist'));
    await waitFor(() => expect(screen.getByTestId('detail-status').textContent).toBe('Blacklist'));
    expect(updateAdminRecruiterAccess).toHaveBeenCalledWith('rec1', 'blacklist', 'Fraud');

    updateAdminRecruiterAccess.mockResolvedValueOnce({
      success: true,
      data: { data: { accessStatus: 'active', accessReason: '' } },
    });
    fireEvent.click(screen.getByText('unblacklist'));

    await waitFor(() => expect(screen.getByTestId('detail-status').textContent).toBe('Pending Verification'));
  });

  it('keeps everything as it was and shows the server message when an access change fails', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterAccess.mockResolvedValue({ success: false, message: 'Already blocked' });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('block'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Already blocked'));
    expect(screen.getByTestId('detail-access').textContent).toBe('active');
  });

  it('falls back to a plain message when the server gives none', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterAccess.mockResolvedValue({ success: false });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('block'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to block the recruiter'));
  });

  it('deletes a recruiter through the access endpoint and drops them from the list', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterAccess.mockResolvedValue({
      success: true,
      data: { data: { accessStatus: 'deleted' } },
    });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('delete'));

    await waitFor(() => expect(updateAdminRecruiterAccess).toHaveBeenCalledWith('rec1', 'delete', 'Left'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Recruiter account deleted.'));

    fireEvent.click(screen.getByText('back'));
    expect(screen.queryByText('Asha Rao - Pending Verification')).toBeNull();
  });

  it('keeps the recruiter when a delete fails', async () => {
    getAdminRecruiters.mockResolvedValue(listResponse([row()]));
    updateAdminRecruiterAccess.mockResolvedValue({ success: false, message: 'Nope' });

    render(<RecruiterAccounts />);
    await openFirstRecruiter();

    fireEvent.click(screen.getByText('delete'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Nope'));
    expect(screen.getByTestId('detail-status')).toBeTruthy();
  });

  it('shows blocked and blacklisted recruiters from the list with the right status', async () => {
    getAdminRecruiters.mockResolvedValue(
      listResponse([
        row({ id: 'a', recruiterName: 'Blocked Person', accessStatus: 'blocked', accessReason: 'Spam' }),
        row({ id: 'b', recruiterName: 'Listed Person', accessStatus: 'blacklisted', accessReason: 'Fraud' }),
      ])
    );

    render(<RecruiterAccounts />);

    expect(await screen.findByText('Blocked Person - Pending Verification')).toBeTruthy();
    expect(screen.getByText('Listed Person - Blacklist')).toBeTruthy();
  });

  describe('derived values from real dates', () => {
    const daysAgo = (n) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return d.toISOString();
    };

    const withLogins = () => [
      row({ id: 'r-today', recruiterName: 'Today Tina', lastLogin: new Date().toISOString(), joiningDate: new Date().toISOString() }),
      row({ id: 'r-old', recruiterName: 'Old Omar', lastLogin: daysAgo(40), joiningDate: daysAgo(400) }),
      row({ id: 'r-never', recruiterName: 'Never Nia', lastLogin: null, joiningDate: daysAgo(400) }),
    ];

    it('computes the KPI cards from account creation dates', async () => {
      getAdminRecruiters.mockResolvedValue(listResponse(withLogins()));

      render(<RecruiterAccounts />);

      await waitFor(() => expect(screen.getByTestId('total').textContent).toBe('3'));
      expect(screen.getByTestId('today').textContent).toBe('1');
      expect(screen.getByTestId('month').textContent).toBe('1');
      expect(screen.getByTestId('year').textContent).toBe('1');
    });

    it('filters by last login using the real current date', async () => {
      getAdminRecruiters.mockResolvedValue(listResponse(withLogins()));

      render(<RecruiterAccounts />);
      await screen.findByText('Today Tina - Pending Verification');

      fireEvent.click(screen.getByText('login:Today'));
      expect(screen.getByText('Today Tina - Pending Verification')).toBeTruthy();
      expect(screen.queryByText('Old Omar - Pending Verification')).toBeNull();
      expect(screen.queryByText('Never Nia - Pending Verification')).toBeNull();

      fireEvent.click(screen.getByText('login:This Week'));
      expect(screen.getByText('Today Tina - Pending Verification')).toBeTruthy();
      expect(screen.queryByText('Old Omar - Pending Verification')).toBeNull();
      expect(screen.queryByText('Never Nia - Pending Verification')).toBeNull();

      fireEvent.click(screen.getByText('login:This Month'));
      expect(screen.getByText('Today Tina - Pending Verification')).toBeTruthy();
      expect(screen.queryByText('Never Nia - Pending Verification')).toBeNull();

      fireEvent.click(screen.getByText('login:Never'));
      expect(screen.getByText('Never Nia - Pending Verification')).toBeTruthy();
      expect(screen.queryByText('Today Tina - Pending Verification')).toBeNull();
    });
  });

  describe('custom credit plan persistence', () => {
    it('persists Custom Credit Plan for the targeted recruiter only and preserves it across reopen', async () => {
      const savedPlan = {
        planType: 'Custom',
        customFreeLimit: 25,
        customAppLimitType: 'Number',
        customAppLimitNumber: 200,
        customVisibilityDays: 45,
        customPlanPrice: 4999,
        customValidFrom: '2026-12-01',
        customValidTo: '2027-06-30',
        hasCustomPlan: true,
      };
      getAdminRecruiters.mockResolvedValue(
        listResponse([
          row({ id: 'rec1', recruiterName: 'Asha Rao' }),
          row({ id: 'rec2', recruiterName: 'Ben Roy' }),
        ])
      );
      updateAdminRecruiterPlan.mockResolvedValue({
        success: true,
        data: { data: savedPlan },
      });
      getAdminRecruiterOverview.mockImplementation((id) =>
        Promise.resolve({
          success: true,
          data: {
            data: {
              profile: {},
              company: {},
              stats: { totalPosts: 1 },
              hiredCandidates: [],
              plan: id === 'rec1' ? savedPlan : { planType: 'Default', hasCustomPlan: false },
            },
          },
        })
      );

      render(<RecruiterAccounts />);
      await openFirstRecruiter();

      fireEvent.click(screen.getByText('save-custom-plan'));

      await waitFor(() => expect(screen.getByTestId('detail-plan-type').textContent).toBe('Custom'));
      expect(screen.getByTestId('detail-plan-limit').textContent).toBe('25');
      expect(updateAdminRecruiterPlan).toHaveBeenCalledWith(
        'rec1',
        expect.objectContaining({ planType: 'Custom', customFreeLimit: 25 })
      );
      expect(toast.success).toHaveBeenCalledWith('Custom Credit Plan saved');

      // Navigate back to list and open Recruiter 2 -> still Default
      fireEvent.click(screen.getByText('back'));
      fireEvent.click(await screen.findByText('Ben Roy - Pending Verification'));
      await waitFor(() => expect(screen.getByTestId('detail-plan-type').textContent).toBe('Default'));

      // Reopen Recruiter 1 -> Custom Credit Plan loads from overview/details API
      fireEvent.click(screen.getByText('back'));
      await openFirstRecruiter();
      await waitFor(() => expect(screen.getByTestId('detail-plan-type').textContent).toBe('Custom'));
      expect(screen.getByTestId('detail-plan-limit').textContent).toBe('25');
    });

    it('shows error toast and does not update plan when backend save fails', async () => {
      getAdminRecruiters.mockResolvedValue(listResponse([row()]));
      updateAdminRecruiterPlan.mockResolvedValue({
        success: false,
        message: 'Validation Error',
        fieldErrors: [{ field: 'customValidTo', message: 'Expiry must be after start date' }],
      });

      render(<RecruiterAccounts />);
      await openFirstRecruiter();

      fireEvent.click(screen.getByText('save-custom-plan'));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Expiry must be after start date'));
      expect(screen.getByTestId('detail-plan-type').textContent).toBe('Default');
    });
  });

  it('renders the recruiter records returned by the API', async () => {
    getAdminRecruiters.mockResolvedValue(
      listResponse([
        row({ id: 'rec-verified', recruiterName: 'Verified Recruiter', accountStatus: 'under_review' }),
      ])
    );

    render(<RecruiterAccounts />);

    expect(await screen.findByText('Verified Recruiter - Pending Verification')).toBeInTheDocument();
    expect(screen.getByTestId('total').textContent).toBe('1');
  });
});
