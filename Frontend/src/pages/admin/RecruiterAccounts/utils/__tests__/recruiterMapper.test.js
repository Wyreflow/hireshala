import { describe, it, expect } from 'vitest';
import {
  mapBackendRecruiter,
  mapBackendRecruiters,
  mergeRecruiterDetails,
  mergeRecruiterOverview,
  mergeRecruiterPlan,
  toBackendRecruiterStatus,
  toUiAccessFields,
  toUiRecruiterStatus,
} from '../recruiterMapper';

const row = (overrides = {}) => ({
  id: '64f0c0ffee0000000000abcd',
  recruiterName: 'Asha Rao',
  companyName: 'Acme Corp',
  joiningDate: '2026-11-18T10:00:00.000Z',
  companyEmail: 'hr@acme.com',
  personalEmail: 'asha@gmail.com',
  contactNumber: '9999999999',
  lastLogin: null,
  accountStatus: 'under_review',
  ...overrides,
});

describe('recruiter status mapping', () => {
  it('maps backend statuses to UI labels', () => {
    expect(toUiRecruiterStatus('under_review')).toBe('Pending Verification');
    expect(toUiRecruiterStatus('under_review', true)).toBe('Pending Verification');
    expect(toUiRecruiterStatus('under_review', false)).toBe('Incomplete Profile');
    expect(toUiRecruiterStatus('approved')).toBe('Verified');
    expect(toUiRecruiterStatus('approved', false)).toBe('Verified');
    expect(toUiRecruiterStatus('rejected')).toBe('Rejected');
    expect(toUiRecruiterStatus('on_hold')).toBe('Pending Verification');
  });

  it('maps UI labels to backend statuses', () => {
    expect(toBackendRecruiterStatus('Verified')).toBe('approved');
    expect(toBackendRecruiterStatus('Rejected')).toBe('rejected');
    expect(toBackendRecruiterStatus('Pending Verification')).toBe('under_review');
  });

  it('returns null for labels the backend does not support', () => {
    expect(toBackendRecruiterStatus('Blacklist')).toBeNull();
    expect(toBackendRecruiterStatus('Incomplete profiles')).toBeNull();
  });

  it('ignores inherited object keys instead of treating them as statuses', () => {
    expect(toBackendRecruiterStatus('constructor')).toBeNull();
    expect(toBackendRecruiterStatus('__proto__')).toBeNull();
    expect(toUiRecruiterStatus('constructor')).toBe('Pending Verification');
    expect(toUiRecruiterStatus('toString')).toBe('Pending Verification');
  });
});

describe('mapBackendRecruiter', () => {
  it('maps list fields and derives display values', () => {
    const r = mapBackendRecruiter(row());
    expect(r).toMatchObject({
      id: '64f0c0ffee0000000000abcd',
      uniqueId: '',
      name: 'Asha Rao',
      company: 'Acme Corp',
      companyInitials: 'AC',
      email: 'hr@acme.com',
      mobile: '9999999999',
      status: 'Pending Verification',
      accountStatus: 'under_review',
      lastLogin: 'Never',
    });
    expect(r.accountCreationDate).toMatch(/^2026-11-1[789]$/);
  });

  it('prioritizes canonical recruiterUniqueId as the Recruiter Accounts source of truth', () => {
    expect(
      mapBackendRecruiter(row({ recruiterUniqueId: 'HSR439022', recruiterId: 'OLD123' })).uniqueId
    ).toBe('HSR439022');
  });

  it('uses explicit recruiterId and preserves standardized managed IDs', () => {
    expect(
      mapBackendRecruiter(row({ recruiterId: 'hsmr123456', isManaged: true })).uniqueId
    ).toBe('HSMR123456');
    expect(
      mapBackendRecruiter(row({ recruiterCode: 'HSR009999' })).uniqueId
    ).toBe('HSR009999');
  });

  it('falls back to the personal email when there is no company email', () => {
    expect(mapBackendRecruiter(row({ companyEmail: null })).email).toBe('asha@gmail.com');
  });

  it('shows Incomplete Profile when profileCompleted is false and Pending Verification when true', () => {
    expect(mapBackendRecruiter(row({ profileCompleted: false })).status).toBe('Incomplete Profile');
    expect(mapBackendRecruiter(row({ profileCompleted: true })).status).toBe('Pending Verification');
  });

  it('never produces undefined text fields used by search and CSV export', () => {
    const r = mapBackendRecruiter(row());
    ['designation', 'location', 'companySize', 'website', 'headquarters', 'industry'].forEach((key) => {
      expect(r[key]).toBe('');
    });
  });

  it('fills the table columns from the profile details the list endpoint sends', () => {
    const r = mapBackendRecruiter(
      row({
        designation: 'HR Manager',
        location: 'Pune',
        companySize: '51-200',
        website: 'https://acme.com',
        headquarters: 'Mumbai',
        industry: 'EdTech',
      })
    );

    expect(r).toMatchObject({
      designation: 'HR Manager',
      location: 'Pune',
      companySize: '51-200',
      website: 'https://acme.com',
      headquarters: 'Mumbai',
      industry: 'EdTech',
    });
  });

  it('uses the account creation date when there is no joining date', () => {
    const r = mapBackendRecruiter(row({ joiningDate: null, accountCreated: '2026-11-20T10:00:00.000Z' }));

    expect(r.accountCreationDate).toBe('2026-11-20');
  });

  it('shows no creation date only when the server sent neither', () => {
    const r = mapBackendRecruiter(row({ joiningDate: null, accountCreated: null }));

    expect(r.accountCreationDate).toBe('');
  });

  it('returns an empty list for non-array input', () => {
    expect(mapBackendRecruiters(null)).toEqual([]);
  });
});

