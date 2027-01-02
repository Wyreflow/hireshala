import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import RecruiterAccountDetails from '../RecruiterAccountDetails';

const hired = [
  {
    id: 'h1',
    name: 'Asha Rao',
    email: 'asha@example.com',
    candidateId: 'HS1A2B3C',
    role: 'SDE',
    type: 'Full-Time',
    selectedDate: '2026-10-18T10:00:00.000Z',
    joiningDate: '2026-11-02T00:00:00.000Z',
    status: 'Selected',
  },
  {
    id: 'h2',
    name: 'Sam Lee',
    email: 'sam@example.com',
    candidateId: 'HS9Z8Y7X',
    role: 'UI Intern',
    type: 'Internship',
    selectedDate: '2026-10-21T10:00:00.000Z',
    joiningDate: null,
    status: 'Joining Pending',
  },
];

const fullRecruiter = (over = {}) => ({
  id: 'rec1',
  uniqueId: 'HSR-8062E6',
  name: 'Krushna Pawar',
  firstName: 'Krushna',
  lastName: 'Pawar',
  designation: 'QA Lead',
  employeeId: 'E-12',
  email: 'work@edunova.com',
  personalEmail: 'k@gmail.com',
  loginEmail: 'login@gmail.com',
  mobile: '9576767654',
  whatsappNo: '9576767655',
  linkedinUrl: 'https://linkedin.com/in/krushna',
  workLocation: 'Pune',
  idProofType: 'Aadhaar Card',
  idNumber: '1234',
  accountType: 'corporate',
  accountCreationDate: '2026-09-30',
  status: 'Pending Verification',
  accessStatus: 'Not blocked',
  company: 'Edunova',
  officialEmail: 'hr@edunova.com',
  companyContactNumber: '111222',
  companyWhatsapp: '333444',
  website: 'https://edunova.com',
  linkedinCompanyPage: 'https://linkedin.com/company/edunova',
  instagramProfile: 'edunova.in',
  registrationNumber: 'REG-1',
  cinNumber: 'CIN-1',
  yearFounded: '2018',
  companySize: '11-50',
  headquarters: 'Pune',
  fullAddress: 'Baner, Pune',
  stats: { totalApplications: 12, totalHired: 2, totalPosts: 5, freePosts: 3, paidPosts: 2 },
  hiredCandidates: hired,
  overviewLoaded: true,
  ...over,
});

const emptyRecruiter = (over = {}) => ({
  id: 'rec2',
  uniqueId: 'HSR-000002',
  name: 'Sam Lee',
  status: 'Pending Verification',
  accessStatus: 'Not blocked',
  ...over,
});

const renderPage = (recruiter, props = {}) =>
  render(<RecruiterAccountDetails recruiter={recruiter} onBack={vi.fn()} {...props} />);

const cardValue = (label) => screen.getByText(label).nextElementSibling;

