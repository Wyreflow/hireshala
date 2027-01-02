// import { render, screen } from '@testing-library/react';
// import { MemoryRouter } from 'react-router-dom';
// import ProfileCompletionCard from './ProfileCompletionCard';

// test('shows completed state at 100%', () => {
//   render(
//     <MemoryRouter>
//       <ProfileCompletionCard percentage={100} dashboardData={{}} />
//     </MemoryRouter>
//   );
//   expect(screen.getByText(/profile completed/i)).toBeInTheDocument();
//   expect(screen.getByText(/view profile/i)).toBeInTheDocument();
// });

// test('shows incomplete state below 100%', () => {
//   render(
//     <MemoryRouter>
//       <ProfileCompletionCard percentage={40} dashboardData={{}} />
//     </MemoryRouter>
//   );
//   // assert whatever text/button appears when incomplete
// });

// test('renders with real dashboardData', () => {
//   render(
//     <MemoryRouter>
//       <ProfileCompletionCard
//         percentage={70}
//         dashboardData={{ /* fill the fields the component reads */ }}
//       />
//     </MemoryRouter>
//   );
// });

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, beforeEach, test, expect, vi } from 'vitest';
import ProfileCompletionCard from './ProfileCompletionCard';
import { getCandidateDashboard } from '../../../../services/candidate/candidateServices';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../../../../services/candidate/candidateServices', () => ({
  getCandidateDashboard: vi.fn(),
}));

const STATE = { state: { from: '/student/dashboard' } };

const renderCard = (props = {}) =>
  render(
    <MemoryRouter>
      <ProfileCompletionCard percentage={0} dashboardData={{}} {...props} />
    </MemoryRouter>
  );

const renderWithData = (data, props = {}) => {
  const ui = (d) => (
    <MemoryRouter>
      <ProfileCompletionCard percentage={0} dashboardData={d} {...props} />
    </MemoryRouter>
  );
  const utils = render(ui({}));
  utils.rerender(ui(data));
  return utils;
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('ProfileCompletionCard - props', () => {
  test('100%: shows completed state and View Profile navigates', async () => {
    renderCard({ percentage: 100 });
    expect(screen.getByText('Profile Completed!')).toBeInTheDocument();
    expect(screen.getByText(/100% complete/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /view profile/i }));
    expect(localStorage.getItem('profileCompletedAt')).not.toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('/student/profile');
  });

  test('0%: shows default title, description and Update Now goes to first incomplete', async () => {
    renderCard({ percentage: 0 });
    expect(screen.getByText('Complete your profile')).toBeInTheDocument();
    expect(
      screen.getByText(/Personal Information, Academic Details, Work Experience, Career Preferences, Resume Link/)
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /update now/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/personal-info', STATE);
  });

  test('40%: shows percentage title', () => {
    renderCard({ percentage: 40 });
    expect(screen.getByText('Your profile is 40% complete')).toBeInTheDocument();
  });

  test('each default badge navigates to its route', async () => {
    renderCard({ percentage: 40 });
    const routes = [
      [/personal information/i, '/personal-info'],
      [/academic details/i, '/academic-credentials'],
      [/work experience/i, '/work-experience'],
      [/career preferences/i, '/career-preferences'],
      [/resume link/i, '/resume-upload'],
    ];
    for (const [name, route] of routes) {
      await userEvent.click(screen.getByRole('button', { name }));
      expect(mockNavigate).toHaveBeenLastCalledWith(route, STATE);
    }
  });

  test('rerender with new percentage updates the card', () => {
    const { rerender } = renderCard({ percentage: 20 });
    expect(screen.getByText('Your profile is 20% complete')).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <ProfileCompletionCard percentage={100} dashboardData={{}} />
      </MemoryRouter>
    );
    expect(screen.getByText('Profile Completed!')).toBeInTheDocument();
  });

  test('rerender with new dashboardData applies it', () => {
    const { rerender } = renderCard({ percentage: 10 });
    rerender(
      <MemoryRouter>
        <ProfileCompletionCard percentage={10} dashboardData={{ profileCompleted: true }} />
      </MemoryRouter>
    );
    expect(screen.getByText('Profile Completed!')).toBeInTheDocument();
  });
});

