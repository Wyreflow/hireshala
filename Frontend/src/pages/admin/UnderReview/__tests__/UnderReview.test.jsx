import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import UnderReview from '../UnderReview';
import { getAdminJobs, updateAdminJobStatus } from '../../../../services/admin/admin-jobs';
import {
  getAdminInternships,
  updateAdminInternshipStatus,
} from '../../../../services/admin/admin-internships';

vi.mock('../../../../services/admin/admin-jobs', () => ({
  getAdminJobs: vi.fn(),
  updateAdminJobStatus: vi.fn(),
  getAdminJobApplicants: vi.fn(),
}));
vi.mock('../../../../services/admin/admin-internships', () => ({
  getAdminInternships: vi.fn(),
  updateAdminInternshipStatus: vi.fn(),
  getAdminInternshipApplicants: vi.fn(),
}));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

const job = (id, status, title) => ({
  _id: id,
  title,
  status,
  workMode: 'REMOTE',
  numberOfOpenings: 8,
  createdAt: '2026-11-18T10:00:00.000Z',
  companyId: { organizationName: 'Acme' },
  recruiterId: { _id: 'r1', firstName: 'Asha', lastName: 'Rao' },
});

const internship = (id, status, title) => ({
  ...job(id, status, title),
  numberOfOpenings: 3,
  internshipDuration: '3 months',
});

const serve = ({ jobs = [], internships = [] } = {}) => {
  getAdminJobs.mockImplementation(async ({ status }) => ({
    success: true,
    data: { data: jobs.filter((item) => item.status === status) },
  }));
  getAdminInternships.mockImplementation(async ({ status }) => ({
    success: true,
    data: {
      data: {
        internships: internships.filter((item) => item.status === status),
        pagination: { totalPages: 1 },
      },
    },
  }));
};

