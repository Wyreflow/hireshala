import { toDateOnly } from '../../../../utils/helper/adminMapperUtils';

/** Format a Date as YYYY-MM-DD in local time. */
export const formatDate = (d) => toDateOnly(d);

const ALL_LOCATIONS = 'All locations';
const ALL_COMPANY_SIZES = 'All company sizes';
const ANY_LAST_LOGIN = 'Any last login';

// Fields the free-text search box looks at.
const SEARCH_FIELDS = [
  'company',
  'name',
  'uniqueId',
  'email',
  'mobile',
  'location',
  'designation',
];

// Status tab -> test applied to the lower-cased status label.
const STATUS_MATCHERS = {
  'Incomplete profiles': (status) => status.includes('incomplete'),
  'Pending verification': (status) => status.includes('pending'),
  Verified: (status) => status.includes('verified') || status.includes('approved'),
  Rejected: (status) => status.includes('rejected'),
  Blacklist: (status) => status.includes('blacklist'),
};

export const matchesStatus = (recruiter, statusFilter) => {
  if (statusFilter === 'All' || !Object.hasOwn(STATUS_MATCHERS, statusFilter)) {
    return true;
  }
  return STATUS_MATCHERS[statusFilter]((recruiter.status || '').toLowerCase());
};

// Equality filter with an "all" sentinel (used for location).
const matchesChoice = (value, filter, allLabel) =>
  filter === allLabel || value === filter;

const normalizeSizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\bemployees?\b/g, '')
    .replace(/\s+/g, '')
    .trim();

const parseSizeRange = (norm) => {
  const rangeMatch = /^(\d+)-(\d+)$/.exec(norm);
  if (rangeMatch) {
    return { min: Number(rangeMatch[1]), max: Number(rangeMatch[2]) };
  }
  const plusMatch = /^(\d+)\+$/.exec(norm);
  if (plusMatch) {
    return { min: Number(plusMatch[1]), max: Infinity };
  }
  const singleMatch = /^(\d+)$/.exec(norm);
  if (singleMatch) {
    const n = Number(singleMatch[1]);
    return { min: n, max: n };
  }
  return null;
};

export const matchesCompanySize = (value, filter) => {
  if (!filter || filter === ALL_COMPANY_SIZES) return true;
  const normVal = normalizeSizeText(value);
  const normFilter = normalizeSizeText(filter);
  if (!normVal) return false;
  if (normVal === normFilter) return true;

  const valRange = parseSizeRange(normVal);
  const filterRange = parseSizeRange(normFilter);
  if (!valRange || !filterRange) return false;

  if (filterRange.max === Infinity) {
    return valRange.min >= filterRange.min;
  }
  return valRange.min === filterRange.min && valRange.max === filterRange.max;
};

/** Inclusive YYYY-MM-DD range on the account creation date. */
export const matchesCreationDate = (recruiter, startDate, endDate) => {
  const raw = recruiter.accountCreationDate || recruiter.createdAt || recruiter.joiningDate || '';
  if (!startDate && !endDate) return true;
  if (!raw) return false;

  const created = String(raw).slice(0, 10);
  const start = startDate ? String(startDate).slice(0, 10) : '';
  const end = endDate ? String(endDate).slice(0, 10) : '';

  if (start && created < start) return false;
  if (end && created > end) return false;
  return true;
};

/** Last login filter, evaluated against the real current date. */
export const matchesLastLogin = (recruiter, option, now = new Date()) => {
  if (option === ANY_LAST_LOGIN) return true;

  const login = recruiter.lastLogin || '';
  const today = formatDate(now);
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);

  const rules = {
    Today: () => login.startsWith(today),
    'This Week': () => login !== 'Never' && login.slice(0, 10) >= formatDate(weekAgo),
    'This Month': () => login.startsWith(today.slice(0, 7)),
    Never: () => login === 'Never',
  };

  return Object.hasOwn(rules, option) ? rules[option]() : true;
};

const normalizeRecruiterId = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');

export const matchesSearch = (recruiter, search) => {
  const query = String(search || '').trim().toLowerCase();
  if (!query) return true;

  const normalizedQuery = normalizeRecruiterId(query);
  return SEARCH_FIELDS.some((field) => {
    const value = recruiter[field];
    if (typeof value !== 'string') return false;
    if (value.toLowerCase().includes(query)) return true;
    if (field === 'uniqueId' && normalizedQuery) {
      return normalizeRecruiterId(value).includes(normalizedQuery);
    }
    return false;
  });
};

/**
 * Apply every Recruiter Accounts filter. A recruiter must satisfy all of them.
 */
export const filterRecruiters = (recruiters, filters, now = new Date()) => {
  const { statusFilter, locationFilter, sizeFilter, startDate, endDate, lastLoginFilter, search } =
    filters;

  return recruiters.filter(
    (recruiter) =>
      matchesStatus(recruiter, statusFilter) &&
      matchesChoice(recruiter.location, locationFilter, ALL_LOCATIONS) &&
      matchesCompanySize(recruiter.companySize, sizeFilter) &&
      matchesCreationDate(recruiter, startDate, endDate) &&
      matchesLastLogin(recruiter, lastLoginFilter, now) &&
      matchesSearch(recruiter, search)
  );
};
