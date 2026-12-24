import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import toast from 'react-hot-toast';
import ApplicationsModal from '../components/ApplicationsModal';
import ViewInternshipModal from '../components/ViewInternshipModal';
import InternshipTable from '../components/InternshipTable';
import { getAdminInternshipApplicants } from '../../../../services/admin/admin-internships';
import * as candidateMgmt from '../../../../services/admin/candidate-management';
import { tokenStorage } from '../../../../utils/helper/tokenStorage';

vi.mock('../../../../services/admin/admin-internships', () => ({
  getAdminInternshipApplicants: vi.fn(),
}));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

const internship = { id: 'int-1', title: 'Design Intern', company: 'Acme' };

const applicant = (over = {}) => ({
  id: 'a1',
  uniqueId: 'HSAAA111',
  name: 'Asha Rao',
  email: 'asha@example.com',
  education: 'B.Tech - CSE',
  appStatus: 'Pending',
  interviewStatus: 'Pending',
  mobileNo: '9876543210',
  ...over,
});

const emptySummary = { total: 0, selected: 0, rejected: 0, pending: 0 };

const payload = (applicants, summary) => ({
  success: true,
  data: { data: { applicants, summary } },
});

const open = (props = {}) =>
  render(<ApplicationsModal isOpen onClose={vi.fn()} internship={internship} {...props} />);

const EMPTY_TEXT = 'No candidates have applied to this internship yet.';

