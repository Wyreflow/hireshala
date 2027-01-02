import { describe, it, expect } from 'vitest';
import {
  convertExpiryDate,
  apiPermissionsToUi,
  uiPermissionsToApi,
  adaptSubAdminFromApi,
  adaptSubAdminToApi,
  adaptStatsFromApi,
  adaptRolesFromApi,
} from '../subAdminAdapter';
import { createEmptyPermissions } from '../subAdminModules';

describe('adaptSubAdminFromApi', () => {
  it('maps an active sub-admin with future expiryDate and preserves rawPermissions', () => {
    const apiItem = {
      id: 'sub-1',
      fullName: 'Rohan Sharma',
      email: 'rohan@example.com',
      role: { id: 'role-1', name: 'Manager' },
      isActive: true,
      expiryDate: '2099-12-31T00:00:00.000Z',
      createdAt: '2026-01-15T10:30:00.000Z',
      lastLogin: '2026-11-01T08:00:00.000Z',
      permissions: [
        { module: 'dashboard', actions: ['view', 'create', 'edit', 'delete'] },
        { module: 'audit-logs', actions: ['view', 'create'] },
      ],
    };

    const result = adaptSubAdminFromApi(apiItem);

    expect(result.id).toBe('sub-1');
    expect(result.name).toBe('Rohan Sharma');
    expect(result.email).toBe('rohan@example.com');
    expect(result.mobile).toBe('');
    expect(result.role).toBe('Manager');
    expect(result.roleId).toBe('role-1');
    expect(result.createdAt).toBe('2026-01-15');
    expect(result.date).toBe('2099-12-31');
    expect(result.isActive).toBe(true);
    expect(result.status).toBe('Active');
    expect(result.lastLogin).toBe('2026-11-01T08:00:00.000Z');
    expect(result.createdBy).toBeNull();
    expect(result.rawPermissions).toEqual([
      { module: 'dashboard', actions: ['view', 'create', 'edit', 'delete'] },
      { module: 'audit-logs', actions: ['view', 'create'] },
    ]);
    expect(result.permissions.dashboard).toEqual({
      page: true,
      view: true,
      edit: true,
    });
    expect(result.permissions.company_list).toEqual({
      page: false,
      view: false,
      edit: false,
    });
  });

  it('maps an inactive sub-admin with future expiryDate', () => {
    const result = adaptSubAdminFromApi({
      _id: 'sub-2',
      fullName: 'Anita Verma',
      email: 'anita@example.com',
      role: { _id: 'role-2', name: 'Viewer' },
      isActive: false,
      expiryDate: '2099-06-01',
      createdAt: 'Dec 15, 2026 UTC',
      permissions: [],
    });

    expect(result.id).toBe('sub-2');
    expect(result.roleId).toBe('role-2');
    expect(result.createdAt).toBe('2026-12-15');
    expect(result.date).toBe('2099-06-01');
    expect(result.isActive).toBe(false);
    expect(result.status).toBe('Inactive');
  });

  it('marks an account with a past expiryDate as Expired even when isActive is true', () => {
    const pastIsoResult = adaptSubAdminFromApi({
      id: 'sub-3',
      isActive: true,
      expiryDate: '2020-01-01T00:00:00.000Z',
    });
    const pastDateOnlyResult = adaptSubAdminFromApi({
      id: 'sub-4',
      isActive: false,
      expiryDate: '2020-05-10',
    });

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const todayLocalStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const todayEndOfDayIso = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    ).toISOString();

    const sameDayResult = adaptSubAdminFromApi({
      id: 'sub-4b',
      isActive: true,
      expiryDate: todayEndOfDayIso,
    });

    expect(pastIsoResult.isActive).toBe(true);
    expect(pastIsoResult.status).toBe('Expired');
    expect(pastIsoResult.date).toBe('2020-01-01');

    expect(pastDateOnlyResult.isActive).toBe(false);
    expect(pastDateOnlyResult.status).toBe('Expired');
    expect(pastDateOnlyResult.date).toBe('2020-05-10');

    expect(sameDayResult.status).toBe('Active');
    expect(sameDayResult.date).toBe(todayLocalStr);
  });

  it('handles null and invalid expiryDate values', () => {
    const nullExpiry = adaptSubAdminFromApi({
      id: 'sub-5',
      isActive: true,
      expiryDate: null,
      permissions: null,
    });
    const invalidExpiry = adaptSubAdminFromApi({
      id: 'sub-6',
      isActive: true,
      expiryDate: 'not-a-date',
    });

    expect(nullExpiry.date).toBe('');
    expect(nullExpiry.status).toBe('Active');
    expect(nullExpiry.rawPermissions).toEqual([]);
    expect(nullExpiry.permissions).toEqual(createEmptyPermissions());

    expect(invalidExpiry.date).toBe('');
    expect(invalidExpiry.status).toBe('Active');
  });
});

