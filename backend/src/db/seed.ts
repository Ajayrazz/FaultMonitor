import { logger } from './connection';

const runSeed = async () => {
  try {
    // Phase 3 will implement synthetic data generation here.
    logger.info('seed placeholder, Phase 3 implements generation');
  } catch (error) {
    logger.error({ err: error }, 'Error during database seeding');
    process.exit(1);
  }
};

runSeed();