describe('Internship ApplicationsModal (live data)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: 'admin', canExportCsv: true });
  });

  it('renders nothing when closed or without an internship and does not call the API', () => {
    const { container, rerender } = render(
      <ApplicationsModal isOpen={false} onClose={vi.fn()} internship={internship} />
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<ApplicationsModal isOpen onClose={vi.fn()} internship={null} />);
    expect(container).toBeEmptyDOMElement();
    expect(getAdminInternshipApplicants).not.toHaveBeenCalled();
  });

  it('fetches applicants for the internship and shows them with the backend counts', async () => {
    getAdminInternshipApplicants.mockResolvedValue(
      payload(
        [
          applicant(),
          applicant({
            id: 'a2',
            uniqueId: 'HSBBB222',
            name: 'Ravi Kumar',
            email: 'ravi@example.com',
            appStatus: 'Selected',
            interviewStatus: 'Completed',
          }),
        ],
        { total: 2, selected: 1, rejected: 0, pending: 1 }
      )
    );

    open();

    expect(screen.getByText('Loading applicants...')).toBeInTheDocument();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(getAdminInternshipApplicants).toHaveBeenCalledWith('int-1');
    expect(screen.getByText('Acme · 2 applications')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.queryByText(/sample candidate records/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Aditi Sharma')).not.toBeInTheDocument();
  });

  it('uses the _id when the mapped id is absent', async () => {
    getAdminInternshipApplicants.mockResolvedValue(payload([], emptySummary));

    open({ internship: { _id: 'mongo-1', title: 'Intern' } });

    await waitFor(() => expect(getAdminInternshipApplicants).toHaveBeenCalledWith('mongo-1'));
  });

  it('does not invent a title or company when they are missing', async () => {
    getAdminInternshipApplicants.mockResolvedValue(payload([], emptySummary));

    open({ internship: { id: 'int-2' } });

    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
    expect(screen.getByText(/Applications · Internship/)).toBeInTheDocument();
    expect(screen.queryByText(/PixelCraft/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Frontend Developer Intern/)).not.toBeInTheDocument();
  });

  it('shows an empty state when nobody has applied', async () => {
    getAdminInternshipApplicants.mockResolvedValue(payload([], emptySummary));

    open();

    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
  });

  it('tolerates responses with no data, applicants or summary', async () => {
    getAdminInternshipApplicants.mockResolvedValueOnce({ success: true, data: {} });
    const first = open();
    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
    first.unmount();

    getAdminInternshipApplicants.mockResolvedValueOnce({ success: true, data: { data: {} } });
    open();
    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
  });

  it('shows the error with a working Retry when the request fails', async () => {
    getAdminInternshipApplicants
      .mockResolvedValueOnce({ success: false, message: 'Forbidden' })
      .mockResolvedValueOnce(
        payload([applicant()], { total: 1, selected: 0, rejected: 0, pending: 1 })
      );

    open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(getAdminInternshipApplicants).toHaveBeenCalledTimes(2);
  });

  it('falls back to a generic message when the failure has no message', async () => {
    getAdminInternshipApplicants.mockResolvedValue({ success: false });

    open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load applicants');
  });

  it('ignores a response that arrives after the modal was closed', async () => {
    let resolve;
    getAdminInternshipApplicants.mockReturnValue(new Promise((r) => (resolve = r)));

    const { rerender } = open();
    rerender(<ApplicationsModal isOpen={false} onClose={vi.fn()} internship={internship} />);
    resolve(payload([applicant()], { total: 1, selected: 0, rejected: 0, pending: 1 }));

    await waitFor(() => expect(getAdminInternshipApplicants).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
  });

  it('filters by search text and status, and says so when nothing matches', async () => {
    getAdminInternshipApplicants.mockResolvedValue(
      payload(
        [
          applicant(),
          applicant({
            id: 'a2',
            uniqueId: 'HSBBB222',
            name: 'Ravi Kumar',
            email: 'ravi@example.com',
            appStatus: 'Selected',
          }),
        ],
        { total: 2, selected: 1, rejected: 0, pending: 1 }
      )
    );

    open();
    await screen.findByText('Asha Rao');

    const search = screen.getByPlaceholderText(/search candidate/i);
    fireEvent.change(search, { target: { value: 'ravi' } });
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: '' } });
    fireEvent.change(screen.getByDisplayValue('All statuses'), {
      target: { value: 'Selected' },
    });
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(
      screen.getByText('No candidate applications found matching your criteria.')
    ).toBeInTheDocument();
  });

  it('opens the candidate profile with the real applicant data', async () => {
    getAdminInternshipApplicants.mockResolvedValue(
      payload([applicant()], { total: 1, selected: 0, rejected: 0, pending: 1 })
    );

    open();
    await screen.findByText('Asha Rao');

    fireEvent.click(screen.getByRole('button', { name: /view/i }));

    await waitFor(() =>
      expect(screen.getAllByText('asha@example.com').length).toBeGreaterThan(1)
    );
    expect(screen.queryByText('aditi@example.com')).not.toBeInTheDocument();
  });

  it('resolves nested candidate id instead of internship application id on View', async () => {
    const spy = vi.spyOn(candidateMgmt, 'getStudentById').mockResolvedValueOnce({
      success: true,
      data: { data: { _id: 'cand-88', academics: { higherEducation: { collegeName: 'IIT Delhi' } } } },
    });
    getAdminInternshipApplicants.mockResolvedValue(
      payload([applicant({ id: 'int-app-7', candidate: { _id: 'cand-88' } })], { total: 1 })
    );

    open();
    fireEvent.click(await screen.findByRole('button', { name: /view/i }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith('cand-88'));
    expect((await screen.findAllByText('IIT Delhi')).length).toBeGreaterThan(0);
    spy.mockRestore();
  });

  it('exports only the loaded applicants as CSV', async () => {
    getAdminInternshipApplicants.mockResolvedValue(
      payload([applicant()], { total: 1, selected: 0, rejected: 0, pending: 1 })
    );
    const createObjectURL = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    open();
    await screen.findByText('Asha Rao');
    fireEvent.click(screen.getByRole('button', { name: /export applications/i }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('Applications exported successfully');
  });

  it('refuses to export when there are no applicants', async () => {
    getAdminInternshipApplicants.mockResolvedValue(payload([], emptySummary));

    open();
    await screen.findByText(EMPTY_TEXT);
    fireEvent.click(screen.getByRole('button', { name: /export applications/i }));

    expect(toast.error).toHaveBeenCalledWith('No candidate applications to export');
  });

  it('closes from the footer button', async () => {
    getAdminInternshipApplicants.mockResolvedValue(payload([], emptySummary));
    const onClose = vi.fn();

    open({ onClose });
    await screen.findByText(EMPTY_TEXT);
    fireEvent.click(screen.getByText('Close', { selector: 'button' }));

    expect(onClose).toHaveBeenCalled();
  });
});

describe('Posted Internships application counts', () => {
  const live = {
    id: 'i1',
    uniqueId: 'HSPI01',
    title: 'Frontend Intern',
    company: 'Acme',
    mode: 'remote',
    status: 'Live',
    postedDate: '2026-11-18',
    recruiter: { name: 'Asha Rao' },
    application: 12,
  };

  it('shows the real application count on a button in the table', () => {
    render(<InternshipTable internships={[live]} />);

    expect(screen.getByRole('button', { name: 'View 12 applications' })).toHaveTextContent(
      /^Applications\s*12$/
    );
    expect(screen.queryByText(/apps$/)).not.toBeInTheDocument();
  });

  it('uses singular wording for one application', () => {
    render(<InternshipTable internships={[{ ...live, application: 1 }]} />);

    expect(screen.getByRole('button', { name: 'View 1 application' })).toBeInTheDocument();
  });

  it('shows 0 instead of an invented number when there are none', () => {
    render(<InternshipTable internships={[{ ...live, application: undefined }]} />);

    expect(screen.getByRole('button', { name: 'View 0 applications' })).toHaveTextContent(
      /^Applications\s*0$/
    );
  });

  it('opens the applications popup for that internship when clicked', () => {
    getAdminInternshipApplicants.mockResolvedValue(payload([], emptySummary));

    render(<InternshipTable internships={[live]} />);
    fireEvent.click(screen.getByRole('button', { name: 'View 12 applications' }));

    expect(getAdminInternshipApplicants).toHaveBeenCalledWith('i1');
  });

  it('shows the real total in the View popup and no made-up status numbers', () => {
    render(
      <ViewInternshipModal
        isOpen
        onClose={vi.fn()}
        internship={live}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByText('Total applications').nextSibling).toHaveTextContent('12');
    expect(screen.getByText('Selected').nextSibling).toHaveTextContent('—');
    expect(screen.queryByText('67')).not.toBeInTheDocument();
  });

  it('falls back to 0 total applications in the View popup when the count is missing', () => {
    render(
      <ViewInternshipModal
        isOpen
        onClose={vi.fn()}
        internship={{ ...live, application: undefined }}
        onStatusChange={vi.fn()}
        onOpenApplications={vi.fn()}
      />
    );

    expect(screen.getByText('Total applications').nextSibling).toHaveTextContent('0');
  });
});