describe('apiPermissionsToUi and uiPermissionsToApi', () => {
  it('marks page true when only non-UI actions like create exist', () => {
    const ui = apiPermissionsToUi([
      { module: 'settings', actions: ['create'] },
      { module: 'unknown-module', actions: ['view'] },
    ]);

    expect(ui.settings).toEqual({ page: true, view: false, edit: false });
    expect(apiPermissionsToUi(null)).toEqual(createEmptyPermissions());
  });

  it('drops a module when every UI control is cleared, ignoring hidden actions', () => {
    const ui = createEmptyPermissions();
    expect(
      uiPermissionsToApi(ui, [{ module: 'settings', actions: ['create', 'delete'] }])
    ).toEqual([]);

    ui.settings = { page: true, view: false, edit: false };
    expect(
      uiPermissionsToApi(ui, [{ module: 'settings', actions: ['create', 'delete'] }])
    ).toEqual([{ module: 'settings', actions: ['create', 'delete'] }]);
  });

  it('emits a backend module only once even if raw permissions contain duplicates', () => {
    const ui = createEmptyPermissions();
    ui.dashboard = { page: true, view: true, edit: false };

    expect(
      uiPermissionsToApi(ui, [
        { module: 'dashboard', actions: ['view'] },
        { module: 'dashboard', actions: ['edit'] },
      ])
    ).toEqual([{ module: 'dashboard', actions: ['view'] }]);
  });

  it('omits unmapped frontend modules in create mode', () => {
    const ui = createEmptyPermissions();
    ui.dashboard = { page: true, view: true, edit: false };
    ui.not_a_real_module = { page: true, view: true, edit: true };

    expect(uiPermissionsToApi(ui)).toEqual([
      { module: 'dashboard', actions: ['view'] },
    ]);
  });
});

