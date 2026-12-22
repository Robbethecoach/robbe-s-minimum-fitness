import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/integrations/supabase/client', () => {
  const chain = { select: () => chain, order: () => Promise.resolve({ data: [], error: null }) };
  return { supabase: { from: () => chain } };
});

import FeedLibrary from './FeedLibrary';

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <FeedLibrary />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('Feed · exercise library', () => {
  it('fills the standard dose from the tags until Robbe types his own', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Add an exercise' })).toBeInTheDocument();
    const dose = screen.getByLabelText('Default') as HTMLInputElement;
    expect(dose.value).toBe('3 × 6–8');

    fireEvent.click(screen.getByRole('button', { name: 'Power' }));
    expect(dose.value).toBe('3 × 3–5');

    fireEvent.change(dose, { target: { value: '4 × 3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mobility' }));
    expect(dose.value).toBe('4 × 3');
  });

  it('only asks for a pattern on main strength lifts, and shows the member preview', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Squat' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accessory' }));
    expect(screen.queryByRole('button', { name: 'Squat' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Split squat' } });
    expect(screen.getByText('Split squat')).toBeInTheDocument();
    expect(screen.getByText(/Lower body strength · accessory/)).toBeInTheDocument();
  });

  it('shows the progressive overload line and the machine version in the preview', () => {
    renderPage();
    const [reps, weight] = [screen.getByRole('button', { name: /^(\d\. )?Reps$/, pressed: false }), screen.getByRole('button', { name: 'Weight' })];
    fireEvent.click(reps);
    fireEvent.click(weight);
    fireEvent.change(screen.getByLabelText('Progressive overload remark'), { target: { value: 'Reach 3 × 10 first.' } });
    expect(screen.getByText('More reps, then more weight. Reach 3 × 10 first.')).toBeInTheDocument();

    expect(screen.queryByLabelText('Or a new machine')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Machine version' }));
    fireEvent.change(screen.getByLabelText('Or a new machine'), { target: { value: 'Hack squat' } });
    expect(screen.getByText('Machine version: Hack squat')).toBeInTheDocument();
  });
});
