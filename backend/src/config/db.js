const mongoose = require('mongoose');
function independentDatabase(env = process.env) {
  const uri = env.PHASE1_MONGO_URI;
  const dbName = env.PHASE1_DB_NAME;
  if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri)) throw new Error('Set PHASE1_MONGO_URI to a new university database connection.');
  if (!/^smart_safar_40_percent(?:_[a-z0-9_]+)?$/.test(dbName || '')) throw new Error('PHASE1_DB_NAME must start with smart_safar_40_percent.');
  return { uri, dbName };
}
async function connectDB() {
  const { uri, dbName } = independentDatabase();
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
  console.log('Connected to independent university database.');
}
module.exports = connectDB;
module.exports.independentDatabase = independentDatabase;
