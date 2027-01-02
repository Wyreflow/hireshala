import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DeletePostModal from '../../../../components/admin/common/DeletePostModal';
import DeletedOpportunitiesBanner from '../../../recruiter/common/DeletedOpportunitiesBanner';
import ListingsTable from '../../../recruiter/PostOpportunity/ListingsTable';
import PostOpportunity from '../../../recruiter/PostOpportunity/PostOpportunity';
import * as recruiterJobSvc from '../../../../services/recruiter/recruiter-job';
import * as recruiterInternshipSvc from '../../../../services/recruiter/recruiter-internship';
import { useOpportunities } from '../../../../hooks/useOpportunities';

const sseListeners = new Map();

class MockEventSource {
  addEventListener(event, cb) {
    sseListeners.set(event, cb);
  }
  removeEventListener(event) {
    sseListeners.delete(event);
  }
  close() {}
}

describe('Delete Post End-to-End Flow', () => {
  const origEventSource = globalThis.EventSource;

  beforeEach(() => {
    sseListeners.clear();
    globalThis.EventSource = MockEventSource;
  });

  afterEach(() => {
    globalThis.EventSource = origEventSource;
    vi.restoreAllMocks();
  });

  it('requires a reason of at least 5 characters and supports quick preset chips in DeletePostModal', async () => {
    const onConfirm = vi.fn().mockResolvedValue(true);
    render(
      <DeletePostModal
        isOpen
        confirmMessage="Delete this job?"
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    const submitBtn = screen.getByRole('button', { name: 'Confirm Delete' });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate opportunity posting' }));
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('Duplicate opportunity posting'));
  });

  it('shows Deleted by Admin status and reason to recruiter while hiding Edit and Close actions', () => {
    render(
      <MemoryRouter>
        <ListingsTable
          listings={[
            {
              id: 'j-del',
              _id: 'j-del',
              jobTitle: 'Data Analyst',
              status: 'Deleted by Admin',
              rawStatus: 'DELETED',
              deletionReason: 'Misleading salary range',
              location: 'Remote',
              mode: 'REMOTE',
              openings: 2,
              applicationsCount: 1,
              rawJob: { _id: 'j-del', status: 'DELETED', deletionReason: 'Misleading salary range' },
            },
          ]}
        />
      </MemoryRouter>
    );

    expect(within(screen.getByRole('table')).getByText('Deleted by Admin')).toBeTruthy();
    expect(screen.getByText(/Misleading salary range/)).toBeTruthy();

    expect(screen.queryByRole('button', { name: 'More options' })).toBeNull();
    expect(screen.queryByText('Edit')).toBeNull();
    expect(screen.queryByText('Close')).toBeNull();
  });

  it('removes a deleted post in real time from the Student Portal list on SSE opportunity-removed', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      success: true,
      data: {
        data: {
          jobs: [
            { _id: 'live-1', title: 'Frontend Dev', status: 'PUBLISHED', workMode: 'REMOTE' },
            { _id: 'live-2', title: 'Backend Dev', status: 'PUBLISHED', workMode: 'HYBRID' },
          ],
          pagination: { totalPages: 1 },
        },
      },
    });

    function Probe() {
      const { visibleOpportunities } = useOpportunities({ fetchFn, opportunityType: 'JOB' });
      return (
        <ul>
          {visibleOpportunities.map((item) => (
            <li key={item.id}>{item.title}</li>
          ))}
        </ul>
      );
    }

    render(<Probe />);
    expect(await screen.findByText('Frontend Dev')).toBeTruthy();
    expect(screen.getByText('Backend Dev')).toBeTruthy();

    const listener = sseListeners.get('opportunity-removed');
    expect(typeof listener).toBe('function');

    act(() => {
      listener({ data: JSON.stringify({ opportunityType: 'JOB', id: 'live-1', status: 'DELETED' }) });
    });

    await waitFor(() => expect(screen.queryByText('Frontend Dev')).toBeNull());
    expect(screen.getByText('Backend Dev')).toBeTruthy();
  });

  it('renders DeletedOpportunitiesBanner with post title and admin deletion reason in Recruiter Portal', () => {
    const onViewItem = vi.fn();
    render(
      <DeletedOpportunitiesBanner
        deletedItems={[
          {
            id: 'd-1',
            title: 'Data Analyst',
            type: 'Job',
            deletionReason: 'Fake salary details',
          },
        ]}
        onViewItem={onViewItem}
      />
    );

    expect(screen.getByTestId('deleted-opportunities-banner')).toBeTruthy();
    expect(screen.getByText('1 Post Deleted by Admin')).toBeTruthy();
    expect(screen.getByText('Data Analyst')).toBeTruthy();
    expect(screen.getByText(/Fake salary details/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /View Post/i }));
    expect(onViewItem).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Close banner/i }));
    expect(screen.queryByTestId('deleted-opportunities-banner')).toBeNull();
  });

  it('updates Recruiter PostOpportunity in real time and shows DeletedOpportunitiesBanner on SSE event', async () => {
    vi.spyOn(recruiterJobSvc, 'getRecruiterPostedJobs')
      .mockResolvedValueOnce({
        success: true,
        data: {
          data: {
            jobs: [{ _id: 'j-live', title: 'Cloud Engineer', status: 'PUBLISHED', workMode: 'REMOTE' }],
            pagination: { totalJobs: 1, totalPages: 1 },
          },
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          data: {
            jobs: [
              {
                _id: 'j-live',
                title: 'Cloud Engineer',
                status: 'DELETED',
                deletionReason: 'Policy violation updated live',
                workMode: 'REMOTE',
              },
            ],
            pagination: { totalJobs: 1, totalPages: 1 },
          },
        },
      });
    vi.spyOn(recruiterInternshipSvc, 'getRecruiterPostedInternships').mockResolvedValue({
      success: true,
      data: { data: { internships: [], pagination: { totalInternships: 0, totalPages: 1 } } },
    });

    render(
      <MemoryRouter>
        <PostOpportunity />
      </MemoryRouter>
    );

    const loadedTitles = await screen.findAllByText('Cloud Engineer');
    expect(loadedTitles.length).toBeGreaterThan(0);
    expect(screen.queryByTestId('deleted-opportunities-banner')).toBeNull();

    const listener = sseListeners.get('opportunity-removed');
    expect(typeof listener).toBe('function');

    act(() => {
      listener({ data: JSON.stringify({ opportunityType: 'JOB', id: 'j-live', status: 'DELETED' }) });
    });

    expect(await screen.findByTestId('deleted-opportunities-banner')).toBeTruthy();
    expect(screen.getAllByText(/Policy violation updated live/).length).toBeGreaterThanOrEqual(2);
  });
});