describe('RecruiterAccountDetails - real data', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders nothing without a recruiter', () => {
    const { container } = render(<RecruiterAccountDetails recruiter={null} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the real counts in the five cards', () => {
    renderPage(fullRecruiter());

    expect(cardValue('Total Applications Received').textContent).toBe('12');
    expect(cardValue('Total Hired Candidates').textContent).toBe('2');
    expect(cardValue('Total Posts').textContent).toBe('5');
    expect(cardValue('Free Posts').textContent).toBe('3');
    expect(cardValue('Paid Posts').textContent).toBe('2');
  });

  it('shows a dash for the counts until they have loaded', () => {
    renderPage(emptyRecruiter());

    expect(cardValue('Total Applications Received').textContent).toBe('—');
    expect(cardValue('Paid Posts').textContent).toBe('—');
  });

  it('shows the real personal details', () => {
    renderPage(fullRecruiter());

    expect(screen.getAllByText('HSR-8062E6').length).toBeGreaterThan(0);
    expect(screen.getByText('corporate recruiter')).toBeInTheDocument();
    expect(screen.getByText('QA Lead · Edunova')).toBeInTheDocument();
    expect(screen.getByText('E-12')).toBeInTheDocument();
    expect(screen.getByText('login@gmail.com')).toBeInTheDocument();
    expect(screen.getByText('k@gmail.com')).toBeInTheDocument();
    expect(screen.getByText('9576767655')).toBeInTheDocument();
    expect(screen.getAllByText('Pune')).toHaveLength(2); // work location and headquarters
    expect(screen.getByText(/^30 Sep/)).toBeInTheDocument(); // "Sep" or "Sept", depending on the browser locale data
    expect(screen.getByText('Open LinkedIn profile').closest('a')).toHaveAttribute(
      'href',
      'https://linkedin.com/in/krushna'
    );
  });

  it('shows the real company details', () => {
    renderPage(fullRecruiter());

    expect(screen.getByText('hr@edunova.com')).toBeInTheDocument();
    expect(screen.getByText('111222')).toBeInTheDocument();
    expect(screen.getByText('333444')).toBeInTheDocument();
    expect(screen.getByText('edunova.in')).toBeInTheDocument();
    expect(screen.getByText('CIN/REGISTRATION NUMBER')).toBeInTheDocument();
    expect(screen.getByText('REG-1')).toBeInTheDocument();
    expect(screen.queryByText('CIN Number')).not.toBeInTheDocument();
    expect(screen.queryByText('Registration Number')).not.toBeInTheDocument();
    expect(screen.queryByText('CIN-1')).not.toBeInTheDocument();
    expect(screen.getByText('2018')).toBeInTheDocument();
    expect(screen.getByText('11-50')).toBeInTheDocument();
    expect(screen.getByText('Baner, Pune')).toBeInTheDocument();
    expect(screen.getByText('Visit website').closest('a')).toHaveAttribute('href', 'https://edunova.com/');
    expect(screen.getByText('Open company page').closest('a')).toHaveAttribute(
      'href',
      'https://linkedin.com/company/edunova'
    );
  });

  it('says "Not provided" instead of inventing details', () => {
    renderPage(emptyRecruiter());

    expect(screen.queryByText(/Kajal/)).not.toBeInTheDocument();
    expect(screen.queryByText(/edunova/i)).not.toBeInTheDocument();
    expect(screen.queryByText('9576767654')).not.toBeInTheDocument();
    expect(screen.queryByText('Mumbai / Hybrid')).not.toBeInTheDocument();
    expect(screen.queryByText('Visit website')).not.toBeInTheDocument();
    expect(screen.queryByText('Open LinkedIn profile')).not.toBeInTheDocument();
    expect(screen.getAllByText('Not provided').length).toBeGreaterThan(10);
  });

  it('uses the plain account type label when none is saved', () => {
    renderPage(emptyRecruiter());

    expect(screen.getByText('Recruiter', { selector: 'p.capitalize' })).toBeInTheDocument();
  });

  it('formats an object location and falls back to the recruiter location for the headquarters', () => {
    renderPage(emptyRecruiter({ location: { city: 'Pune', state: 'MH', country: 'India' } }));

    expect(screen.getAllByText('Pune, MH, India').length).toBe(2);
  });

  it('derives names from the full name and shows initials', () => {
    renderPage(emptyRecruiter({ name: 'Sam Lee', company: 'Solo Co' }));

    expect(screen.getByText('SL')).toBeInTheDocument();
    expect(screen.getByText('Sam')).toBeInTheDocument();
    expect(screen.getByText('Lee')).toBeInTheDocument();
    expect(screen.getByText('S', { selector: 'div.w-9' })).toBeInTheDocument();
  });

  it('uses a question mark when the names are missing', () => {
    renderPage(emptyRecruiter({ name: '' }));

    expect(screen.getByText('?', { selector: 'div.w-10' })).toBeInTheDocument();
    expect(screen.getByText('?', { selector: 'div.w-9' })).toBeInTheDocument();
  });

  it('marks the profile steps from what was really submitted', () => {
    const { unmount } = renderPage(fullRecruiter());
    expect(screen.getByText('Personal details submitted')).toBeInTheDocument();
    expect(screen.getByText('Organization details submitted')).toBeInTheDocument();
    unmount();

    const { unmount: unmountIncomplete } = renderPage(
      emptyRecruiter({
        name: 'Ronit Patel',
        firstName: 'Ronit',
        lastName: 'Patel',
        email: '58patelronit@gmail.com',
        personalEmail: '58patelronit@gmail.com',
        company: 'Amazon',
        officialEmail: '58patelronit@gmail.com',
        workLocation: 'Global',
      })
    );
    expect(screen.getByText('Personal details missing')).toBeInTheDocument();
    expect(screen.getByText('Organization details missing')).toBeInTheDocument();
    unmountIncomplete();

    renderPage(emptyRecruiter({ name: '' }));
    expect(screen.getByText('Personal details missing')).toBeInTheDocument();
    expect(screen.getByText('Organization details missing')).toBeInTheDocument();
  });
});

