import { describe, it, expect } from 'vitest';
import {
  mapBackendInternship,
  mapBackendInternships,
  toBackendInternshipStatus,
  toUiInternshipStatus,
} from '../internshipMapper';

const backendInternship = (overrides = {}) => ({
  _id: '64f0c0ffee0000000000abcd',
  internshipId: 'HSPI01',
  title: 'Frontend Intern',
  status: 'UNDER_REVIEW',
  workMode: 'ONSITE',
  internshipDuration: '3 months',
  internshipType: 'PAID',
  stipend: { min: 5000, max: 8000 },
  location: 'Pune',
  createdAt: '2026-11-18T10:00:00.000Z',
  applicationDeadline: '2026-12-01T00:00:00.000Z',
  applicationCount: 4,
  numberOfOpenings: 3,
  postedByType: 'POSTED_DIRECTLY_BY_COMPANY',
  isPaid: false,
  plan: 'FREE',
  companyId: { organizationName: 'Acme' },
  recruiterId: {
    _id: 'rec1',
    firstName: 'Asha',
    lastName: 'Rao',
    personalEmail: 'asha@acme.com',
    contactNumber: '9999999999',
    designation: 'HR Manager',
  },
  ...overrides,
});

describe('internship status mapping', () => {
  it('maps backend statuses to UI labels', () => {
    expect(toUiInternshipStatus('UNDER_REVIEW')).toBe('Under Review');
    expect(toUiInternshipStatus('PUBLISHED')).toBe('Live');
    expect(toUiInternshipStatus('RECHECK')).toBe('Recheck');
    expect(toUiInternshipStatus('ON_HOLD')).toBe('On Hold');
    expect(toUiInternshipStatus('CLOSED')).toBe('Closed');
    expect(toUiInternshipStatus('DRAFT')).toBeNull();
  });

  it('maps UI labels to the statuses the admin endpoint accepts', () => {
    expect(toBackendInternshipStatus('Live')).toBe('PUBLISHED');
    expect(toBackendInternshipStatus('Approved')).toBe('PUBLISHED');
    expect(toBackendInternshipStatus('Rejected')).toBe('REJECTED');
    expect(toBackendInternshipStatus('Under Review')).toBe('UNDER_REVIEW');
    expect(toBackendInternshipStatus('Recheck')).toBe('RECHECK');
    expect(toBackendInternshipStatus('Need Improvement')).toBe('RECHECK');
    expect(toBackendInternshipStatus('Recheck / Need improvement')).toBe('RECHECK');
    expect(toBackendInternshipStatus('On Hold')).toBe('ON_HOLD');
  });

  it('returns null for labels the backend does not support', () => {
    expect(toBackendInternshipStatus('Closed')).toBeNull();
    expect(toBackendInternshipStatus('Deleted')).toBeNull();
    expect(toBackendInternshipStatus(undefined)).toBeNull();
  });

  it('ignores inherited object keys instead of treating them as statuses', () => {
    expect(toBackendInternshipStatus('constructor')).toBeNull();
    expect(toBackendInternshipStatus('__proto__')).toBeNull();
    expect(toUiInternshipStatus('constructor')).toBeNull();
    expect(mapBackendInternship(backendInternship({ workMode: 'constructor' })).mode).toBe('');
  });
});

