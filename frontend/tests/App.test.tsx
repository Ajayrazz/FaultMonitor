import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import App from '../src/App';
import * as apiClient from '../src/api/client';

describe('App', () => {
  it('renders title and loading state initially', () => {
    vi.spyOn(apiClient, 'checkHealth').mockResolvedValue(new Promise(() => {})); // Never resolves to keep it in loading
    render(<App />);
    expect(screen.getByText('KSPDB Fault Localization Console')).toBeInTheDocument();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders health status after fetching', async () => {
    vi.spyOn(apiClient, 'checkHealth').mockResolvedValue({ status: 'ok', db: 'connected' });
    render(<App />);
    
    await waitFor(() => {
      expect(screen.getByText('connected')).toBeInTheDocument();
    });
    
    const badge = screen.getByTestId('health-badge');
    expect(badge).toHaveStyle({ background: '#4CAF50' });
  });
});