describe('RecruiterAccountDetails - hired candidates', () => {
  it('lists the real hired candidates with readable dates', () => {
    renderPage(fullRecruiter());

    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('HS1A2B3C')).toBeInTheDocument();
    expect(screen.getByText('18 Oct 2026')).toBeInTheDocument();
    expect(screen.getByText('02 Nov 2026')).toBeInTheDocument();
    expect(screen.getByText('UI Intern')).toBeInTheDocument();
    expect(screen.getByText('Showing 2 of 2 candidates')).toBeInTheDocument();
  });

  it('shows a dash when a joining date is not set', () => {
    renderPage(fullRecruiter());

    const row = screen.getByText('Sam Lee').closest('tr');
    expect(within(row).getByText('—')).toBeInTheDocument();
  });

  it('builds the filter options from the real candidates and filters the table', () => {
    renderPage(fullRecruiter());
    const [typeFilter, statusFilter] = screen.getAllByRole('combobox');

    expect(within(typeFilter).getAllByRole('option').map((o) => o.value)).toEqual([
      'All types',
      'Full-Time',
      'Internship',
    ]);

    fireEvent.change(typeFilter, { target: { value: 'Internship' } });
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(screen.getByText('Sam Lee')).toBeInTheDocument();

    fireEvent.change(typeFilter, { target: { value: 'All types' } });
    fireEvent.change(statusFilter, { target: { value: 'Joining Pending' } });
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();

    fireEvent.change(typeFilter, { target: { value: 'Full-Time' } });
    expect(screen.getByText('No candidates match these filters')).toBeInTheDocument();
  });

  it('says why the table is empty', () => {
    const { unmount } = renderPage(fullRecruiter({ hiredCandidates: [] }));
    expect(screen.getByText('No hired candidates yet')).toBeInTheDocument();
    unmount();

    const loading = renderPage(emptyRecruiter());
    expect(screen.getByText('Loading hired candidates...')).toBeInTheDocument();
    loading.unmount();

    renderPage(emptyRecruiter({ overviewFailed: true }));
    expect(screen.getByText('Could not load hired candidates')).toBeInTheDocument();
  });

  it('exports the shown candidates as a CSV file', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const append = vi.spyOn(document.body, 'appendChild');
    renderPage(fullRecruiter());

    fireEvent.click(screen.getByText('Export CSV'));

    const link = append.mock.calls.map(([node]) => node).find((node) => node.tagName === 'A');
    expect(click).toHaveBeenCalled();
    expect(link.getAttribute('download')).toBe('hired_candidates_HSR-8062E6.csv');
    expect(decodeURIComponent(link.getAttribute('href'))).toContain('"Asha Rao","asha@example.com","HS1A2B3C","SDE","Full-Time","18 Oct 2026","02 Nov 2026","Selected"');
    expect(decodeURIComponent(link.getAttribute('href'))).toContain('"Sam Lee","sam@example.com","HS9Z8Y7X","UI Intern","Internship","21 Oct 2026","—","Joining Pending"');

    click.mockRestore();
    append.mockRestore();
  });

  it('shows a dash for an invalid date', () => {
    renderPage(fullRecruiter({ hiredCandidates: [{ ...hired[0], selectedDate: 'not-a-date' }] }));

    const row = screen.getByText('Asha Rao').closest('tr');
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0);
  });
});

