import mongoose from "mongoose";

// cache the connection so serverless invocations reuse it
let connection = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connection) {
    // MONGODB_URL already contains the database name
    connection = mongoose.connect(`${process.env.MONGODB_URL}`).then((m) => {
      console.log("MongoDB connected successfully");
      return m.connection;
    }).catch((err) => {
      connection = null;
      throw err;
    });
  }
  return connection;
};

export default connectDB;
