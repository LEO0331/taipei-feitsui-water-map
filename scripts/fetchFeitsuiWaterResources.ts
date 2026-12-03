import { refreshFeitsuiResources } from './feitsuiResourceRefresh';

refreshFeitsuiResources('water').catch(error => {
  console.error(error);
  process.exitCode = 1;
});
