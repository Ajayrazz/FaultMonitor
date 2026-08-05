exports.up = (pgm) => {
  // Create ENUMs
  pgm.createType('topology_source_enum', ['recorded', 'inferred', 'unknown']);
  pgm.createType('pole_state_reason_enum', ['reported_dark', 'reported_live', 'heartbeat_timeout', 'unknown_sensor_fault']);
  pgm.createType('outage_status_enum', ['active', 'cancelled_unconfirmed']);
  pgm.createType('fault_type_enum', ['span', 'dt', 'feeder', 'sensor_only']);
  pgm.createType('topology_basis_enum', ['recorded', 'inferred', 'dt_level_fallback']);
  pgm.createType('incident_status_enum', ['detected', 'acknowledged', 'crew_assigned', 'resolved_claimed', 'verified', 'closed']);

  // Feeders
  pgm.createTable('feeders', {
    feeder_id: { type: 'varchar(255)', primaryKey: true },
    substation_id: { type: 'varchar(255)', notNull: true }
  });

  // Transformers
  pgm.createTable('transformers', {
    dt_id: { type: 'varchar(255)', primaryKey: true },
    feeder_id: { type: 'varchar(255)', notNull: true, references: 'feeders', onDelete: 'RESTRICT' },
    lat: { type: 'double precision', notNull: true },
    lon: { type: 'double precision', notNull: true },
    capacity_kva: { type: 'integer', notNull: true },
    households_served: { type: 'integer', notNull: true }
  });

  // Poles
  pgm.createTable('poles', {
    pole_id: { type: 'varchar(255)', primaryKey: true },
    lat: { type: 'double precision', notNull: true },
    lon: { type: 'double precision', notNull: true },
    feeder_id: { type: 'varchar(255)', notNull: true, references: 'feeders', onDelete: 'RESTRICT' },
    dt_id: { type: 'varchar(255)', notNull: true, references: 'transformers', onDelete: 'RESTRICT' },
    seq_on_line: { type: 'integer' },
    parent_pole_id: { type: 'varchar(255)', references: 'poles', onDelete: 'RESTRICT' },
    pole_type: { type: 'varchar(255)', notNull: true },
    ward: { type: 'varchar(255)', notNull: true },
    pincode: { type: 'varchar(20)' },
    device_id: { type: 'varchar(255)' },
    current_device_id: { type: 'varchar(255)' },
    topology_source: { type: 'topology_source_enum', default: 'unknown', notNull: true }
  });

  pgm.createIndex('poles', 'dt_id');
  pgm.createIndex('poles', 'parent_pole_id');

  // Telemetry Raw
  pgm.createTable('telemetry_raw', {
    id: 'id', // serial primary key
    device_id: { type: 'varchar(255)', notNull: true },
    pole_id: { type: 'varchar(255)', notNull: true },
    event: { type: 'varchar(255)', notNull: true },
    energized: { type: 'boolean', notNull: true },
    device_ts: { type: 'timestamp', notNull: true },
    received_ts: { type: 'timestamp', notNull: true, default: pgm.func('now()') },
    seq: { type: 'integer', notNull: true },
    battery_mv: { type: 'integer', notNull: true },
    rssi: { type: 'integer', notNull: true },
    fw: { type: 'varchar(50)', notNull: true }
  });

  pgm.createIndex('telemetry_raw', ['device_id', 'seq']);
  pgm.createIndex('telemetry_raw', ['pole_id', 'device_ts']);

  // Pole State
  pgm.createTable('pole_state', {
    pole_id: { type: 'varchar(255)', primaryKey: true, references: 'poles', onDelete: 'CASCADE' },
    dt_id: { type: 'varchar(255)', notNull: true },
    energized: { type: 'boolean', notNull: true },
    last_seen_ts: { type: 'timestamp', notNull: true },
    last_event: { type: 'varchar(255)', notNull: true },
    state_confidence: { type: 'double precision', notNull: true },
    reason: { type: 'pole_state_reason_enum', notNull: true }
  });

  pgm.createIndex('pole_state', ['dt_id', 'energized']);

  // Scheduled Outages
  pgm.createTable('scheduled_outages', {
    id: 'id',
    scope: { type: 'varchar(255)', notNull: true },
    target_id: { type: 'varchar(255)', notNull: true },
    start: { type: 'timestamp', notNull: true },
    "end": { type: 'timestamp', notNull: true },
    reason: { type: 'text', notNull: true },
    status: { type: 'outage_status_enum', notNull: true }
  });

  // Incidents
  pgm.createTable('incidents', {
    id: 'id',
    fault_type: { type: 'fault_type_enum', notNull: true },
    boundary_pole_id: { type: 'varchar(255)', references: 'poles', onDelete: 'SET NULL' },
    boundary_parent_pole_id: { type: 'varchar(255)', references: 'poles', onDelete: 'SET NULL' },
    dt_id: { type: 'varchar(255)', notNull: true, references: 'transformers', onDelete: 'RESTRICT' },
    feeder_id: { type: 'varchar(255)', notNull: true, references: 'feeders', onDelete: 'RESTRICT' },
    lat: { type: 'double precision', notNull: true },
    lon: { type: 'double precision', notNull: true },
    pincode: { type: 'varchar(20)' },
    affected_pole_count: { type: 'integer', notNull: true },
    confidence: { type: 'double precision', notNull: true },
    topology_basis: { type: 'topology_basis_enum', notNull: true },
    status: { type: 'incident_status_enum', notNull: true },
    detected_at: { type: 'timestamp', notNull: true },
    resolved_claimed_at: { type: 'timestamp' },
    verified_at: { type: 'timestamp' },
    closed_at: { type: 'timestamp' }
  });

  // Incident Poles
  pgm.createTable('incident_poles', {
    incident_id: { type: 'integer', notNull: true, references: 'incidents', onDelete: 'CASCADE' },
    pole_id: { type: 'varchar(255)', notNull: true, references: 'poles', onDelete: 'CASCADE' },
  }, {
    constraints: {
      primaryKey: ['incident_id', 'pole_id']
    }
  });

  // Ticket Events
  pgm.createTable('ticket_events', {
    id: 'id',
    incident_id: { type: 'integer', notNull: true, references: 'incidents', onDelete: 'CASCADE' },
    event_type: { type: 'varchar(255)', notNull: true },
    actor: { type: 'varchar(255)', notNull: true },
    ts: { type: 'timestamp', notNull: true, default: pgm.func('now()') },
    note: { type: 'text' }
  });
};

exports.down = (pgm) => {
  pgm.dropTable('ticket_events');
  pgm.dropTable('incident_poles');
  pgm.dropTable('incidents');
  pgm.dropTable('scheduled_outages');
  pgm.dropTable('pole_state');
  pgm.dropTable('telemetry_raw');
  pgm.dropTable('poles');
  pgm.dropTable('transformers');
  pgm.dropTable('feeders');
  
  pgm.dropType('incident_status_enum');
  pgm.dropType('topology_basis_enum');
  pgm.dropType('fault_type_enum');
  pgm.dropType('outage_status_enum');
  pgm.dropType('pole_state_reason_enum');
  pgm.dropType('topology_source_enum');
};