describe('RecruiterAccountDetails - edit forms', () => {
  it('opens the profile form with the real values and no made-up defaults', () => {
    renderPage(fullRecruiter());

    fireEvent.click(screen.getByText('Edit Details'));

    expect(screen.getByDisplayValue('Krushna')).toBeInTheDocument();
    expect(screen.getByDisplayValue('QA Lead')).toBeInTheDocument();
    expect(screen.getByDisplayValue('E-12')).toBeInTheDocument();
  });

  it('opens the profile form empty for a recruiter with no saved details', () => {
    renderPage(emptyRecruiter({ name: '' }));

    fireEvent.click(screen.getByText('Edit Details'));

    expect(screen.queryByDisplayValue(/Kajal/)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('9576767654')).not.toBeInTheDocument();
  });

  it('opens the company form with the real company values', () => {
    renderPage(fullRecruiter());

    fireEvent.click(screen.getByText('Edit Company'));

    expect(screen.getByDisplayValue('Edunova')).toBeInTheDocument();
    expect(screen.getByDisplayValue('hr@edunova.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('111222')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Baner, Pune')).toBeInTheDocument();
  });

  it('opens the company form empty for a recruiter with no company details', () => {
    renderPage(emptyRecruiter());

    fireEvent.click(screen.getByText('Edit Company'));

    expect(screen.queryByDisplayValue(/edunova/i)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('hgfdsfghkjhgfdfghj ygutrdftgyhujikoiuytfrdtgyhu')).not.toBeInTheDocument();
  });

  it('keeps company edits on the company fields, not the personal ones', () => {
    const onUpdateRecruiter = vi.fn();
    renderPage(fullRecruiter(), { onUpdateRecruiter });

    fireEvent.click(screen.getByText('Edit Company'));
    fireEvent.change(screen.getByDisplayValue('111222'), { target: { value: '999000' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    const saved = onUpdateRecruiter.mock.calls[0][0];
    expect(saved.companyContactNumber).toBe('999000');
    expect(saved.mobile).toBe('9576767654');
    expect(saved.email).toBe('work@edunova.com');
  });
});

describe('RecruiterAccountDetails - admin actions', () => {
  const confirmWith = (label, { reason, company } = {}) => {
    if (reason !== undefined) {
      fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: reason } });
    }
    if (company !== undefined) {
      fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value: company } });
    }
    fireEvent.click(screen.getByRole('button', { name: label }));
  };

  const setup = (recruiter, props = {}) => {
    const handlers = {
      onUpdateStatus: vi.fn(),
      onAccessAction: vi.fn(),
      onDelete: vi.fn().mockResolvedValue(true),
      onBack: vi.fn(),
    };
    const merged = { ...handlers, ...props };
    renderPage(recruiter, merged);
    return merged;
  };

  it('blocks a recruiter with a reason', () => {
    const { onAccessAction } = setup(fullRecruiter());

    fireEvent.click(screen.getByRole('button', { name: 'Block Access' }));
    confirmWith('Yes, Block Access', { reason: 'Fake documents' });

    expect(onAccessAction).toHaveBeenCalledWith('rec1', 'block', 'Fake documents');
  });

  it('unblocks a blocked recruiter without asking for a reason', () => {
    const { onAccessAction } = setup(fullRecruiter({ accessBlocked: true, accessState: 'blocked' }));

    fireEvent.click(screen.getByRole('button', { name: 'Unblock Access' }));
    confirmWith('Yes, Unblock Access');

    expect(onAccessAction).toHaveBeenCalledWith('rec1', 'unblock', '');
  });

  it('blacklists only after a reason and the company name', () => {
    const { onAccessAction } = setup(fullRecruiter());

    fireEvent.click(screen.getByRole('button', { name: 'Blacklist' }));
    expect(screen.getByRole('button', { name: 'Yes, Blacklist Account' })).toBeDisabled();
    confirmWith('Yes, Blacklist Account', { reason: 'Repeated fraud', company: 'Edunova' });

    expect(onAccessAction).toHaveBeenCalledWith('rec1', 'blacklist', 'Repeated fraud');
  });

  it('offers to remove a blacklisted recruiter from the blacklist, and hides the Blacklist button', () => {
    const { onAccessAction } = setup(
      fullRecruiter({ status: 'Blacklist', accessBlocked: true, accessState: 'blacklisted' })
    );

    expect(screen.queryByRole('button', { name: 'Blacklist' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove from Blacklist' }));
    confirmWith('Yes, Remove from Blacklist');

    expect(onAccessAction).toHaveBeenCalledWith('rec1', 'unblacklist', '');
  });

  it('deletes a recruiter and goes back to the list once it worked', async () => {
    const { onDelete, onBack } = setup(fullRecruiter());

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    confirmWith('Yes, Delete Account', { reason: 'Left the company', company: 'edunova' });

    await waitFor(() => expect(onBack).toHaveBeenCalled());
    expect(onDelete).toHaveBeenCalledWith('rec1', 'Left the company');
  });

  it('stays on the page when the delete did not work', async () => {
    const { onDelete, onBack } = setup(fullRecruiter(), { onDelete: vi.fn().mockResolvedValue(false) });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    confirmWith('Yes, Delete Account', { reason: 'Left the company', company: 'Edunova' });

    await waitFor(() => expect(onDelete).toHaveBeenCalled());
    expect(onBack).not.toHaveBeenCalled();
  });

  it('rejects from either Reject button with the reason', () => {
    const { onUpdateStatus } = setup(fullRecruiter());

    fireEvent.click(screen.getAllByRole('button', { name: 'Reject' })[0]);
    confirmWith('Yes, Reject Account', { reason: 'Documents unclear' });
    expect(onUpdateStatus).toHaveBeenLastCalledWith('rec1', 'Rejected', undefined, 'Documents unclear');

    fireEvent.click(screen.getAllByRole('button', { name: 'Reject' })[1]);
    confirmWith('Yes, Reject Account', { reason: 'Logo missing' });
    expect(onUpdateStatus).toHaveBeenLastCalledWith('rec1', 'Rejected', undefined, 'Logo missing');
  });

  it('disables Approve buttons when recruiter or company details are incomplete', () => {
    const { onUpdateStatus } = setup(
      emptyRecruiter({
        name: 'Ronit Patel',
        firstName: 'Ronit',
        lastName: 'Patel',
        email: '58patelronit@gmail.com',
        personalEmail: '58patelronit@gmail.com',
        company: 'Amazon',
        officialEmail: '58patelronit@gmail.com',
      })
    );

    const approveAndVerifyBtn = screen.getByRole('button', { name: 'Approve & Verify' });
    const cardApproveBtn = screen.getByRole('button', { name: 'Approve' });
    expect(approveAndVerifyBtn).toBeDisabled();
    expect(cardApproveBtn).toBeDisabled();
    expect(
      screen.getByText('Complete both Recruiter Information and Company Information before approving.')
    ).toBeInTheDocument();

    fireEvent.click(approveAndVerifyBtn);
    fireEvent.click(cardApproveBtn);
    expect(onUpdateStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Yes, Approve/i })).not.toBeInTheDocument();
  });

  it('does not fail when the page was not given the action handlers', async () => {
    renderPage(fullRecruiter());

    fireEvent.click(screen.getByRole('button', { name: 'Block Access' }));
    confirmWith('Yes, Block Access', { reason: 'Spam' });
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    confirmWith('Yes, Delete Account', { reason: 'Left', company: 'Edunova' });

    expect(screen.getByText('Recruiter Account Details')).toBeInTheDocument();
  });
});

