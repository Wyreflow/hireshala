import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SearchFilterBar from '../SearchFilter';

describe('SearchFilterBar Component', () => {
  const defaultProps = {
    search: '',
    onSearchChange: vi.fn(),
    statusFilter: 'All',
    onStatusFilterChange: vi.fn(),
    statusCounts: { All: 10, Verified: 5 },
    locationFilter: 'All locations',
    onLocationFilterChange: vi.fn(),
    sizeFilter: 'All company sizes',
    onSizeFilterChange: vi.fn(),
    startDate: '',
    endDate: '',
    onDateRangeChange: vi.fn(),
    onDateRangeClear: vi.fn(),
    lastLoginFilter: 'Any last login',
    onLastLoginFilterChange: vi.fn(),
    onReset: vi.fn(),
    locations: ['Mumbai', 'Delhi', 'Bangalore'],
    companySizes: ['1–10 employees', '11–50 employees'],
  };

  it('renders correctly with title and controls', () => {
    render(<SearchFilterBar {...defaultProps} />);
    expect(screen.getByText('Recruiter Directory')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Search by company, recruiter name, recruiter ID/i)).toBeInTheDocument();
    expect(screen.getByText('Location')).toBeInTheDocument();
    expect(screen.getByText('Company Size')).toBeInTheDocument();
    expect(screen.getByText('Last Login')).toBeInTheDocument();
    expect(screen.getByText('Creation Date')).toBeInTheDocument();
  });

  it('renders status tabs with counts', () => {
    render(<SearchFilterBar {...defaultProps} />);
    expect(screen.getByRole('button', { name: /All\s*10/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verified\s*5/i })).toBeInTheDocument();
  });

  it('triggers onSearchChange when typing', () => {
    const onSearchChange = vi.fn();
    render(<SearchFilterBar {...defaultProps} onSearchChange={onSearchChange} />);
    const input = screen.getByPlaceholderText(/Search by company, recruiter name, recruiter ID/i);
    fireEvent.change(input, { target: { value: 'Google' } });
    expect(onSearchChange).toHaveBeenCalledWith('Google');
  });

  it('shows active filters and Clear All Filters when filters are active', () => {
    render(
      <SearchFilterBar
        {...defaultProps}
        search="Google"
        locationFilter="Mumbai"
      />
    );
    expect(screen.getByText('Clear All Filters')).toBeInTheDocument();
    expect(screen.getByText(/Search: “Google”/i)).toBeInTheDocument();
    expect(screen.getByText(/Location: Mumbai/i)).toBeInTheDocument();
  });
});