describe('Under Review page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists jobs that are under review or rejected, with counts per tab', async () => {
    serve({
      jobs: [job('j1', 'UNDER_REVIEW', 'Backend Engineer'), job('j2', 'REJECTED', 'QA Analyst')],
      internships: [internship('i1', 'UNDER_REVIEW', 'Design Intern')],
    });

    render(<UnderReview />);

    expect(await screen.findByText('Backend Engineer')).toBeInTheDocument();
    expect(screen.getByText('QA Analyst')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'No. of Openings' })).toBeInTheDocument();
    expect(screen.getAllByText('8').length).toBeGreaterThan(0);
    expect(screen.getByRole('tab', { name: /jobs/i })).toHaveTextContent('2');
    expect(screen.getByRole('tab', { name: /internships/i })).toHaveTextContent('1');
    expect(getAdminJobs).toHaveBeenCalledWith({ status: 'UNDER_REVIEW' });
    expect(getAdminJobs).toHaveBeenCalledWith({ status: 'REJECTED' });
  });

  it('switches to internships', async () => {
    serve({
      jobs: [job('j1', 'UNDER_REVIEW', 'Backend Engineer')],
      internships: [internship('i1', 'REJECTED', 'Design Intern')],
    });

    render(<UnderReview />);
    await screen.findByText('Backend Engineer');
    fireEvent.click(screen.getByRole('tab', { name: /internships/i }));

    expect(await screen.findByText('Design Intern')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'No. of Openings' })).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.queryByText('Backend Engineer')).not.toBeInTheDocument();
  });

  it('filters jobs and internships using the formatted location in the review queue', async () => {
    serve({
      jobs: [
        { ...job('j1', 'UNDER_REVIEW', 'Pune Job'), location: { city: 'Pune', state: 'Maharashtra' } },
        { ...job('j2', 'UNDER_REVIEW', 'Delhi Job'), location: { city: 'Delhi', state: 'Delhi' } },
      ],
      internships: [
        { ...internship('i1', 'UNDER_REVIEW', 'Pune Internship'), location: { city: 'Pune', state: 'Maharashtra' } },
        { ...internship('i2', 'UNDER_REVIEW', 'Delhi Internship'), location: { city: 'Delhi', state: 'Delhi' } },
      ],
    });

    render(<UnderReview />);

    expect(await screen.findByText('Pune Job')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'All locations' }), {
      target: { value: 'Pune, Maharashtra' },
    });
    expect(screen.getByText('Pune Job')).toBeInTheDocument();
    expect(screen.queryByText('Delhi Job')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /internships/i }));
    expect(await screen.findByText('Pune Internship')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'All locations' }), {
      target: { value: 'Pune, Maharashtra' },
    });
    expect(screen.getByText('Pune Internship')).toBeInTheDocument();
    expect(screen.queryByText('Delhi Internship')).not.toBeInTheDocument();
  });

  it('never shows approved or live opportunities', async () => {
    getAdminJobs.mockResolvedValue({
      success: true,
      data: { data: [job('j1', 'PUBLISHED', 'Live Role'), job('j2', 'UNDER_REVIEW', 'Waiting Role')] },
    });
    getAdminInternships.mockResolvedValue({
      success: true,
      data: { data: { internships: [], pagination: { totalPages: 1 } } },
    });

    render(<UnderReview />);

    expect(await screen.findAllByText('Waiting Role')).not.toHaveLength(0);
    expect(screen.queryByText('Live Role')).not.toBeInTheDocument();
  });

  it('moves a job out of the queue once the admin approves it', async () => {
    serve({ jobs: [job('j1', 'UNDER_REVIEW', 'Backend Engineer')] });
    updateAdminJobStatus.mockResolvedValue({ success: true, data: { data: { status: 'PUBLISHED' } } });

    render(<UnderReview />);
    await screen.findByText('Backend Engineer');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByText('✓ Approve / Live'));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Live' }));

    await waitFor(() => expect(updateAdminJobStatus).toHaveBeenCalledWith('j1', 'PUBLISHED'));
    await waitFor(() => expect(screen.queryByText('Backend Engineer')).not.toBeInTheDocument());
    expect(screen.getByRole('tab', { name: /jobs/i })).toHaveTextContent('0');
  });

  it('keeps a job in the queue when saving fails', async () => {
    serve({ jobs: [job('j1', 'UNDER_REVIEW', 'Backend Engineer')] });
    updateAdminJobStatus.mockResolvedValue({ success: false, message: 'Not allowed' });

    render(<UnderReview />);
    await screen.findByText('Backend Engineer');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByText('✓ Approve / Live'));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Live' }));

    await waitFor(() => expect(updateAdminJobStatus).toHaveBeenCalled());
    expect(screen.getAllByText('Backend Engineer').length).toBeGreaterThan(0);
    expect(screen.getByRole('tab', { name: /jobs/i })).toHaveTextContent('1');
  });

  it('moves an internship out of the queue once approved', async () => {
    serve({ internships: [internship('i1', 'UNDER_REVIEW', 'Design Intern')] });
    updateAdminInternshipStatus.mockResolvedValue({
      success: true,
      data: { data: { status: 'PUBLISHED' } },
    });

    render(<UnderReview />);
    fireEvent.click(screen.getByRole('tab', { name: /internships/i }));
    await screen.findByText('Design Intern');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByText('✓ Approve / Live'));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Live' }));

    await waitFor(() =>
      expect(updateAdminInternshipStatus).toHaveBeenCalledWith('i1', 'PUBLISHED')
    );
    await waitFor(() => expect(screen.queryByText('Design Intern')).not.toBeInTheDocument());
  });

  it('shows the error with a working Retry', async () => {
    getAdminJobs.mockResolvedValueOnce({ success: false, message: 'Forbidden' });
    getAdminJobs.mockResolvedValueOnce({ success: false, message: 'Forbidden' });
    getAdminInternships.mockResolvedValue({
      success: true,
      data: { data: { internships: [], pagination: { totalPages: 1 } } },
    });

    render(<UnderReview />);

    expect(await screen.findByText('Forbidden')).toBeInTheDocument();

    serve({ jobs: [job('j1', 'UNDER_REVIEW', 'Backend Engineer')] });
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText('Backend Engineer')).toBeInTheDocument();
  });
});
