import mongoose from 'mongoose';

export function databaseConnector(driver) {
  let pending;
  let activeUri;
  return async function connect(uri = process.env.MONGODB_URI) {
    if (!uri) throw new Error('MONGODB_URI is required');
    if ((pending || driver.connection.readyState !== 0) && activeUri !== uri) throw new Error('Database connection already configured');
    if (driver.connection.readyState === 1) return driver.connection;
    if (!pending) {
      activeUri = uri;
      pending = Promise.resolve().then(() => driver.connect(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 })).finally(() => { pending = undefined; });
    }
    await pending;
    return driver.connection;
  };
}

export const connectDatabase = databaseConnector(mongoose);

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