describe('adaptSubAdminToApi', () => {
  it('builds a create payload with password, trimmed strings, ISO expiryDate, and mapped permissions', () => {
    const permissions = createEmptyPermissions();
    permissions.dashboard = { page: true, view: true, edit: true };
    permissions.settings = { page: true, view: false, edit: false };
    permissions.company_list = { page: true, view: true, edit: true };

    const payload = adaptSubAdminToApi(
      {
        fullName: '  Priya Nair  ',
        email: '  priya@example.com  ',
        roleId: 'role-1',
        expiryDate: '2030-05-20',
        accountStatus: 'Active',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        permissions,
        rawPermissions: [
          { module: 'content-management', actions: ['view', 'delete'] },
        ],
      },
      'create'
    );

    expect(payload).toEqual({
      fullName: 'Priya Nair',
      email: 'priya@example.com',
      roleId: 'role-1',
      expiryDate: new Date(2030, 4, 20, 23, 59, 59, 999).toISOString(),
      isActive: true,
      canExportCsv: false,
      password: 'Password@123',
      confirmPassword: 'Password@123',
      permissions: [
        { module: 'dashboard', actions: ['view', 'edit'] },
        { module: 'industry-partner-management', actions: ['view', 'edit'] },
        { module: 'settings', actions: ['view'] },
      ],
    });
    expect(payload.rawPermissions).toBeUndefined();
  });

  it('in edit mode preserves create/delete and unmapped modules, removes unticked mapped module, and adds newly ticked module with view', () => {
    const permissions = createEmptyPermissions();
    // dashboard had ['view', 'create', 'edit', 'delete']; user keeps view, unticks edit
    permissions.dashboard = { page: true, view: true, edit: false };
    // user_management had ['view']; user unticks it completely -> should be removed
    permissions.user_management = { page: false, view: false, edit: false };
    // settings was not in rawPermissions; user ticks page only -> gets ['view']
    permissions.settings = { page: true, view: false, edit: false };

    const rawPermissions = [
      { module: 'dashboard', actions: ['view', 'create', 'edit', 'delete'] },
      { module: 'student-account-status', actions: ['view'] },
      { module: 'industry-partners', actions: ['view', 'create', 'delete'] },
    ];

    const payload = adaptSubAdminToApi(
      {
        fullName: 'Priya Nair',
        email: 'priya@example.com',
        roleId: 'role-2',
        expiryDate: '',
        accountStatus: 'Inactive',
        password: '',
        confirmPassword: '',
        permissions,
        rawPermissions,
      },
      'edit'
    );

    expect(payload).toEqual({
      fullName: 'Priya Nair',
      email: 'priya@example.com',
      roleId: 'role-2',
      expiryDate: null,
      isActive: false,
      canExportCsv: false,
      permissions: [
        { module: 'dashboard', actions: ['view', 'create', 'delete'] },
        // company_list was unticked in the UI, so its hidden create/delete
        // actions must not keep the module granted.
        { module: 'settings', actions: ['view'] },
      ],
    });
    expect('password' in payload).toBe(false);
    expect('confirmPassword' in payload).toBe(false);
  });

  it('includes password fields on edit only when a new password is provided', () => {
    const payload = adaptSubAdminToApi(
      {
        fullName: 'Priya Nair',
        email: 'priya@example.com',
        roleId: 'role-2',
        expiryDate: '2030-01-01',
        accountStatus: 'Active',
        password: 'NewPassword@123',
        confirmPassword: 'NewPassword@123',
        permissions: createEmptyPermissions(),
        rawPermissions: [],
      },
      'edit'
    );

    expect(payload.password).toBe('NewPassword@123');
    expect(payload.confirmPassword).toBe('NewPassword@123');
  });

  const buildCreateInput = (overrides = {}) => ({
    fullName: 'Test User',
    email: 'test@example.com',
    roleId: 'role-1',
    expiryDate: '2030-05-20',
    accountStatus: 'Active',
    permissions: { dashboard: { page: true, view: true, edit: false } },
    ...overrides,
  });

  it('accepts today local date and rejects past local date in create mode', () => {
    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayStr = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;

    const todayPayload = adaptSubAdminToApi(buildCreateInput({ expiryDate: todayStr }), 'create');
    expect(todayPayload.expiryDate).toBe(
      new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString()
    );

    expect(() =>
      adaptSubAdminToApi(buildCreateInput({ expiryDate: yesterdayStr }), 'create')
    ).toThrow('Expiry date cannot be earlier than the current date.');
  });

  it('throws validation Error on invalid expiryDate, rollover calendar date, and empty create permissions', () => {
    expect(() =>
      adaptSubAdminToApi(buildCreateInput({ expiryDate: 'not-a-date' }), 'create')
    ).toThrow('Invalid expiry date.');

    expect(() =>
      adaptSubAdminToApi(buildCreateInput({ expiryDate: '2026-02-30' }), 'create')
    ).toThrow('Invalid expiry date.');

    expect(() =>
      adaptSubAdminToApi(buildCreateInput({ permissions: createEmptyPermissions() }), 'create')
    ).toThrow('At least one module permission is required.');
  });

  it('convertExpiryDate converts YYYY-MM-DD to local end-of-day ISO and round-trips to local dateOnly', () => {
    const converted = convertExpiryDate('2030-05-20');
    expect(converted).toEqual({
      iso: new Date(2030, 4, 20, 23, 59, 59, 999).toISOString(),
      dateOnly: '2030-05-20',
      isExpired: false,
      valid: true,
    });
    expect(convertExpiryDate(converted.iso).dateOnly).toBe('2030-05-20');
    expect(convertExpiryDate('')).toEqual({
      iso: null,
      dateOnly: '',
      isExpired: false,
      valid: true,
    });
    expect(convertExpiryDate('bad-date').valid).toBe(false);
  });

  it('maps canExportCsv between API and form payloads', () => {
    expect(
      adaptSubAdminFromApi({ id: 's1', isActive: true, canExportCsv: true }).canExportCsv
    ).toBe(true);
    expect(
      adaptSubAdminFromApi({ id: 's2', isActive: true }).canExportCsv
    ).toBe(false);

    const payload = adaptSubAdminToApi(
      {
        fullName: 'Test User',
        email: 'test@example.com',
        roleId: 'role-1',
        expiryDate: '2030-05-20',
        accountStatus: 'Active',
        canExportCsv: true,
        permissions: { dashboard: { page: true, view: true, edit: false } },
      },
      'create'
    );
    expect(payload.canExportCsv).toBe(true);
  });
});

