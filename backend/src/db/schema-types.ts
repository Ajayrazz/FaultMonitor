export type TopologySource = 'recorded' | 'inferred' | 'unknown';
export type PoleStateReason = 'reported_dark' | 'reported_live' | 'heartbeat_timeout' | 'unknown_sensor_fault';
export type OutageStatus = 'active' | 'cancelled_unconfirmed';
export type FaultType = 'span' | 'dt' | 'feeder' | 'sensor_only';
export type TopologyBasis = 'recorded' | 'inferred' | 'dt_level_fallback';
export type IncidentStatus = 'detected' | 'acknowledged' | 'crew_assigned' | 'resolved_claimed' | 'verified' | 'closed';

export interface Feeder {
  feeder_id: string;
  substation_id: string;
}

export interface Transformer {
  dt_id: string;
  feeder_id: string;
  lat: number;
  lon: number;
  capacity_kva: number;
  households_served: number;
}

export interface Pole {
  pole_id: string;
  lat: number;
  lon: number;
  feeder_id: string;
  dt_id: string;
  seq_on_line: number | null;
  parent_pole_id: string | null;
  pole_type: string;
  ward: string;
  pincode: string | null;
  device_id: string | null;
  current_device_id: string | null;
  topology_source: TopologySource;
  fw_version: string | null;
}

export interface TelemetryRaw {
  id: number;
  device_id: string;
  pole_id: string;
  event: string;
  energized: boolean;
  device_ts: Date;
  received_ts: Date;
  seq: number;
  battery_mv: number;
  rssi: number;
  fw: string;
}

export interface PoleState {
  pole_id: string;
  dt_id: string;
  energized: boolean;
  last_seen_ts: Date;
  last_event: string;
  state_confidence: number;
  reason: PoleStateReason;
}

export interface ScheduledOutage {
  id: number;
  scope: string;
  target_id: string;
  start: Date;
  end: Date;
  reason: string;
  status: OutageStatus;
}

export interface Incident {
  id: number;
  fault_type: FaultType;
  boundary_pole_id: string | null;
  boundary_parent_pole_id: string | null;
  dt_id: string;
  feeder_id: string;
  lat: number;
  lon: number;
  pincode: string | null;
  affected_pole_count: number;
  confidence: number;
  topology_basis: TopologyBasis;
  status: IncidentStatus;
  detected_at: Date;
  resolved_claimed_at: Date | null;
  verified_at: Date | null;
  closed_at: Date | null;
  superseded_by_incident_id: number | null;
  boundary_candidate_pole_id: string | null;
  cached_summary?: string | null;
  cached_summary_source?: string | null;
}

export interface IncidentPole {
  incident_id: number;
  pole_id: string;
}

export interface TicketEvent {
  id: number;
  incident_id: number;
  event_type: string; // e.g. status_change, auto_verified
  actor: string; // e.g. system, user
  ts: Date;
  note?: string | null;
}

export type ComplaintStatus = 'open' | 'investigating' | 'resolved';

export interface Complaint {
  id: number;
  customer_name: string;
  phone: string;
  address_description: string;
  status: ComplaintStatus;
  created_at: Date;
}

export interface Operator {
  id: number;
  username: string;
  password_hash: string;
  created_at: Date;
}
