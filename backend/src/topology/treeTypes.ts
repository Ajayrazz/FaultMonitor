import { TopologySource } from '../db/schema-types';

export interface DtNode {
  pole_id: string; // The root node will represent the DT itself
  children: DtNode[];
  topology_source: TopologySource;
}

export interface DtTree {
  dt_id: string;
  root: DtNode; 
}