describe('mapBackendInternship', () => {
  it('maps the fields the table and modal read', () => {
    const item = mapBackendInternship(backendInternship());

    expect(item).toMatchObject({
      id: '64f0c0ffee0000000000abcd',
      uniqueId: 'HSPI01',
      title: 'Frontend Intern',
      company: 'Acme',
      mode: 'on-site',
      duration: '3 months',
      location: 'Pune',
      status: 'Under Review',
      application: 4,
      openings: 3,
      postType: 'Free',
      isManaged: false,
      recruiterName: 'Asha Rao',
      email: 'asha@acme.com',
      mobile: '9999999999',
    });
    expect(item.postedDate).toMatch(/^2026-11-1[789]$/);
    expect(item.applicationEndDate).toMatch(/^2026-(11-30|12-01)$/);
    expect(item.stipend).toContain('5,000');
    expect(item.recruiter).toMatchObject({ name: 'Asha Rao', role: 'HR Manager', phone: '9999999999' });
  });

  it('maps about, responsibilities, eligibility, skills, perks, and additionalInfo from backend payload', () => {
    const item = mapBackendInternship(
      backendInternship({
        aboutRole: '<p>Build full-stack web apps</p>',
        rolesAndResponsibilities: '<ul><li>Develop React UI</li></ul>',
        eligibility: 'B.Tech CS students',
        skills: ['React', 'Node.js'],
        perks: ['certificate', 'ppo'],
        additionalPerks: 'Flexible timings',
        additionalInfo: 'Share GitHub profile',
      })
    );

    expect(item.about).toBe('<p>Build full-stack web apps</p>');
    expect(item.responsibilities).toBe('<ul><li>Develop React UI</li></ul>');
    expect(item.whoCanApply).toBe('B.Tech CS students');
    expect(item.skills).toBe('React, Node.js');
    expect(item.perks).toBe('Internship Certificate, Pre-placement Offer\nFlexible timings');
    expect(item.additionalInfo).toBe('Share GitHub profile');
  });

  it('preserves rejectionReason and deletionReason from backend payload', () => {
    const mapped = mapBackendInternship(
      backendInternship({
        status: 'REJECTED',
        rejectionReason: 'Stipend details missing',
        deletionReason: 'Duplicate internship',
      })
    );
    expect(mapped.rejectionReason).toBe('Stipend details missing');
    expect(mapped.deletionReason).toBe('Duplicate internship');
  });

  it('marks paid or premium internships as Paid and managed ones as managed', () => {
    expect(mapBackendInternship(backendInternship({ isPaid: true })).postType).toBe('Paid');
    expect(mapBackendInternship(backendInternship({ plan: 'PREMIUM' })).postType).toBe('Paid');

    const managed = mapBackendInternship(backendInternship({ postedByType: 'MANAGED_BY_HIRESHALA' }));
    expect(managed.isManaged).toBe(true);
    expect(managed.recruiter.isManaged).toBe(true);
  });

  it('maps preferred qualifications from plural or singular backend fields', () => {
    expect(
      mapBackendInternship(backendInternship({ preferredQualifications: ['MCA'] }))
        .preferredQualifications,
    ).toBe('MCA');
    expect(
      mapBackendInternship(backendInternship({ preferredQualification: ['MBA'] }))
        .preferredQualifications,
    ).toBe('MBA');
  });

  it('shows unpaid internships as Unpaid', () => {
    expect(mapBackendInternship(backendInternship({ internshipType: 'UNPAID' })).stipend).toBe('Unpaid');
  });

  it('tolerates unpopulated company and recruiter references and missing dates', () => {
    const item = mapBackendInternship(
      backendInternship({
        companyId: 'c1',
        recruiterId: 'r1',
        createdAt: undefined,
        applicationDeadline: 'not-a-date',
        applicationCount: undefined,
        numberOfOpenings: undefined,
      })
    );

    expect(item.company).toBe('');
    expect(item.recruiterName).toBe('');
    expect(item.postedDate).toBe('');
    expect(item.applicationEndDate).toBe('');
    expect(item.application).toBe(0);
    expect(item.openings).toBeNull();
  });

  it('never derives a fallback ID from the MongoDB _id when internshipId is absent', () => {
    const missing = mapBackendInternship(backendInternship({ internshipId: undefined }));
    const empty = mapBackendInternship(backendInternship({ internshipId: null }));

    expect(missing.uniqueId).toBe('');
    expect(empty.uniqueId).toBe('');
    expect(missing.uniqueId).not.toContain('ABCD');
  });

  it('prefers recruiter login email over company officialEmail and personalEmail', () => {
    const { email, recruiter } = mapBackendInternship(
      backendInternship({
        companyId: { organizationName: 'Acme', officialEmail: 'hr@acme.com' },
        recruiterId: { _id: 'rec1', email: 'login@svecw.edu.in', personalEmail: 'personal@acme.com' },
      })
    );
    expect([email, recruiter.email]).toEqual(['login@svecw.edu.in', 'login@svecw.edu.in']);
  });
});

describe('mapBackendInternships', () => {
  it('hides drafts and internships awaiting payment from the admin list', () => {
    const items = mapBackendInternships([
      backendInternship({ _id: 'aaaaaa', status: 'DRAFT' }),
      backendInternship({ _id: 'bbbbbb', status: 'PENDING_PAYMENT' }),
      backendInternship({ _id: 'cccccc', status: 'PUBLISHED' }),
    ]);

    expect(items.map((i) => i.id)).toEqual(['cccccc']);
  });

  it('returns an empty list for non-array input', () => {
    expect(mapBackendInternships(undefined)).toEqual([]);
  });

  it('maps multiple work modes cleanly', () => {
    expect(
      mapBackendInternship(
        backendInternship({
          workMode: 'ONSITE, REMOTE',
          workModes: ['ONSITE', 'REMOTE'],
        }),
      ).mode,
    ).toBe('on-site, remote');
  });
});
