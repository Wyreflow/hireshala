import { describe, it, expect } from 'vitest';
import {
  filterRecruiters,
  formatDate,
  matchesCompanySize,
  matchesCreationDate,
  matchesLastLogin,
  matchesSearch,
  matchesStatus,
} from '../recruiterFilters';

const NOW = new Date(2026, 10, 20, 12, 0, 0); // 20 Nov 2026

const recruiter = (overrides = {}) => ({
  id: 'r1',
  name: 'Asha Rao',
  company: 'Acme Corp',
  uniqueId: 'HSR-00ABCD',
  email: 'hr@acme.com',
  mobile: '9999999999',
  location: 'Pune',
  designation: 'HR Manager',
  companySize: '11–50 employees',
  status: 'Pending Verification',
  accountCreationDate: '2026-11-18',
  lastLogin: '2026-11-20 09:30',
  ...overrides,
});

const defaults = {
  statusFilter: 'All',
  locationFilter: 'All locations',
  sizeFilter: 'All company sizes',
  startDate: '',
  endDate: '',
  lastLoginFilter: 'Any last login',
  search: '',
};

describe('formatDate', () => {
  it('formats a date as YYYY-MM-DD with zero padding', () => {
    expect(formatDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatDate(NOW)).toBe('2026-11-20');
  });
});

describe('matchesStatus', () => {
  it('matches every recruiter for the All tab and unknown tabs', () => {
    expect(matchesStatus(recruiter(), 'All')).toBe(true);
    expect(matchesStatus(recruiter(), 'Some new tab')).toBe(true);
    expect(matchesStatus(recruiter(), 'constructor')).toBe(true);
  });

  it('matches each status tab against the status label', () => {
    expect(matchesStatus(recruiter({ status: 'Pending Verification' }), 'Pending verification')).toBe(true);
    expect(matchesStatus(recruiter({ status: 'Verified' }), 'Verified')).toBe(true);
    expect(matchesStatus(recruiter({ status: 'Approved' }), 'Verified')).toBe(true);
    expect(matchesStatus(recruiter({ status: 'Rejected' }), 'Rejected')).toBe(true);
    expect(matchesStatus(recruiter({ status: 'Blacklist' }), 'Blacklist')).toBe(true);
    expect(matchesStatus(recruiter({ status: 'Incomplete profile' }), 'Incomplete profiles')).toBe(true);
  });

  it('rejects a recruiter whose status does not match the tab', () => {
    expect(matchesStatus(recruiter({ status: 'Rejected' }), 'Verified')).toBe(false);
    expect(matchesStatus(recruiter({ status: undefined }), 'Rejected')).toBe(false);
  });
});

describe('matchesCreationDate', () => {
  it('applies an inclusive start and end date', () => {
    const r = recruiter({ accountCreationDate: '2026-11-18' });
    expect(matchesCreationDate(r, '2026-11-18', '2026-11-18')).toBe(true);
    expect(matchesCreationDate(r, '2026-11-19', '')).toBe(false);
    expect(matchesCreationDate(r, '', '2026-11-17')).toBe(false);
    expect(matchesCreationDate(r, '', '')).toBe(true);
  });

  it('treats a missing creation date as empty', () => {
    expect(matchesCreationDate(recruiter({ accountCreationDate: undefined }), '2026-01-01', '')).toBe(false);
  });
});

describe('matchesLastLogin', () => {
  it('matches everything for "Any last login"', () => {
    expect(matchesLastLogin(recruiter({ lastLogin: 'Never' }), 'Any last login', NOW)).toBe(true);
  });

  it('uses the supplied current date for Today, This Week and This Month', () => {
    const today = recruiter({ lastLogin: '2026-11-20 09:30' });
    const fiveDaysAgo = recruiter({ lastLogin: '2026-11-15 10:00' });
    const lastMonth = recruiter({ lastLogin: '2026-10-02 10:00' });

    expect(matchesLastLogin(today, 'Today', NOW)).toBe(true);
    expect(matchesLastLogin(fiveDaysAgo, 'Today', NOW)).toBe(false);

    expect(matchesLastLogin(fiveDaysAgo, 'This Week', NOW)).toBe(true);
    expect(matchesLastLogin(lastMonth, 'This Week', NOW)).toBe(false);

    expect(matchesLastLogin(fiveDaysAgo, 'This Month', NOW)).toBe(true);
    expect(matchesLastLogin(lastMonth, 'This Month', NOW)).toBe(false);
  });

  it('handles recruiters who never logged in', () => {
    const never = recruiter({ lastLogin: 'Never' });
    expect(matchesLastLogin(never, 'Never', NOW)).toBe(true);
    expect(matchesLastLogin(never, 'This Week', NOW)).toBe(false);
    expect(matchesLastLogin(recruiter(), 'Never', NOW)).toBe(false);
  });

  it('ignores unknown options and inherited keys', () => {
    expect(matchesLastLogin(recruiter(), 'Whenever', NOW)).toBe(true);
    expect(matchesLastLogin(recruiter(), 'constructor', NOW)).toBe(true);
  });

  it('defaults to the real current date', () => {
    const justNow = recruiter({ lastLogin: `${formatDate(new Date())} 00:00` });
    expect(matchesLastLogin(justNow, 'Today')).toBe(true);
  });
});