describe('ProfileCompletionCard - dashboardData shapes', () => {
  test('sections object (completed + incomplete)', async () => {
    renderWithData({
      profileCompletionPercentage: 60,
      sections: {
        completed: ['personal', 'education'],
        incomplete: ['resume', 'work_experience'],
      },
    });
    expect(screen.getByText('Your profile is 50% complete')).toBeInTheDocument();
    expect(screen.getByText(/Resume Link, Work Experience/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Personal Information' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /update now/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/resume-upload', STATE);
  });

  test('sections object with nothing in it keeps default badges', async () => {
    renderWithData({
      profileCompletionPercentage: 50,
      sections: { completed: [], incomplete: [] },
    });
    expect(
      screen.getByText(/Complete your profile to unlock personalized/i)
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /update now/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/personal-info', STATE);
  });

  test('badges array', async () => {
    renderWithData({
      completionPercentage: 50,
      badges: [
        { name: 'cv', completed: true },
        { label: 'preferences', completed: false },
        { key: 'skills', completed: false },
      ],
    });
    expect(screen.getByRole('button', { name: 'Resume Link' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skills' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Skills' }));
    expect(mockNavigate).toHaveBeenLastCalledWith('/student/profile', STATE);

    await userEvent.click(screen.getByRole('button', { name: /update now/i }));
    expect(mockNavigate).toHaveBeenLastCalledWith('/career-preferences', STATE);
  });

  test('sections array (objects and plain strings)', () => {
    renderWithData({
      percentage: 30,
      sections: [
        { name: 'academics', completed: true },
        { key: 'experience', label: 'experience', completed: false },
        'resume',
      ],
    });
    expect(screen.getByText('Your profile is 33% complete')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Academic Details' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Work Experience' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume Link' })).toBeInTheDocument();
  });

  test('profileCompleted flag true marks everything complete', () => {
    renderWithData({ profileCompleted: true });
    expect(screen.getByText('Profile Completed!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view profile/i })).toBeInTheDocument();
  });

  test('percentage >= 100 in data without profileCompleted flag', () => {
    renderWithData({ completionPercentage: 100 });
    expect(screen.getByText('Profile Completed!')).toBeInTheDocument();
  });
});

describe('ProfileCompletionCard - fetching data', () => {
  test('fetches when dashboardData is not passed (result.data.data)', async () => {
    getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 80 } },
    });
    render(
      <MemoryRouter>
        <ProfileCompletionCard />
      </MemoryRouter>
    );
    expect(await screen.findByText('Your profile is 80% complete')).toBeInTheDocument();
  });

  test('fetch falls back to result.data', async () => {
    getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompletionPercentage: 70 },
    });
    render(
      <MemoryRouter>
        <ProfileCompletionCard />
      </MemoryRouter>
    );
    expect(await screen.findByText('Your profile is 70% complete')).toBeInTheDocument();
  });

  test('fetch with success false changes nothing', async () => {
    getCandidateDashboard.mockResolvedValue({ success: false });
    render(
      <MemoryRouter>
        <ProfileCompletionCard />
      </MemoryRouter>
    );
    await waitFor(() => expect(getCandidateDashboard).toHaveBeenCalled());
    expect(screen.getByText('Complete your profile')).toBeInTheDocument();
  });

  test('fetch error is logged and does not crash', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getCandidateDashboard.mockRejectedValue(new Error('fail'));
    render(
      <MemoryRouter>
        <ProfileCompletionCard />
      </MemoryRouter>
    );
    await waitFor(() => expect(spy).toHaveBeenCalled());
    spy.mockRestore();
  });
});
describe("ProfileCompletionCard - 100% close button & monthly update reminder", () => {
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  test("shows red close button at 100% and hides card when clicked", async () => {
    renderCard({ percentage: 100 });

    const closeBtn = screen.getByRole("button", { name: /close profile completion card/i });
    expect(closeBtn).toBeInTheDocument();

    await userEvent.click(closeBtn);
    expect(screen.queryByText("Profile Completed!")).not.toBeInTheDocument();
    expect(localStorage.getItem("profileCardDismissedAt")).not.toBeNull();
  });
test("reappears after 30 days with Update Profile button", async () => {
const pastTimestamp = String(Date.now() - THIRTY_DAYS_MS - 5000);
localStorage.setItem("profileCompletedAt", pastTimestamp);
localStorage.setItem("profileCardDismissedAt", pastTimestamp);
renderCard({ percentage: 100 });
expect(screen.getByText("Profile Completed!")).toBeInTheDocument();
const updateProfileBtn = screen.getByRole("button", { name: /update profile/i });
expect(updateProfileBtn).toBeInTheDocument();
    await userEvent.click(updateProfileBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/student/profile");
  });

  test("stays hidden across remount/loading state within 30 days after clicking close", async () => {
    const { unmount } = renderCard({ percentage: 100 });

    const closeBtn = screen.getByRole("button", { name: /close profile completion card/i });
    await userEvent.click(closeBtn);
    expect(screen.queryByText("Profile Completed!")).not.toBeInTheDocument();

    unmount();

    // Simulate page refresh / revisit: mounts with 0/null while loading, then resolves to 100%
    const { rerender } = render(
      <MemoryRouter>
        <ProfileCompletionCard percentage={0} dashboardData={null} />
      </MemoryRouter>
    );
    expect(screen.queryByText("Complete your profile")).not.toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <ProfileCompletionCard percentage={100} dashboardData={{ profileCompleted: true }} />
      </MemoryRouter>
    );

    expect(screen.queryByText("Profile Completed!")).not.toBeInTheDocument();
    expect(localStorage.getItem("profileCardDismissedAt")).not.toBeNull();
  });

  test("displays mobile section completion summary and toggles expandable details", async () => {
    renderWithData({
      sections: {
        completed: ["personal", "education"],
        incomplete: ["work_experience", "preferences", "resume"],
      },
    });

    expect(screen.getByText("2 of 5 sections completed")).toBeInTheDocument();

    const toggleBtn = screen.getByRole("button", { name: /view details/i });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(toggleBtn);
    const hideBtn = screen.getByRole("button", { name: /hide details/i });
    expect(hideBtn).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("profile-mobile-details")).toHaveClass("flex");
  });
});