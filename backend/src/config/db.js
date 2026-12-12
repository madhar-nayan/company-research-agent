import mongoose from 'mongoose';

let listenersRegistered = false;

/**
 * Strips any embedded username/password from MongoDB connection URIs
 * so credentials are never exposed in logs or error messages.
 */
export const sanitizeMongoMessage = (text = '') =>
  String(text).replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, '$1***:***@');

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log(
      `MongoDB connected (host: ${mongoose.connection.host}, db: ${mongoose.connection.name})`
    );
  });

  mongoose.connection.on('error', (err) => {
    console.error(`MongoDB runtime error: ${sanitizeMongoMessage(err.message)}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected');
  });
};

/**
 * Reusable MongoDB connection helper using MONGO_URI from .env.
 * Reuses an existing active connection when already connected.
 */
export const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.warn('MONGO_URI is not defined in .env. Skipping database connection.');
    return null;
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  registerConnectionListeners();

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return conn.connection;
  } catch (error) {
    console.error(
      `MongoDB connection failed: ${sanitizeMongoMessage(error.message)}`
    );
    return null;
  }
};

/**
 * Gracefully closes the active MongoDB connection.
 */
export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

export default connectDB;