describe('RecruiterAccountDetails - access badges', () => {
  it('shows an active, verified recruiter with no reason line', () => {
    renderPage(fullRecruiter({ status: 'Verified', accountStatus: 'approved' }));

    expect(screen.getByText('Verified Account')).toBeInTheDocument();
    expect(screen.getByText('Active Account')).toBeInTheDocument();
    expect(screen.queryByText(/^Reason:/)).not.toBeInTheDocument();
  });

  it('shows a blocked recruiter as blocked, keeps the verification, and shows why', () => {
    renderPage(
      fullRecruiter({
        status: 'Verified',
        accountStatus: 'approved',
        accessBlocked: true,
        accessState: 'blocked',
        accessReason: 'Fake documents',
      })
    );

    expect(screen.getByText('Verified Account')).toBeInTheDocument();
    expect(screen.getByText('Blocked Account')).toBeInTheDocument();
    expect(screen.getByText('Reason: Fake documents')).toBeInTheDocument();
  });

  it('shows a blacklisted recruiter as blacklisted, and keeps the verification they had', () => {
    renderPage(
      fullRecruiter({
        status: 'Blacklist',
        accountStatus: 'approved',
        accessBlocked: true,
        accessState: 'blacklisted',
        accessReason: 'Repeated fraud',
      })
    );

    expect(screen.getByText('Blacklisted Account')).toBeInTheDocument();
    expect(screen.getByText('Verified Account')).toBeInTheDocument();
    expect(screen.queryByText('Blocked Account')).not.toBeInTheDocument();
    expect(screen.getByText('Reason: Repeated fraud')).toBeInTheDocument();
  });

  it('keeps a rejected recruiter rejected even after a blacklist, and an unknown one under review', () => {
    const { unmount } = renderPage(
      fullRecruiter({ status: 'Blacklist', accountStatus: 'rejected', accessState: 'blacklisted' })
    );
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);
    unmount();

    renderPage(fullRecruiter({ status: 'Blacklist', accountStatus: undefined, accessState: 'blacklisted' }));
    expect(screen.getByText('Verification Under Review')).toBeInTheDocument();
  });

  it('treats a row listed as Blacklist as blacklisted even before its access state is known', () => {
    renderPage(fullRecruiter({ status: 'Blacklist', accountStatus: 'approved' }));

    expect(screen.getByText('Blacklisted Account')).toBeInTheDocument();
  });
});

