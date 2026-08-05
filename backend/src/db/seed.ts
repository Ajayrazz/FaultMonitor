import { logger } from './connection';
import bcrypt from 'bcrypt';
import pool from './connection';
import { generateNetwork } from '../seed/generateNetwork';
import { Feeder, Transformer, Pole, PoleState } from './schema-types';

const SEED = 42; // Fixed seed for reproducibility

async function bulkInsertFeeders(feeders: Feeder[]) {
  if (feeders.length === 0) return;
  const values: unknown[] = [];
  const placeholders = feeders.map((f, i) => {
    values.push(f.feeder_id, f.substation_id);
    return `($${i * 2 + 1}, $${i * 2 + 2})`;
  });
  
  await pool.query(
    `INSERT INTO feeders (feeder_id, substation_id) VALUES ${placeholders.join(', ')}`,
    values
  );
}

async function bulkInsertTransformers(dts: Transformer[]) {
  if (dts.length === 0) return;
  
  // Chunking to avoid parameter limits (Postgres max 65535 parameters)
  const chunkSize = 1000;
  for (let i = 0; i < dts.length; i += chunkSize) {
    const chunk = dts.slice(i, i + chunkSize);
    const values: unknown[] = [];
    const placeholders = chunk.map((dt, idx) => {
      values.push(dt.dt_id, dt.feeder_id, dt.lat, dt.lon, dt.capacity_kva, dt.households_served);
      const base = idx * 6;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6})`;
    });
    
    await pool.query(
      `INSERT INTO transformers (dt_id, feeder_id, lat, lon, capacity_kva, households_served) VALUES ${placeholders.join(', ')}`,
      values
    );
  }
}

async function bulkInsertPoles(poles: Pole[]) {
  if (poles.length === 0) return;
  
  const chunkSize = 1000;
  for (let i = 0; i < poles.length; i += chunkSize) {
    const chunk = poles.slice(i, i + chunkSize);
    const values: unknown[] = [];
    const placeholders = chunk.map((p, idx) => {
      values.push(
        p.pole_id, p.lat, p.lon, p.feeder_id, p.dt_id, 
        p.seq_on_line, p.parent_pole_id, p.pole_type, p.ward, 
        p.pincode, p.device_id, p.current_device_id, p.topology_source,
        p.fw_version
      );
      const base = idx * 14;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13}, $${base + 14})`;
    });
    
    await pool.query(
      `INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, seq_on_line, parent_pole_id, pole_type, ward, pincode, device_id, current_device_id, topology_source, fw_version) 
       VALUES ${placeholders.join(', ')}`,
      values
    );
  }
}

async function bulkInsertPoleStates(states: PoleState[]) {
  if (states.length === 0) return;
  
  const chunkSize = 1000;
  for (let i = 0; i < states.length; i += chunkSize) {
    const chunk = states.slice(i, i + chunkSize);
    const values: unknown[] = [];
    const placeholders = chunk.map((s, idx) => {
      values.push(
        s.pole_id, s.dt_id, s.energized, s.last_seen_ts, 
        s.last_event, s.state_confidence, s.reason
      );
      const base = idx * 7;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`;
    });
    
    await pool.query(
      `INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason) 
       VALUES ${placeholders.join(', ')}`,
      values
    );
  }
}


const runSeed = async () => {
  try {
    const res = await pool.query('SELECT COUNT(*) FROM feeders');
    const count = parseInt(res.rows[0].count, 10);
    
    if (count > 0) {
      logger.info('Database already seeded. Skipping generation.');
      process.exit(0);
    }
    
    logger.info('Generating synthetic network data...');
    const network = generateNetwork(SEED);
    
    logger.info(`Generated ${network.feeders.length} feeders, ${network.transformers.length} DTs, and ${network.poles.length} poles.`);
    
    logger.info('Inserting feeders...');
    await bulkInsertFeeders(network.feeders);
    
    logger.info('Inserting transformers...');
    await bulkInsertTransformers(network.transformers);
    
    logger.info('Inserting poles...');
    await bulkInsertPoles(network.poles);
    
    logger.info('Inserting pole states...');
    await bulkInsertPoleStates(network.poleStates);
    
    logger.info('Inserting operators...');
  const hash = await bcrypt.hash('password123', 10);
  await pool.query(
    'INSERT INTO operators (username, password_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    ['admin', hash]
  );

  logger.info('Seeding completed successfully.');
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Error during database seeding');
    process.exit(1);
  }
};

runSeed();
