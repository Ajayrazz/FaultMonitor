import { TopologyBasis, FaultType, TopologySource } from '../db/schema-types';

export interface Boundary {
  fault_type: FaultType;
  boundary_pole_id: string | null;          // the first dark pole (or null if DT-level)
  boundary_parent_pole_id: string | null;   // the last live pole (or null if DT-level)
  boundary_candidate_pole_id: string | null;// the alternative boundary if device gap
  dt_id: string;
  feeder_id: string;
  topology_basis: TopologyBasis;
  affected_poles: string[];
  lastLiveHasDevice: boolean;
  firstDarkHasDevice: boolean;
}

export interface IncidentInput {
  fault_type: FaultType;
  boundary_pole_id: string | null;
  boundary_parent_pole_id: string | null;
  boundary_candidate_pole_id: string | null;
  dt_id: string;
  feeder_id: string;
  lat: number;
  lon: number;
  affected_pole_count: number;
  confidence: number;
  topology_basis: TopologyBasis;
  affected_poles: string[];
}
