import { expect } from 'vitest';
import { screen } from '@testing-library/react';

export const expectEnquiryTextValues = (expectedValues) => {
  expectedValues.forEach(([testId, expectedText]) => {
    expect(screen.getByTestId(testId).textContent).toBe(expectedText);
  });
};