describe('matchesSearch', () => {
  it('matches case-insensitively across the searchable fields', () => {
    expect(matchesSearch(recruiter(), 'ASHA')).toBe(true);
    expect(matchesSearch(recruiter(), 'acme')).toBe(true);
    expect(matchesSearch(recruiter(), 'hsr-00abcd')).toBe(true);
    expect(matchesSearch(recruiter(), 'pune')).toBe(true);
    expect(matchesSearch(recruiter(), 'manager')).toBe(true);
  });

  it('matches everything for an empty or blank query', () => {
    expect(matchesSearch(recruiter(), '')).toBe(true);
    expect(matchesSearch(recruiter(), '   ')).toBe(true);
    expect(matchesSearch(recruiter(), undefined)).toBe(true);
  });

  it('matches standardized recruiter IDs used by Job Management (HSR/HSMR, normalized)', () => {
    expect(matchesSearch(recruiter({ uniqueId: 'HSR00ABCD' }), 'HSR00ABCD')).toBe(true);
    expect(matchesSearch(recruiter({ uniqueId: 'HSR00ABCD' }), 'hsr00abcd')).toBe(true);
    expect(matchesSearch(recruiter({ uniqueId: 'HSMR439022' }), 'HSMR439022')).toBe(true);
    expect(matchesSearch(recruiter({ uniqueId: 'HSMR439022' }), 'hsmr-439022')).toBe(true);
    expect(matchesSearch(recruiter({ uniqueId: 'HSR00ABCD' }), 'HSMR00ABCD')).toBe(false);
  });

  it('rejects a recruiter with no matching field', () => {
    expect(matchesSearch(recruiter(), 'zzz')).toBe(false);
    expect(matchesSearch(recruiter({ location: undefined }), 'zzz')).toBe(false);
  });
});

describe('filterRecruiters', () => {
  const list = [
    recruiter({ id: 'a', name: 'Asha Rao', location: 'Pune', status: 'Verified' }),
    recruiter({ id: 'b', name: 'Ben Roy', location: 'Delhi', status: 'Rejected', companySize: '51–200 employees' }),
    recruiter({ id: 'c', name: 'Chitra Das', location: 'Pune', status: 'Pending Verification', lastLogin: 'Never' }),
  ];

  it('returns everyone when no filter is active', () => {
    expect(filterRecruiters(list, defaults, NOW)).toHaveLength(3);
  });

  it('combines filters, requiring all of them to match', () => {
    const result = filterRecruiters(
      list,
      { ...defaults, locationFilter: 'Pune', statusFilter: 'Verified' },
      NOW
    );
    expect(result.map((r) => r.id)).toEqual(['a']);
  });

  it('filters by company size, search text and last login together', () => {
    expect(
      filterRecruiters(list, { ...defaults, sizeFilter: '51–200 employees' }, NOW).map((r) => r.id)
    ).toEqual(['b']);
    expect(filterRecruiters(list, { ...defaults, search: 'chitra' }, NOW).map((r) => r.id)).toEqual(['c']);
    expect(
      filterRecruiters(list, { ...defaults, lastLoginFilter: 'Never' }, NOW).map((r) => r.id)
    ).toEqual(['c']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterRecruiters(list, { ...defaults, search: 'nobody' }, NOW)).toEqual([]);
  });

  it('defaults to the real current date', () => {
    expect(filterRecruiters(list, defaults)).toHaveLength(3);
  });
});

describe('matchesCompanySize', () => {
  it('matches across hyphen, en-dash, and missing employees suffix', () => {
    expect(matchesCompanySize('11-50', '11–50 employees')).toBe(true);
    expect(matchesCompanySize('11-50 employees', '11–50 employees')).toBe(true);
    expect(matchesCompanySize('11–50 employees', '11–50 employees')).toBe(true);
    expect(matchesCompanySize('500+', '500+ employees')).toBe(true);
    expect(matchesCompanySize('501-1000', '500+ employees')).toBe(true);
    expect(matchesCompanySize('1000+ employees', '500+ employees')).toBe(true);
  });

  it('rejects non-matching or empty sizes when a specific filter is selected', () => {
    expect(matchesCompanySize('11-50', '51–200 employees')).toBe(false);
    expect(matchesCompanySize('', '11–50 employees')).toBe(false);
    expect(matchesCompanySize('', 'All company sizes')).toBe(true);
  });
});
