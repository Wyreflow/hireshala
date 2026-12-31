import { describe, it, expect } from 'vitest';
import {
  mapBackendJob,
  mapBackendJobs,
  toBackendJobStatus,
  toUiJobStatus,
} from '../jobMapper';

const backendJob = (overrides = {}) => ({
  _id: 'job123',
  title: 'Backend Engineer',
  status: 'UNDER_REVIEW',
  workMode: 'WORK_FROM_OFFICE',
  experience: '2-3 Years',
  createdAt: '2026-11-18T10:00:00.000Z',
  applicationEndDate: '2026-12-01T00:00:00.000Z',
  applicationCount: 7,
  numberOfOpenings: 5,
  location: { city: 'Pune', state: 'Maharashtra', country: 'India' },
  skills: ['Node.js'],
  isManaged: false,
  isPaid: false,
  plan: 'FREE',
  companyId: { organizationName: 'Acme' },
  recruiterId: {
    _id: 'rec1',
    firstName: 'Asha',
    lastName: 'Rao',
    personalEmail: 'asha@acme.com',
    contactNumber: '9999999999',
  },
  ...overrides,
});

describe('job status mapping', () => {
  it('maps backend statuses to UI labels', () => {
    expect(toUiJobStatus('UNDER_REVIEW')).toBe('Under Review');
    expect(toUiJobStatus('PUBLISHED')).toBe('Live');
    expect(toUiJobStatus('ON_HOLD')).toBe('On Hold');
    expect(toUiJobStatus('DRAFT')).toBeNull();
  });

  it('maps UI labels to backend statuses', () => {
    expect(toBackendJobStatus('Live')).toBe('PUBLISHED');
    expect(toBackendJobStatus('Rejected')).toBe('REJECTED');
    expect(toBackendJobStatus('On Hold')).toBe('ON_HOLD');
    expect(toBackendJobStatus('Under Review')).toBe('UNDER_REVIEW');
    expect(toBackendJobStatus('Recheck')).toBe('RECHECK');
    expect(toBackendJobStatus('Need Improvement')).toBe('RECHECK');
    expect(toBackendJobStatus('Recheck / Need improvement')).toBe('RECHECK');
    expect(toUiJobStatus('RECHECK')).toBe('Recheck');
  });

  it('returns null for labels the backend does not support', () => {
    expect(toBackendJobStatus('Deleted')).toBeNull();
  });

  it('ignores inherited object keys instead of treating them as statuses', () => {
    expect(toBackendJobStatus('constructor')).toBeNull();
    expect(toBackendJobStatus('__proto__')).toBeNull();
    expect(toUiJobStatus('constructor')).toBeNull();
    expect(toUiJobStatus('toString')).toBeNull();
    expect(mapBackendJob(backendJob({ workMode: 'constructor' })).mode).toBe('');
  });
});

describe('mapBackendJob', () => {
  it('maps the fields the table and modal read', () => {
    const job = mapBackendJob(backendJob());
    expect(job).toMatchObject({
      id: 'job123',
      job_id: 'job123',
      jobTitle: 'Backend Engineer',
      company: 'Acme',
      mode: 'on-site',
      status: 'Under Review',
      postedDate: expect.stringMatching(/^2026-11-1[789]$/),
      application: 7,
      openings: 5,
      location: 'Pune, Maharashtra',
      postType: 'Free',
    });
    expect(job.recruiter).toMatchObject({
      name: 'Asha Rao',
      email: 'asha@acme.com',
      phone: '9999999999',
    });
  });

  it('marks paid premium jobs as Paid', () => {
    expect(mapBackendJob(backendJob({ isPaid: true, plan: 'PREMIUM' })).postType).toBe('Paid');
  });

  it('maps multiple work modes to a comma-separated label', () => {
    expect(
      mapBackendJob(
        backendJob({
          workMode: 'REMOTE, HYBRID',
          workModes: ['REMOTE', 'HYBRID'],
        }),
      ).mode,
    ).toBe('remote, hybrid');
  });

  it('preserves rejectionReason and deletionReason from backend payload', () => {
    const mapped = mapBackendJob(
      backendJob({
        status: 'REJECTED',
        rejectionReason: 'Incomplete role details',
        deletionReason: 'Policy violation',
      })
    );
    expect(mapped.rejectionReason).toBe('Incomplete role details');
    expect(mapped.deletionReason).toBe('Policy violation');
  });

  it('preserves backend activity breakdown counts when present', () => {
    const activity = { totalApplications: 2, selected: 1, rejected: 0, pendingInterview: 1 };
    expect(mapBackendJob(backendJob({ activity })).activity).toEqual(activity);
  });

  it('maps whoCanApply from eligibility and perks from employeeBenefits', () => {
    const mapped = mapBackendJob(
      backendJob({
        eligibility: ['B.Tech CS', '1+ years experience'],
        employeeBenefits: ['healthInsurance', 'flexibleHours'],
        additionalEmployeeBenefits: 'Annual learning budget',
      })
    );
    expect(mapped.whoCanApply).toBe('B.Tech CS\n1+ years experience');
    expect(mapped.perks).toBe('Health Insurance, Flexible Hours\nAnnual learning budget');
  });

  it('maps preferred qualifications from plural or singular backend fields', () => {
    expect(
      mapBackendJob(backendJob({ preferredQualifications: ['MCA'] }))
        .preferredQualifications,
    ).toBe('MCA');
    expect(
      mapBackendJob(backendJob({ preferredQualification: ['MBA'] }))
        .preferredQualifications,
    ).toBe('MBA');
  });

  it('tolerates unpopulated company and recruiter references', () => {
    const job = mapBackendJob(backendJob({ companyId: 'c1', recruiterId: 'r1', numberOfOpenings: undefined }));
    expect(job.company).toBe('');
    expect(job.recruiter.name).toBe('');
    expect(job.openings).toBeNull();
  });

  it('prefers recruiter login/company email over shared company or personal email', () => {
    const sharedCompany = { organizationName: 'Acme', officialEmail: 'harleenk@gmail.com' };
    const mapped = mapBackendJob(
      backendJob({
        companyId: sharedCompany,
        recruiterId: { _id: 'r1', email: '24b01a4585@svecw.edu.in', personalEmail: 'asha@acme.com' },
      })
    );
    expect(mapped.recruiter.email).toBe('24b01a4585@svecw.edu.in');
    expect(
      mapBackendJob(backendJob({ companyId: sharedCompany, recruiterId: { _id: 'r1' } })).recruiter.email
    ).toBe('harleenk@gmail.com');
  });
});

describe('mapBackendJobs', () => {
  it('hides drafts and jobs awaiting payment from the admin list', () => {
    const jobs = mapBackendJobs([
      backendJob({ _id: 'a', status: 'DRAFT' }),
      backendJob({ _id: 'b', status: 'PENDING_PAYMENT' }),
      backendJob({ _id: 'c', status: 'PUBLISHED' }),
    ]);
    expect(jobs.map((j) => j.id)).toEqual(['c']);
  });

  it('returns an empty list for non-array input', () => {
    expect(mapBackendJobs(undefined)).toEqual([]);
  });
});
