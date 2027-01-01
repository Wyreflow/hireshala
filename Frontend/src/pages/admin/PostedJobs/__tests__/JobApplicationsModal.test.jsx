import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import toast from 'react-hot-toast';
import JobApplicationsModal from '../components/JobApplicationsModal';
import { getAdminJobApplicants } from '../../../../services/admin/admin-jobs';
import * as candidateMgmt from '../../../../services/admin/candidate-management';
import { tokenStorage } from '../../../../utils/helper/tokenStorage';

vi.mock('../../../../services/admin/admin-jobs', () => ({
  getAdminJobApplicants: vi.fn(),
}));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

const job = { id: 'job-1', job_id: 'job-1', jobTitle: 'SDE', company: 'Wipro' };

const applicant = (over = {}) => ({
  id: 'a1',
  uniqueId: 'HSAAA111',
  name: 'Asha Rao',
  email: 'asha@example.com',
  education: 'B.Tech - CSE',
  appStatus: 'Pending',
  interviewStatus: 'Pending',
  mobileNo: '9876543210',
  gender: 'Female',
  ...over,
});

const emptySummary = { total: 0, selected: 0, rejected: 0, pending: 0 };

const payload = (applicants, summary) => ({
  success: true,
  data: { data: { applicants, summary } },
});

const open = (props = {}) =>
  render(<JobApplicationsModal isOpen onClose={vi.fn()} job={job} {...props} />);

const EMPTY_TEXT = 'No candidates have applied to this job yet.';