describe('adaptStatsFromApi', () => {
  it('prefers totalSubAdmins when provided and falls back to active + inactive', () => {
    expect(
      adaptStatsFromApi({
        totalSubAdmins: 12,
        activeSubAdmins: 7,
        inactiveSubAdmins: 3,
        totalRoles: 4,
        totalPermissionAssignments: 28,
      })
    ).toEqual({
      total: 12,
      active: 7,
      inactive: 3,
      totalRoles: 4,
      totalPermissionAssignments: 28,
    });

    expect(
      adaptStatsFromApi({
        activeSubAdmins: 7,
        inactiveSubAdmins: 3,
        totalRoles: 4,
        totalPermissionAssignments: 28,
      })
    ).toEqual({
      total: 10,
      active: 7,
      inactive: 3,
      totalRoles: 4,
      totalPermissionAssignments: 28,
    });
  });

  it('defaults missing or non-numeric stats to 0', () => {
    expect(adaptStatsFromApi({})).toEqual({
      total: 0,
      active: 0,
      inactive: 0,
      totalRoles: 0,
      totalPermissionAssignments: 0,
    });
    expect(adaptStatsFromApi(null)).toEqual({
      total: 0,
      active: 0,
      inactive: 0,
      totalRoles: 0,
      totalPermissionAssignments: 0,
    });
  });
});

describe('adaptRolesFromApi', () => {
  it('normalizes array shape and filters incomplete role entries', () => {
    expect(
      adaptRolesFromApi([
        { id: 'r1', name: 'Admin' },
        { _id: 'r2', name: 'Support' },
        { id: 'r3', name: '' },
        { name: 'MissingId' },
      ])
    ).toEqual([
      { id: 'r1', name: 'Admin' },
      { id: 'r2', name: 'Support' },
    ]);
  });

  it('normalizes { roles } object shape and handles invalid payloads', () => {
    expect(
      adaptRolesFromApi({
        roles: [
          { id: 'r10', name: 'Operations' },
          { _id: 'r11', name: 'Finance' },
        ],
      })
    ).toEqual([
      { id: 'r10', name: 'Operations' },
      { id: 'r11', name: 'Finance' },
    ]);

    expect(adaptRolesFromApi(null)).toEqual([]);
    expect(adaptRolesFromApi({})).toEqual([]);
  });

  it('keeps deselected pages unchecked on round-trip even when sibling pages remain granted', () => {
    const permissions = createEmptyPermissions();
    permissions.jobs_posted_list = { page: true, view: true, edit: true };
    permissions.under_review = { page: true, view: true, edit: false };
    permissions.premium_opportunity = { page: false, view: false, edit: false };
    permissions.recruiter_plan_management = { page: false, view: false, edit: false };
    permissions.managed_hiring_control = { page: true, view: true, edit: true };

    const rawPermissions = [
      { module: 'job-posted-list', actions: ['view', 'edit'] },
      { module: 'premium-opportunities', actions: ['view', 'edit'] },
      { module: 'under-review', actions: ['view'] },
      { module: 'recruiter-account-management', actions: ['view', 'edit'] },
      { module: 'recruiter-plan-management', actions: ['view'] },
    ];

    const saved = uiPermissionsToApi(permissions, rawPermissions);
    const reloaded = apiPermissionsToUi(saved);

    expect(reloaded.jobs_posted_list).toEqual({ page: true, view: true, edit: true });
    expect(reloaded.under_review).toEqual({ page: true, view: true, edit: false });
    expect(reloaded.premium_opportunity).toEqual({ page: false, view: false, edit: false });
    expect(reloaded.recruiter_plan_management).toEqual({ page: false, view: false, edit: false });
    expect(reloaded.managed_hiring_control).toEqual({ page: true, view: true, edit: true });
  });
});
