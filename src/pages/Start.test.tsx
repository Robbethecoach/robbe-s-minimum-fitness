import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const callFunction = vi.fn();
vi.mock('@/lib/functions', () => ({ callFunction: (...a: unknown[]) => callFunction(...a) }));

import Start from './Start';

const renderAt = (url = '/start') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Start />
    </MemoryRouter>,
  );

describe('Start (waitlist)', () => {
  beforeEach(() => callFunction.mockReset().mockResolvedValue({ ok: true }));

  it('asks for a goal before joining', () => {
    renderAt();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.be' } });
    fireEvent.click(screen.getByRole('button', { name: /join the waitlist/i }));
    expect(screen.getByText('Pick what you want most.')).toBeInTheDocument();
    expect(callFunction).not.toHaveBeenCalled();
  });

  it('joins with goal, opt-in and the ref from the link', async () => {
    renderAt('/start?ref=sarah');
    fireEvent.click(screen.getByRole('button', { name: 'Run better' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.be' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /join the waitlist/i }));
    await waitFor(() => expect(screen.getByText('Check your inbox')).toBeInTheDocument());
    expect(callFunction).toHaveBeenCalledWith('waitlist', expect.objectContaining({ email: 'a@b.be', goal: 'running', marketing: true, ref: 'sarah' }));
  });

  it('says so when the confirmation email is delayed', async () => {
    callFunction.mockResolvedValue({ ok: true, delayed: true });
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Get stronger' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.be' } });
    fireEvent.click(screen.getByRole('button', { name: /join the waitlist/i }));
    await waitFor(() => expect(screen.getByText(/can take up to a day/)).toBeInTheDocument());
  });

  it('does not say "on the list" to someone who left', async () => {
    callFunction.mockResolvedValue({ ok: true, left: true });
    renderAt('/start?confirm=abc');
    await waitFor(() => expect(screen.getByText("You've left the waitlist")).toBeInTheDocument());
  });

  it('confirms the spot from the email link', async () => {
    renderAt('/start?confirm=abc');
    await waitFor(() => expect(screen.getByText("You're on the list")).toBeInTheDocument());
    expect(callFunction).toHaveBeenCalledWith('waitlist', { action: 'confirm', token: 'abc' });
  });
});
