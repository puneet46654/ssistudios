// MongoDB connection (used for certificate records only — login does not touch the database).
import mongoose, { type Mongoose } from 'mongoose';

declare global {
  var mongoose: { conn: Mongoose | null; promise: Promise<Mongoose> | null; uri?: string };
}

if (!global.mongoose) global.mongoose = { conn: null, promise: null };

/** Connects once and reuses the connection; reconnects if MONGODB_URI changes (e.g. after editing .env.local). */
async function dbConnect(): Promise<Mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('Database is not configured: add MONGODB_URI to .env.local to load certificate records.');
  }

  const cached = global.mongoose;
  if ((cached.conn || cached.promise) && cached.uri !== uri) {
    await mongoose.disconnect().catch(() => {});
    cached.conn = null;
    cached.promise = null;
  }
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.uri = uri;
    cached.promise = mongoose.connect(uri, { bufferCommands: false, serverSelectionTimeoutMS: 10000 });
  }
  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null; // allow a retry on the next request
    throw error;
  }
  return cached.conn;
}

export default dbConnect;
