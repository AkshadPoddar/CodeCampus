import { checkServerIdentity } from 'node:tls';
import mongoose from 'mongoose';

export const productionTlsOptions = Object.freeze({
  tls: true,
  rejectUnauthorized: true,
  checkServerIdentity,
});

export function hasSecureDatabaseTls(uri) {
  try {
    // Validate the URI before adding overrides, so unsafe settings cannot be masked.
    const options = new mongoose.mongo.MongoClient(uri).options;
    const queryStart = uri.indexOf('?');
    const query = new URLSearchParams(queryStart === -1 ? '' : uri.slice(queryStart + 1));
    for (const [name, value] of query) {
      const key = name.toLowerCase();
      if (['tls', 'ssl'].includes(key) && value !== 'true') return false;
      if (['tlsinsecure', 'tlsallowinvalidcertificates', 'tlsallowinvalidhostnames'].includes(key)
        && value !== 'false') return false;
      if (['rejectunauthorized', 'checkserveridentity', 'servername'].includes(key)) return false;
    }
    return options.tls === true && options.rejectUnauthorized !== false
      && !options.checkServerIdentity && !options.tlsInsecure && !options.servername;
  } catch {
    // Driver errors may contain connection details.
    return false;
  }
}
