import { describe, it, expect } from 'vitest';
import { buildOpportunityCsvHeaders, buildOpportunityTableColumns, exportOpportunityCsv, formatHrId, formatOpenings, lookup, pad, resolveAdminRecruiterId, resolveRecruiterDisplay, toDateOnly } from '../adminMapperUtils';

describe('pad', () => {
  it('left-pads single digits with a zero', () => {
    expect(pad(5)).toBe('05');
    expect(pad(12)).toBe('12');
  });
});

describe('toDateOnly', () => {
  it('formats a date as YYYY-MM-DD in local time', () => {
    expect(toDateOnly(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(toDateOnly(new Date(2026, 10, 20))).toBe('2026-11-20');
  });

  it('accepts ISO strings', () => {
    expect(toDateOnly('2026-11-18T10:00:00.000Z')).toMatch(/^2026-11-1[789]$/);
  });

  it('returns an empty string for missing or invalid values', () => {
    expect(toDateOnly(undefined)).toBe('');
    expect(toDateOnly(null)).toBe('');
    expect(toDateOnly('')).toBe('');
    expect(toDateOnly('not-a-date')).toBe('');
  });
});

describe('lookup', () => {
  const map = { live: 'PUBLISHED' };

  it('returns the value for an own key', () => {
    expect(lookup(map, 'live')).toBe('PUBLISHED');
  });

  it('returns null for a missing key', () => {
    expect(lookup(map, 'missing')).toBeNull();
  });

  it('never matches inherited keys', () => {
    expect(lookup(map, 'constructor')).toBeNull();
    expect(lookup(map, '__proto__')).toBeNull();
    expect(lookup(map, 'toString')).toBeNull();
  });
});

describe('formatOpenings', () => {
  it('prefers openings, falls back to numberOfOpenings, preserves 0, and defaults to hyphen', () => {
    expect(formatOpenings({ openings: 4, numberOfOpenings: 9 })).toBe(4);
    expect(formatOpenings({ openings: 0, numberOfOpenings: 9 })).toBe(0);
    expect(formatOpenings({ openings: null, numberOfOpenings: 7 })).toBe(7);
    expect(formatOpenings({ openings: null })).toBe('-');
    expect(formatOpenings(null)).toBe('-');
  });
});

describe('buildOpportunityCsvHeaders', () => {
  it('includes NO. OF OPENINGS between compensation and WORK MODE for jobs and internships', () => {
    const jobHeaders = buildOpportunityCsvHeaders({
      profileHeader: 'JOB PROFILE',
      compensationHeader: 'PACKAGE',
    });
    expect(jobHeaders.slice(8, 13)).toEqual([
      'PACKAGE',
      'NO. OF OPENINGS',
      'WORK MODE',
      'LOCATION',
      'DATE POSTED',
    ]);

    const internshipHeaders = buildOpportunityCsvHeaders({
      profileHeader: 'INTERNSHIP PROFILE',
      compensationHeader: 'STIPEND',
      includePostType: true,
    });
    expect(internshipHeaders.slice(8, 14)).toEqual([
      'STIPEND',
      'NO. OF OPENINGS',
      'WORK MODE',
      'LOCATION',
      'POST TYPE',
      'DATE POSTED',
    ]);
  });
});

describe('buildOpportunityTableColumns', () => {
  it('places No. of Openings between compensation and Work Mode for jobs and internships', () => {
    const jobCols = buildOpportunityTableColumns({
      profileLabel: 'Job Profile',
      includeJobId: true,
      compensationLabel: 'Package',
    });
    expect(jobCols.map((c) => c.label)).toContain('Job ID');
    expect(jobCols.map((c) => c.label)).not.toContain('Post Type');
    expect(jobCols.slice(8, 11).map((c) => c.label)).toEqual([
      'Package',
      'No. of Openings',
      'Work Mode',
    ]);

    const internshipCols = buildOpportunityTableColumns({
      profileLabel: 'Internship Profile',
      idLabel: 'Internship ID',
      compensationLabel: 'Stipend',
      includePostType: true,
    });
    expect(internshipCols.map((c) => c.label)).not.toContain('Job ID');
    expect(internshipCols.map((c) => c.label)).toContain('Internship ID');
    expect(internshipCols.slice(0, 3).map((c) => c.label)).toEqual([
      'S.No',
      'Internship Profile',
      'Internship ID',
    ]);
    expect(internshipCols.map((c) => c.label)).toContain('Post Type');
    expect(internshipCols.slice(8, 11).map((c) => c.label)).toEqual([
      'Stipend',
      'No. of Openings',
      'Work Mode',
    ]);

    const withoutIdCols = buildOpportunityTableColumns({
      profileLabel: 'Internship Profile',
      compensationLabel: 'Stipend',
    });
    expect(withoutIdCols.map((c) => c.label)).not.toContain('Job ID');
    expect(withoutIdCols.map((c) => c.label)).not.toContain('Internship ID');
  });
});

describe('exportOpportunityCsv', () => {
  it('shows an error toast when no records match', () => {
    const toast = Object.assign(() => {}, { error: (msg) => { toast.err = msg; }, success: () => {} });
    let called = false;
    exportOpportunityCsv({
      records: [],
      emptyMessage: 'Nothing to export',
      headers: ['A'],
      mapRow: () => [],
      filePrefix: 'items',
      recordLabel: 'item',
      toast,
      exportToCsv: () => { called = true; },
    });
    expect(toast.err).toBe('Nothing to export');
    expect(called).toBe(false);
  });

  it('notifies for all records on date-range export without bounds and appends date range when provided', () => {
    const msgs = [];
    const toast = Object.assign((m) => msgs.push(m), {
      error: () => {},
      success: (m) => msgs.push(m),
    });
    const exports = [];
    const exportToCsv = (name, headers, rows) => exports.push({ name, headers, rows });

    exportOpportunityCsv({
      records: [{ id: 1 }],
      emptyMessage: 'Empty',
      isDateRangeOnly: true,
      startDate: '',
      endDate: '',
      headers: ['ID'],
      mapRow: (r) => [r.id],
      filePrefix: 'jobs',
      recordLabel: 'job',
      toast,
      exportToCsv,
    });
    expect(msgs[0]).toMatch(/Exporting all records/);
    expect(exports[0]).toEqual({ name: 'jobs', headers: ['ID'], rows: [[1]] });

    exportOpportunityCsv({
      records: [{ id: 2 }],
      emptyMessage: 'Empty',
      isDateRangeOnly: true,
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      headers: ['ID'],
      mapRow: (r) => [r.id],
      filePrefix: 'jobs',
      recordLabel: 'job',
      toast,
      exportToCsv,
    });
    expect(exports[1].name).toBe('jobs_2026-01-01_to_2026-01-31');
    expect(msgs[2]).toBe('Exported 1 job(s) successfully');
  });
});

describe('resolveRecruiterDisplay', () => {
  it('returns existing recruiterID or recruiter.id when present', () => {
    expect(resolveRecruiterDisplay({ recruiterID: 'HSR99' }, 1)).toBe('HSR99');
    expect(resolveRecruiterDisplay({ recruiter: { id: 'R42' } }, 1)).toBe('R42');
  });

  it('returns hyphen when recruiter ID is missing and formats managed vs standard IDs when present', () => {
    expect(resolveRecruiterDisplay({ isManaged: true }, 3)).toBe('-');
    expect(resolveRecruiterDisplay({ recruiterRole: 'Managed Hiring' }, 4, { checkRole: true })).toBe('-');
    expect(resolveRecruiterDisplay({ recruiter: { role: 'Managed Recruiter' } }, 5, { checkRole: true })).toBe('-');
    expect(resolveRecruiterDisplay({}, 2, { checkRole: true })).toBe('-');
  });

  it('never uses employeeId as recruiter ID', () => {
    expect(resolveRecruiterDisplay({ recruiterId: 'HSR439011', employeeId: 'EMP-10' })).toBe('HSR439011');
    expect(resolveRecruiterDisplay({ employeeId: 'EMP-10' })).toBe('-');
  });

  it('matches Recruiter Accounts field precedence and formatting (HSR/HSMR, never Mongo ObjectId)', () => {
    expect(resolveRecruiterDisplay({ recruiterCode: 'HSR7001', recruiterId: 'HSR7002' })).toBe('HSR7001');
    expect(resolveRecruiterDisplay({ uniqueId: 'HSMR7003', isManaged: true })).toBe('HSMR7003');
    expect(resolveRecruiterDisplay({ id: '65f1234567890abcde001090' })).toBe('-');
    expect(resolveRecruiterDisplay({ recruiter: { _id: '65f1234567890abcde001090' } })).toBe('-');
    expect(resolveRecruiterDisplay({ recruiterId: 'HSR7002', employeeId: 'EMP-10', idNumber: 'AADHAAR-1' })).toBe('HSR7002');
    expect(
      resolveRecruiterDisplay({
        uniqueId: 'HSPJ21',
        recruiterID: '65f1234567890abcde001090',
        recruiterUniqueId: 'HSR39A5C9',
      })
    ).toBe('HSR39A5C9');
    expect(
      resolveRecruiterDisplay({
        uniqueId: 'HSPJ21',
        recruiterID: '65f1234567890abcde001090',
      })
    ).toBe('HSR001090');
    expect(
      resolveRecruiterDisplay({
        isManaged: true,
        recruiterUniqueId: 'HSR39A5C9',
        managedHiringHrId: 'HR-0001',
      })
    ).toBe('HR-0001');
  });
});

describe('formatHrId', () => {
  it('normalizes HR IDs to the shared HR-#### format', () => {
    expect(formatHrId('HR-1090')).toBe('HR-1090');
    expect(formatHrId('hr 101')).toBe('HR-0101');
    expect(formatHrId('HSMR-123')).toBe('HR-0123');
    expect(formatHrId('65f1234567890abcde001090')).toBe('HR-1090');
    expect(formatHrId('EMS230')).toBe('EMS230');
  });

  it('returns the fallback for missing IDs', () => {
    expect(formatHrId('', { fallback: '-' })).toBe('-');
  });
});

describe('resolveAdminRecruiterId', () => {
  it('uses HR formatting for managed records and standard formatting for others', () => {
    expect(resolveAdminRecruiterId({ recruiterId: 'HR-101' }, { managed: true })).toBe('HR-0101');
    expect(resolveAdminRecruiterId({ recruiterId: '65f1234567890abcde00abcd' }, { managed: false })).toBe('HSR00ABCD');
  });

  it('reads real backend recruiter identifiers and never falls back to employeeId', () => {
    expect(resolveAdminRecruiterId({ recruiterId: 'EMS230' }, { managed: true })).toBe('EMS230');
    expect(resolveAdminRecruiterId({ managedHiringHrId: 'HR-55', employeeId: 'EMP-10' }, { managed: true })).toBe('HR-0055');
    expect(resolveAdminRecruiterId({ recruiterId: 'HSR439011', employeeId: 'EMP-10' }, { managed: false })).toBe('HSR439011');
    expect(resolveAdminRecruiterId({ employeeId: 'EMP-10' }, { managed: true, fallback: '-' })).toBe('-');
    expect(resolveAdminRecruiterId({}, { managed: true, fallback: '-' })).toBe('-');
  });
});
