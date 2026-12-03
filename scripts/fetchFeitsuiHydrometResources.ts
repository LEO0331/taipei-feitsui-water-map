import { refreshFeitsuiResources } from './feitsuiResourceRefresh';

refreshFeitsuiResources('hydromet').catch(error => {
  console.error(error);
  process.exitCode = 1;
});
