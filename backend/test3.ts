import { injectFault } from './src/simulator/faultInjector';
injectFault('span', 'DT-1', true).then(console.log).catch(console.error).finally(() => process.exit(0));