describe('JobApplicationsModal (live data)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: 'admin', canExportCsv: true });
  });

  it('renders nothing when closed or without a job and does not call the API', () => {
    const { container, rerender } = render(
      <JobApplicationsModal isOpen={false} onClose={vi.fn()} job={job} />
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<JobApplicationsModal isOpen onClose={vi.fn()} job={null} />);
    expect(container).toBeEmptyDOMElement();
    expect(getAdminJobApplicants).not.toHaveBeenCalled();
  });

  it('fetches applicants for the job and shows them with the backend counts', async () => {
    getAdminJobApplicants.mockResolvedValue(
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
          applicant({
            id: 'a3',
            uniqueId: 'HSCCC333',
            name: 'Neha Jain',
            email: 'neha@example.com',
            appStatus: 'Rejected',
          }),
          applicant({
            id: 'a4',
            uniqueId: 'HSDDD444',
            name: 'Rohan Das',
            email: 'rohan@example.com',
            appStatus: 'Not Shortlisted',
          }),
        ],
        { total: 4, selected: 1, rejected: 1, pending: 1 }
      )
    );

    open();

    expect(screen.getByText('Loading applicants...')).toBeInTheDocument();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(getAdminJobApplicants).toHaveBeenCalledWith('job-1');
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByText('Rohan Das')).toBeInTheDocument();
    expect(screen.getAllByText('Not Shortlisted').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Wipro · 4 applications')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.queryByText(/sample candidate records/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Aditi Sharma')).not.toBeInTheDocument();
  });

  it('uses the job _id when the mapped id is absent', async () => {
    getAdminJobApplicants.mockResolvedValue(payload([], emptySummary));

    open({ job: { _id: 'mongo-1', jobTitle: 'SDE' } });

    await waitFor(() => expect(getAdminJobApplicants).toHaveBeenCalledWith('mongo-1'));
  });

  it('falls back to the job_id when only that is present', async () => {
    getAdminJobApplicants.mockResolvedValue(payload([], emptySummary));

    open({ job: { job_id: 'legacy-1', jobTitle: 'SDE' } });

    await waitFor(() => expect(getAdminJobApplicants).toHaveBeenCalledWith('legacy-1'));
  });

  it('shows an empty state when nobody has applied', async () => {
    getAdminJobApplicants.mockResolvedValue(payload([], emptySummary));

    open();

    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
  });

  it('tolerates a response with no data', async () => {
    getAdminJobApplicants.mockResolvedValue({ success: true, data: {} });

    open();

    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
  });

  it('tolerates a response without applicants or summary', async () => {
    getAdminJobApplicants.mockResolvedValue({ success: true, data: { data: {} } });

    open();

    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
  });

  it('shows the error with a working Retry when the request fails', async () => {
    getAdminJobApplicants
      .mockResolvedValueOnce({ success: false, message: 'Forbidden' })
      .mockResolvedValueOnce(
        payload([applicant()], { total: 1, selected: 0, rejected: 0, pending: 1 })
      );

    open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(getAdminJobApplicants).toHaveBeenCalledTimes(2);
  });

  it('falls back to a generic message when the failure has no message', async () => {
    getAdminJobApplicants.mockResolvedValue({ success: false });

    open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load applicants');
  });

  it('ignores a response that arrives after the modal was closed', async () => {
    let resolve;
    getAdminJobApplicants.mockReturnValue(new Promise((r) => (resolve = r)));

    const { rerender } = open();
    rerender(<JobApplicationsModal isOpen={false} onClose={vi.fn()} job={job} />);
    resolve(payload([applicant()], { total: 1, selected: 0, rejected: 0, pending: 1 }));

    await waitFor(() => expect(getAdminJobApplicants).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
  });

  it('filters by search text and status, and says so when nothing matches', async () => {
    getAdminJobApplicants.mockResolvedValue(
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
    fireEvent.change(screen.getByDisplayValue('All statuses'), { target: { value: 'Selected' } });
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(
      screen.getByText('No candidate applications found matching your criteria.')
    ).toBeInTheDocument();
  });

  it('opens the candidate profile with the real applicant data', async () => {
    getAdminJobApplicants.mockResolvedValue(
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

  it('fetches full student details using resolved studentId instead of application id and surfaces errors', async () => {
    let resolveProfile;
    const getStudentSpy = vi
      .spyOn(candidateMgmt, 'getStudentById')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveProfile = resolve;
          })
      )
      .mockResolvedValueOnce({
        success: false,
        error: { message: 'Student not found' },
      });

    getAdminJobApplicants.mockResolvedValue(
      payload(
        [
          applicant({
            id: 'app-99',
            studentId: 'cand-55',
            createdAt: '2026-12-18T06:04:17.021Z',
            lastLogin: '2026-12-19T09:22:28.464Z',
          }),
        ],
        {
          total: 1,
          selected: 0,
          rejected: 0,
          pending: 1,
        }
      )
    );

    const { rerender } = render(<JobApplicationsModal isOpen onClose={vi.fn()} job={job} />);
    fireEvent.click(await screen.findByRole('button', { name: /view/i }));

    await waitFor(() => expect(getStudentSpy).toHaveBeenCalledWith('cand-55'));
    expect(screen.getByText('Loading student profile details...')).toBeInTheDocument();

    resolveProfile({
      success: true,
      data: {
        data: {
          _id: 'cand-55',
          firstName: 'Asha',
          lastName: 'Rao',
          createdAt: '2026-12-16T00:00:00.000Z',
          userId: { _id: 'u-55', lastLogin: '2026-12-19T08:00:00.000Z' },
          personal: { contactNumber: '9123456780' },
          academics: { higherEducation: { collegeName: 'NIT Trichy', degree: 'B.Tech' } },
        },
      },
    });

    expect((await screen.findAllByText('NIT Trichy')).length).toBeGreaterThan(0);
    expect(screen.getByText('9123456780')).toBeInTheDocument();
    expect(screen.getAllByText('2026-12-16').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/19 Dec 2026/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByTitle('Close')[1]);
    rerender(<JobApplicationsModal isOpen onClose={vi.fn()} job={{ ...job, id: 'job-2' }} />);
    fireEvent.click(await screen.findByRole('button', { name: /view/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load full student details: Student not found'
    );
    expect(screen.getAllByText('B.Tech - CSE').length).toBeGreaterThan(1);
    getStudentSpy.mockRestore();
  });

  it('exports only the loaded applicants as CSV', async () => {
    getAdminJobApplicants.mockResolvedValue(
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
    getAdminJobApplicants.mockResolvedValue(payload([], emptySummary));

    open();
    await screen.findByText(EMPTY_TEXT);
    fireEvent.click(screen.getByRole('button', { name: /export applications/i }));

    expect(toast.error).toHaveBeenCalledWith('No candidate applications to export');
  });

  it('closes from the footer button', async () => {
    getAdminJobApplicants.mockResolvedValue(payload([], emptySummary));
    const onClose = vi.fn();

    open({ onClose });
    await screen.findByText(EMPTY_TEXT);
    fireEvent.click(screen.getByText('Close', { selector: 'button' }));

    expect(onClose).toHaveBeenCalled();
  });
});