describe('mergeRecruiterDetails', () => {
  it('adds company details from the detail endpoint', () => {
    const merged = mergeRecruiterDetails(mapBackendRecruiter(row()), {
      industry: 'Software',
      companySize: '11–50 employees',
      website: 'https://acme.com',
      location: 'Pune, Maharashtra',
    });
    expect(merged).toMatchObject({
      industry: 'Software',
      companySize: '11–50 employees',
      website: 'https://acme.com',
      location: 'Pune, Maharashtra',
    });
  });

  it('keeps the row unchanged when there are no details', () => {
    const base = mapBackendRecruiter(row());
    expect(mergeRecruiterDetails(base, null)).toBe(base);
  });
});

describe('mergeRecruiterOverview', () => {
  const overview = {
    profile: {
      firstName: 'Krushna',
      lastName: 'Pawar',
      designation: 'tester',
      employeeId: '12',
      personalEmail: 'k@gmail.com',
      loginEmail: 'login@gmail.com',
      whatsappNumber: '9000000001',
      linkedinUrl: 'https://linkedin.com/in/k',
      workLocation: 'Pune',
      idProofType: 'Aadhaar Card',
      idNumber: '1234',
      accountType: 'corporate',
      joinedAt: '2026-09-30T00:00:00.000Z',
    },
    company: {
      name: 'Edunova',
      officialEmail: 'hr@edunova.com',
      contactNumber: '111',
      whatsappNumber: '222',
      website: 'https://edunova.com',
      linkedin: 'https://linkedin.com/company/edunova',
      instagram: 'edunova',
      registrationNumber: 'R1',
      cinNumber: 'C1',
      yearFounded: '2018',
      companySize: '11-50',
      industry: 'EdTech',
      headquarters: 'Pune',
      fullAddress: 'Baner, Pune',
    },
    stats: { totalApplications: 5, totalHired: 1, totalPosts: 2, freePosts: 1, paidPosts: 1 },
    hiredCandidates: [{ id: 'a1', name: 'Asha Rao' }],
  };

  it('adds the real profile, company, counts and hired candidates', () => {
    const merged = mergeRecruiterOverview(mapBackendRecruiter(row()), overview);

    expect(merged).toMatchObject({
      firstName: 'Krushna',
      designation: 'tester',
      loginEmail: 'login@gmail.com',
      whatsappNo: '9000000001',
      workLocation: 'Pune',
      accountCreationDate: '2026-09-30',
      company: 'Edunova',
      officialEmail: 'hr@edunova.com',
      companyContactNumber: '111',
      companyWhatsapp: '222',
      linkedinCompanyPage: 'https://linkedin.com/company/edunova',
      instagramProfile: 'edunova',
      headquarters: 'Pune',
      fullAddress: 'Baner, Pune',
      overviewLoaded: true,
    });
    expect(merged.stats.totalPosts).toBe(2);
    expect(merged.hiredCandidates).toHaveLength(1);
  });

  it('leaves values empty instead of inventing them', () => {
    const merged = mergeRecruiterOverview(mapBackendRecruiter(row()), { profile: {}, company: {} });

    expect(merged.designation).toBe('');
    expect(merged.registrationNumber).toBe('');
    expect(merged.cinNumber).toBe('');
    expect(merged.fullAddress).toBe('');
    expect(merged.stats).toBeNull();
    expect(merged.hiredCandidates).toEqual([]);
    expect(merged.company).toBe('Acme Corp');
    expect(merged.personalEmail).toBe('asha@gmail.com');
    expect(merged.accountCreationDate).toBe('2026-11-18');
  });

  it('falls back to company.cinNumber for unified registrationNumber when registrationNumber is absent', () => {
    const merged = mergeRecruiterOverview(mapBackendRecruiter(row()), {
      profile: {},
      company: { cinNumber: 'C-ONLY-99' },
    });
    expect(merged.registrationNumber).toBe('C-ONLY-99');
  });

  it('copes with a missing profile section and a bad hired list', () => {
    const merged = mergeRecruiterOverview(mapBackendRecruiter(row()), { hiredCandidates: 'nope' });

    expect(merged.firstName).toBe('');
    expect(merged.hiredCandidates).toEqual([]);
  });

  it('keeps the row unchanged when there is no overview', () => {
    const base = mapBackendRecruiter(row());

    expect(mergeRecruiterOverview(base, null)).toBe(base);
  });

  it('merges persisted plan from details, overview, and mergeRecruiterPlan', () => {
    const base = mapBackendRecruiter(row());
    const plan = {
      planType: 'Custom',
      customFreeLimit: 20,
      customAppLimitNumber: 150,
      customVisibilityDays: 45,
      customPlanPrice: 3999,
      customValidFrom: '2026-12-01',
      customValidTo: '2027-06-30',
      hasCustomPlan: true,
    };

    expect(mergeRecruiterDetails(base, { plan }).plan).toEqual(plan);
    expect(mergeRecruiterOverview(base, { profile: {}, company: {}, plan }).plan).toEqual(plan);
    expect(mergeRecruiterPlan(base, plan).plan).toEqual(plan);
    expect(mergeRecruiterPlan(base, null)).toBe(base);
  });
});

