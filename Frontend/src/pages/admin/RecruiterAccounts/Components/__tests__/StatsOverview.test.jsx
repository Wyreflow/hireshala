import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import StatsOverview from '../StatsOverview';

describe('StatsOverview', () => {
  it('renders distinct titles and provided stats', () => {
    render(
      <StatsOverview
        stats={{ total: 42, createdToday: 3, createdThisMonth: 12, createdThisYear: 35 }}
      />
    );

    expect(screen.getByText('Total Recruiter Accounts')).toBeTruthy();
    expect(screen.getByText('Created Today')).toBeTruthy();
    expect(screen.getByText('Created This Month')).toBeTruthy();
    expect(screen.getByText('Created This Year')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('renders fallback default values when stats prop is omitted', () => {
    render(<StatsOverview />);
    expect(screen.getByText('Created Today')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
  });
});
