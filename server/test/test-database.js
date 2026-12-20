import { randomUUID } from 'node:crypto';

// Keep every test run off the configured application database, including seed cleanup.
export function uniqueTestDatabaseUri(value, purpose) {
  if (!value) throw new Error('MONGODB_TEST_URI is required');
  const uri = new URL(value);
  const name = uri.pathname.slice(1);
  if (!['mongodb:', 'mongodb+srv:'].includes(uri.protocol) || !/(^|_)fixrelay_test$/.test(name)) {
    throw new Error('MONGODB_TEST_URI must name an isolated fixrelay_test database');
  }
  if (!/^[a-z]+$/.test(purpose)) throw new Error('Invalid test database purpose');
  const uniqueName = `${name}_${purpose}_${randomUUID().replaceAll('-', '')}`;
  if (uniqueName.length > 63) throw new Error('MONGODB_TEST_URI database name is too long for an isolated test run');
  uri.pathname = '/' + uniqueName;
  return uri.toString();
}
