import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RichTextContent, {
  OpportunityDetailSections,
} from '../RichTextContent';
import { normalizeResponsibilities } from '../richTextUtils';

describe('RichTextContent', () => {
  it('returns null for empty or nullish content', () => {
    const { container: c1 } = render(<RichTextContent content={null} />);
    const { container: c2 } = render(<RichTextContent content="" />);
    const { container: c3 } = render(<RichTextContent content={[]} />);

    expect(c1.firstChild).toBeNull();
    expect(c2.firstChild).toBeNull();
    expect(c3.firstChild).toBeNull();
  });

  it('renders HTML string content with formatted elements', () => {
    const { container } = render(
      <RichTextContent
        content="<h3>About</h3><p><strong>Role:</strong> Lead</p><ul><li>Item 1</li></ul>"
        className="custom-cls"
      />
    );

    expect(screen.getByText('About').tagName).toBe('H3');
    expect(screen.getByText('Item 1').tagName).toBe('LI');
    expect(container.firstChild.className).toContain('custom-cls');
  });

  it('renders HTML array content as formatted HTML', () => {
    render(<RichTextContent content={['<p>Line A</p>', '<p>Line B</p>']} />);

    expect(screen.getByText('Line A').tagName).toBe('P');
    expect(screen.getByText('Line B').tagName).toBe('P');
  });

  it('renders plain text string as paragraph', () => {
    render(<RichTextContent content="Plain summary text" />);

    const el = screen.getByText('Plain summary text');
    expect(el.tagName).toBe('P');
  });

  it('renders plain text array joined by newlines when asList is false', () => {
    const { container } = render(<RichTextContent content={['First line', 'Second line']} />);

    expect(container.querySelector('p').textContent).toBe('First line\nSecond line');
  });

  it('renders plain string with bullets when asList is true', () => {
    render(<RichTextContent content={'• First item\n- Second item\nThird item'} asList />);

    expect(screen.getByText('First item')).toBeTruthy();
    expect(screen.getByText('Second item')).toBeTruthy();
    expect(screen.getByText('Third item')).toBeTruthy();
  });

  it('renders plain array as bullet list with stable keys including duplicate items', () => {
    render(<RichTextContent content={['Build APIs', 'Build APIs', 42]} asList />);

    expect(screen.getAllByText('Build APIs')).toHaveLength(2);
    expect(screen.getByText('42')).toBeTruthy();
  });

  it('normalizes responsibilities for HTML, arrays, strings, and fallbacks', () => {
    expect(normalizeResponsibilities('<ul><li>One</li></ul>')).toEqual(['<ul><li>One</li></ul>']);
    expect(normalizeResponsibilities(['• A\n- B', 42])).toEqual(['A', 'B', 42]);
    expect(normalizeResponsibilities('* First\nSecond')).toEqual(['First', 'Second']);
    expect(normalizeResponsibilities(undefined, ['Fallback item'])).toEqual(['Fallback item']);
  });

  it('renders all OpportunityDetailSections including HTML and plain skills', () => {
    render(
      <OpportunityDetailSections
        about="<p>Role overview</p>"
        responsibilities={['<ul><li>Lead team</li></ul>']}
        whoCanApply="All graduates"
        skills="React, Node.js"
        perks="<p>Health insurance</p>"
        additionalInfo="Remote friendly"
      />
    );

    expect(screen.getByText('About the role')).toBeTruthy();
    expect(screen.getByText('Role overview').tagName).toBe('P');
    expect(screen.getByText('Lead team').tagName).toBe('LI');
    expect(screen.getByText('React, Node.js')).toBeTruthy();
    expect(screen.getByText('Health insurance').tagName).toBe('P');
    expect(screen.getByText('Remote friendly')).toBeTruthy();
  });
});