describe('RecruiterAccountDetails - dynamic Plan Limits & company persistence', () => {
  const customPlanRecruiter = (planOverrides = {}) =>
    fullRecruiter({
      plan: {
        planType: 'Custom',
        customFreeLimit: 18,
        customAppLimitType: 'Number',
        customAppLimitNumber: 150,
        customVisibilityDays: 45,
        customPlanPrice: 4999,
        customValidFrom: '2026-12-01',
        customValidTo: '2027-06-30',
        customStatusText: 'Active',
        autoDowngrade: true,
        hasCustomPlan: true,
        freeJobsUsedThisMonth: 3,
        defaultFreeLimit: 5,
        defaultAppLimit: 50,
        defaultVisibilityDays: 30,
        defaultPlanPrice: 0,
        ...planOverrides,
      },
    });

  it('removes Plan & Posting Limits and Expiry Settings cards and shows dynamic Custom Plan Limits', () => {
    renderPage(customPlanRecruiter());

    expect(screen.queryByText('Plan & Posting Limits')).not.toBeInTheDocument();
    expect(screen.queryByText('Expiry Settings')).not.toBeInTheDocument();
    expect(screen.getByText('Custom Plan Limits')).toBeInTheDocument();
    expect(screen.getByText('Custom Plan')).toBeInTheDocument();
    expect(screen.getByText('₹4,999')).toBeInTheDocument();
    expect(screen.getByText('18 posts')).toBeInTheDocument();
    expect(screen.getByText('150 applications')).toBeInTheDocument();
    expect(screen.getByText('45 days')).toBeInTheDocument();
    expect(screen.getByText('2027-06-30')).toBeInTheDocument();
  });

  it('shows Default Free Plan Limits when on Free Plan and ₹0 when customPlanPrice is 0', () => {
    const { rerender } = renderPage(
      fullRecruiter({
        plan: {
          planType: 'Default',
          hasCustomPlan: false,
          defaultFreeLimit: 5,
          defaultAppLimit: 50,
          defaultVisibilityDays: 30,
          defaultPlanPrice: 0,
        },
      })
    );

    expect(screen.getByText('Default Free Plan Limits')).toBeInTheDocument();
    expect(screen.getByText('Free Plan')).toBeInTheDocument();
    expect(screen.getByText('5 posts')).toBeInTheDocument();
    expect(screen.getByText('50 applications')).toBeInTheDocument();
    expect(screen.getByText('30 days')).toBeInTheDocument();
    expect(screen.getByText('₹0')).toBeInTheDocument();

    rerender(
      <RecruiterAccountDetails
        recruiter={customPlanRecruiter({ customPlanPrice: 0, customAppLimitType: 'Unlimited' })}
        onBack={vi.fn()}
      />
    );
    expect(screen.getByText('Custom Plan Limits')).toBeInTheDocument();
    expect(screen.getByText('Unlimited')).toBeInTheDocument();
    expect(screen.getByText('₹0')).toBeInTheDocument();
  });

  it('persists Edit Company changes via onUpdateCompany and closes modal on success', async () => {
    const onUpdateCompany = vi.fn().mockResolvedValue({ success: true });
    renderPage(fullRecruiter(), { onUpdateCompany });

    fireEvent.click(screen.getByText('Edit Company'));
    fireEvent.change(screen.getByDisplayValue('Edunova'), { target: { value: 'Edunova Labs' } });
    fireEvent.change(screen.getByDisplayValue('111222'), { target: { value: '999000' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(onUpdateCompany).toHaveBeenCalledWith(
        'rec1',
        expect.objectContaining({
          organizationName: 'Edunova Labs',
          officialEmail: 'hr@edunova.com',
          contactNumber: '999000',
        })
      )
    );
    await waitFor(() =>
      expect(screen.queryByText('Edit Company Information')).not.toBeInTheDocument()
    );
  });

  it('keeps Edit Company modal open when onUpdateCompany fails', async () => {
    const onUpdateCompany = vi.fn().mockResolvedValue({ success: false, message: 'Save failed' });
    renderPage(fullRecruiter(), { onUpdateCompany });

    fireEvent.click(screen.getByText('Edit Company'));
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => expect(onUpdateCompany).toHaveBeenCalled());
    expect(screen.getByText('Edit Company Information')).toBeInTheDocument();
  });

  it('preserves Custom Plan Limits after unrelated profile edits', () => {
    const onUpdateRecruiter = vi.fn();
    renderPage(customPlanRecruiter(), { onUpdateRecruiter });

    fireEvent.click(screen.getByText('Edit Details'));
    fireEvent.change(screen.getByDisplayValue('QA Lead'), { target: { value: 'Talent Lead' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    expect(onUpdateRecruiter.mock.calls[0][0].plan.planType).toBe('Custom');
    expect(screen.getByText('Custom Plan Limits')).toBeInTheDocument();
  });

  it('shows Listed or Not Listed badge beside Company Name based on Partner Companies status', () => {
    const { rerender } = renderPage(fullRecruiter({ isCompanyListed: true }));
    expect(screen.getByText('Listed')).toBeInTheDocument();

    rerender(
      <RecruiterAccountDetails
        recruiter={fullRecruiter({ isCompanyListed: false })}
        onBack={vi.fn()}
      />
    );
    expect(screen.getByText('Not Listed')).toBeInTheDocument();

    rerender(
      <RecruiterAccountDetails
        recruiter={fullRecruiter({ isCompanyListed: null })}
        onBack={vi.fn()}
      />
    );
    expect(screen.queryByText('Listed')).not.toBeInTheDocument();
    expect(screen.queryByText('Not Listed')).not.toBeInTheDocument();
  });

  it('handles all four legacy CIN/registration data cases in Account Details and Edit Company modal', async () => {
    const onUpdateCompany = vi.fn().mockResolvedValue({ success: true });

    // 1. Only registrationNumber
    const r1 = renderPage(fullRecruiter({ registrationNumber: 'REG-ONLY', cinNumber: '' }), { onUpdateCompany });
    expect(screen.getByText('CIN/REGISTRATION NUMBER')).toBeInTheDocument();
    expect(screen.getAllByText('REG-ONLY')).toHaveLength(1);
    r1.unmount();

    // 2. Only cinNumber -> displays once in details and loads in Edit modal
    const r2 = renderPage(fullRecruiter({ registrationNumber: '', cinNumber: 'CIN-ONLY-77' }), { onUpdateCompany });
    expect(screen.getByText('CIN/REGISTRATION NUMBER')).toBeInTheDocument();
    expect(screen.getAllByText('CIN-ONLY-77')).toHaveLength(1);
    fireEvent.click(screen.getByText('Edit Company'));
    const editInput = screen.getByLabelText('CIN/REGISTRATION NUMBER');
    expect(editInput).toHaveValue('CIN-ONLY-77');
    expect(screen.queryByLabelText('CIN Number')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Registration Number')).not.toBeInTheDocument();
    fireEvent.change(editInput, { target: { value: 'UPDATED-88' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    await waitFor(() =>
      expect(onUpdateCompany).toHaveBeenCalledWith(
        'rec1',
        expect.objectContaining({ registrationNumber: 'UPDATED-88' })
      )
    );
    expect(onUpdateCompany.mock.calls[0][1].cinNumber).toBeUndefined();
    r2.unmount();

    // 3. Both populated -> displays primary registrationNumber once
    const r3 = renderPage(fullRecruiter({ registrationNumber: 'REG-PRIMARY', cinNumber: 'CIN-OLD' }));
    expect(screen.getByText('REG-PRIMARY')).toBeInTheDocument();
    expect(screen.queryByText('CIN-OLD')).not.toBeInTheDocument();
    r3.unmount();

    // 4. Both empty -> displays Not provided
    renderPage(fullRecruiter({ registrationNumber: '', cinNumber: '' }));
    expect(screen.getByText('CIN/REGISTRATION NUMBER')).toBeInTheDocument();
    expect(screen.getAllByText('Not provided').length).toBeGreaterThanOrEqual(1);
  });

  it('displays single CIN/REGISTRATION NUMBER field inside ViewRecruiterModal for all four legacy data cases', async () => {
    const { default: ViewRecruiterModal } = await import('../ViewRecruiterModal');

    // Only cinNumber
    const m1 = render(
      <ViewRecruiterModal
        isOpen
        onClose={vi.fn()}
        recruiter={{ name: 'R1', company: 'C1', registrationNumber: '', cinNumber: 'U12345DL' }}
      />
    );
    expect(screen.getByText('CIN/REGISTRATION NUMBER')).toBeInTheDocument();
    expect(screen.getAllByText('U12345DL')).toHaveLength(1);
    expect(screen.queryByText('CIN Number')).not.toBeInTheDocument();
    expect(screen.queryByText('Registration Number')).not.toBeInTheDocument();
    m1.unmount();

    // Both populated -> shows registrationNumber once
    const m2 = render(
      <ViewRecruiterModal
        isOpen
        onClose={vi.fn()}
        recruiter={{ name: 'R2', company: 'C2', registrationNumber: 'REG-222', cinNumber: 'CIN-111' }}
      />
    );
    expect(screen.getByText('REG-222')).toBeInTheDocument();
    expect(screen.queryByText('CIN-111')).not.toBeInTheDocument();
    m2.unmount();

    // Both empty -> shows —
    render(
      <ViewRecruiterModal
        isOpen
        onClose={vi.fn()}
        recruiter={{ name: 'R3', company: 'C3', registrationNumber: '', cinNumber: '' }}
      />
    );
    expect(screen.getByText('CIN/REGISTRATION NUMBER')).toBeInTheDocument();
    expect(screen.getByText('CIN/REGISTRATION NUMBER').nextElementSibling?.textContent).toBe('—');
  });

  it('validates Designation and Employee ID in EditRecruiterProfileModal and preserves empty legacy designation on unrelated updates', async () => {
    const onUpdateProfile = vi.fn().mockResolvedValue({ success: true });
    const firstRender = renderPage(fullRecruiter(), { onUpdateProfile });

    fireEvent.click(screen.getByText('Edit Details'));
    const designationInput = screen.getByLabelText('Designation');
    const employeeIdInput = screen.getByLabelText('Employee ID');

    expect(designationInput).toHaveAttribute('maxLength', '100');
    expect(employeeIdInput).toHaveAttribute('maxLength', '50');

    // Invalid Designation blocks submit
    fireEvent.change(designationInput, { target: { value: 'Manager123' } });
    expect(
      screen.getByText('Designation must contain only alphabets and spaces (2–100 characters).')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    expect(onUpdateProfile).not.toHaveBeenCalled();

    // Invalid Employee ID blocks submit
    fireEvent.change(designationInput, { target: { value: '  Senior Manager  ' } });
    fireEvent.change(employeeIdInput, { target: { value: 'EMP@10245' } });
    expect(
      screen.getByText(
        'Employee ID must contain only letters, numbers, hyphens, underscores or forward slashes (maximum 50 characters).'
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    expect(onUpdateProfile).not.toHaveBeenCalled();

    // Valid trimmed values save cleanly
    fireEvent.change(employeeIdInput, { target: { value: '  IND-HR-2026-001  ' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    await waitFor(() =>
      expect(onUpdateProfile).toHaveBeenCalledWith(
        'rec1',
        expect.objectContaining({
          designation: 'Senior Manager',
          employeeId: 'IND-HR-2026-001',
        })
      )
    );
    firstRender.unmount();

    // Empty legacy designation omitted when Admin edits unrelated fields
    onUpdateProfile.mockClear();
    renderPage(
      fullRecruiter({ designation: '', employeeId: '' }),
      { onUpdateProfile }
    );
    fireEvent.click(screen.getByText('Edit Details'));
    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalledTimes(1));
    expect(onUpdateProfile.mock.calls[0][1].firstName).toBe('Updated');
    expect('designation' in onUpdateProfile.mock.calls[0][1]).toBe(false);
  });
});