describe('access state in the recruiter list', () => {
  it('maps an active account to its verification status with nothing blocked', () => {
    expect(toUiAccessFields('active', '', 'approved')).toEqual({
      status: 'Verified',
      accessStatus: 'Not blocked',
      accessBlocked: false,
      accessState: 'active',
      accessReason: '',
    });
    expect(toUiAccessFields(undefined, 'ignored', 'approved').accessState).toBe('active');
  });

  it('keeps the verification status of a blocked account but marks it blocked', () => {
    expect(toUiAccessFields('blocked', 'Spam', 'approved')).toEqual({
      status: 'Verified',
      accessStatus: 'Blocked',
      accessBlocked: true,
      accessState: 'blocked',
      accessReason: 'Spam',
    });
  });

  it('lists a blacklisted account under Blacklist', () => {
    const fields = toUiAccessFields('blacklisted', undefined, 'approved');

    expect(fields.status).toBe('Blacklist');
    expect(fields.accessBlocked).toBe(true);
    expect(fields.accessReason).toBe('');
  });

  it('reads the access state from the list row', () => {
    const r = mapBackendRecruiter(row({ accessStatus: 'blocked', accessReason: 'Spam' }));

    expect(r).toMatchObject({ status: 'Pending Verification', accessBlocked: true, accessReason: 'Spam' });
    expect(mapBackendRecruiter(row()).accessBlocked).toBe(false);
  });

  it('adds the access state from the overview, and keeps it when the overview has none', () => {
    const blocked = mergeRecruiterOverview(mapBackendRecruiter(row()), {
      access: { status: 'blocked', reason: 'Spam' },
    });
    expect(blocked).toMatchObject({ accessState: 'blocked', accessReason: 'Spam' });

    const kept = mergeRecruiterOverview(mapBackendRecruiter(row({ accessStatus: 'blacklisted' })), {});
    expect(kept.accessState).toBe('blacklisted');
  });

  it('maps company.isListed into isCompanyListed during mergeRecruiterOverview', () => {
    const base = mapBackendRecruiter(row());
    expect(mergeRecruiterOverview(base, { company: { name: 'Acme Corp', isListed: true } }).isCompanyListed).toBe(true);
    expect(mergeRecruiterOverview(base, { company: { name: 'Acme Corp', isListed: false } }).isCompanyListed).toBe(false);
    expect(mergeRecruiterOverview(base, { company: { name: 'Acme Corp' } }).isCompanyListed).toBeNull();
  });
});
