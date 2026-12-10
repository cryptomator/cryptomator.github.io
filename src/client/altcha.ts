// altcha's main build runs its proof-of-work in blob: workers, which the CSP blocks, so the page loads the external
// build and registers a same-origin worker for each algorithm the api's challenges use.
import 'altcha/external';
import 'altcha/i18n/de';
import ShaWorker from 'altcha/workers/sha?worker';

for (const algorithm of ['SHA-256', 'SHA-384', 'SHA-512']) {
  $altcha.algorithms.set(algorithm, () => new ShaWorker());
}
