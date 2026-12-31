const mongoose = require('mongoose');
require('dotenv').config(); // Loads environment variables

let listenersAttached = false;

const connectDB = async () => {
  try {
    if (!listenersAttached) {
      listenersAttached = true;
      mongoose.connection.on('disconnected', () => {
        console.warn('[DB] Disconnected from MongoDB');
      });
      mongoose.connection.on('reconnected', () => {
        console.log('[DB] Reconnected to MongoDB');
      });
      mongoose.connection.on('error', (err) => {
        console.error('[DB] MongoDB connection error:', err?.message || err);
      });
    }

    const conn = await mongoose.connect(process.env.MONGO_URI, {
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      heartbeatFrequencyMS: 10000,
      retryReads: true,
      retryWrites: true,
    });
    console.log(`[DB] Connected to database: ${conn.connection.name} on host: ${conn.connection.host}`);
  } catch (error) {
    console.error("DB connection error:", error);
    process.exit(1);
  }
};

module.exports = connectDB;