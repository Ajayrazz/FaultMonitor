import { Incident } from '../db/schema-types';

export function generateTemplatedSummary(incident: Incident): string {
  const confidenceLevel = incident.confidence >= 0.8 ? 'High' : incident.confidence >= 0.4 ? 'Medium' : 'Low';
  
  let target = '';
  if (incident.fault_type === 'span' && incident.boundary_pole_id) {
    target = `near pole ${incident.boundary_pole_id}`;
    if (incident.boundary_parent_pole_id) {
      target += ` and ${incident.boundary_parent_pole_id}`;
    }
  } else if (incident.fault_type === 'dt') {
    target = `at distribution transformer ${incident.dt_id}`;
  } else if (incident.fault_type === 'feeder') {
    target = `at feeder ${incident.feeder_id}`;
  }

  const pincodeInfo = incident.pincode ? ` in pincode ${incident.pincode}` : '';
  const topologyInfo = incident.topology_basis === 'inferred' ? 'inferred topology' : 'recorded topology';

  return `${capitalize(incident.fault_type)} fault ${target}. ${incident.affected_pole_count} poles affected${pincodeInfo}. ${confidenceLevel} confidence — ${topologyInfo}.`;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
