import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConfidenceBadge } from '../src/components/ConfidenceBadge';
import { IncidentList } from '../src/components/IncidentList';
import { IncidentDetail } from '../src/components/IncidentDetail';
import { Incident } from '../src/types/schema';
import { IncidentDetail as IIncidentDetail } from '../src/types/api';

describe('UI Components', () => {
  describe('ConfidenceBadge', () => {
    it('renders High tier for >= 0.8', () => {
      render(<ConfidenceBadge confidence={0.9} />);
      expect(screen.getByText('High Confidence')).toBeDefined();
    });

    it('renders Medium tier for >= 0.4', () => {
      render(<ConfidenceBadge confidence={0.5} />);
      expect(screen.getByText('Medium Confidence')).toBeDefined();
    });

    it('renders Low tier for < 0.4', () => {
      render(<ConfidenceBadge confidence={0.2} />);
      expect(screen.getByText('Low Confidence')).toBeDefined();
    });
  });

  describe('IncidentList', () => {
    const mockIncidents: Incident[] = [
      { id: 1, fault_type: 'span', status: 'detected', confidence: 0.9, affected_pole_count: 5, detected_at: new Date() } as Incident,
      { id: 2, fault_type: 'dt', status: 'acknowledged', confidence: 0.5, affected_pole_count: 10, detected_at: new Date() } as Incident,
    ];

    it('renders the correct number of rows', () => {
      render(<IncidentList incidents={mockIncidents} selectedId={null} onSelect={() => {}} />);
      expect(screen.getByText('span Fault')).toBeDefined();
      expect(screen.getByText('dt Fault')).toBeDefined();
    });

    it('renders empty state when zero incidents', () => {
      render(<IncidentList incidents={[]} selectedId={null} onSelect={() => {}} />);
      expect(screen.getByText('All Clear')).toBeDefined();
    });
  });

  describe('IncidentDetail', () => {
    const baseIncident = {
      id: 1,
      fault_type: 'span',
      status: 'detected',
      confidence: 0.9,
      affected_pole_count: 5,
      detected_at: new Date(),
      lat: 12.0,
      lon: 77.0,
      poles: [],
      events: []
    } as IIncidentDetail;

    it('renders mismatch banner when verification_mismatch is true', () => {
      const inc = { ...baseIncident, verification_mismatch: true, still_dark_count: 3 };
      render(<IncidentDetail incident={inc} onUpdate={() => {}} />);
      expect(screen.getByText('Verification Mismatch')).toBeDefined();
      expect(screen.getByText(/3 poles remain unpowered/i)).toBeDefined();
    });

    it('does not render mismatch banner when verification_mismatch is false/undefined', () => {
      const inc = { ...baseIncident, verification_mismatch: false };
      render(<IncidentDetail incident={inc} onUpdate={() => {}} />);
      const banner = screen.queryByText('Verification Mismatch');
      expect(banner).toBeNull();
    });
  });
});
