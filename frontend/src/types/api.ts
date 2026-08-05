import type { Incident, IncidentStatus, Pole, PoleState, TicketEvent } from './schema';

export interface IncidentDetail extends Incident {
  poles: Array<Pole & { state: PoleState }>;
  events: TicketEvent[];
  still_dark_count?: number; // Added dynamically if verification_mismatch is returned
  verification_mismatch?: boolean;
}

export interface PatchIncidentStatusRequest {
  status: IncidentStatus;
  note?: string;
}
