import { refreshFeitsuiResources } from './feitsuiResourceRefresh';

refreshFeitsuiResources('operation').catch(error => {
  console.error(error);
  process.exitCode = 1;
});
