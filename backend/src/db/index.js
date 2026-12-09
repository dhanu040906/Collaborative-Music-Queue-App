const mongoose = require('mongoose');
const config = require('../config');

async function connectDB() {
  await mongoose.connect(config.mongoUri);
  // Build unique indexes (e.g. one song per room) before serving traffic.
  // If existing data breaks a new unique index (e.g. old duplicate songs), log it and keep going.
  for (const model of Object.values(mongoose.models)) {
    try { await model.syncIndexes(); }
    catch (err) { console.warn(`⚠️  Could not sync indexes for ${model.modelName}: ${err.message}`); }
  }
  console.log('✅ MongoDB connected to', config.mongoUri.split('@').pop());
}

module.exports = { connectDB };
