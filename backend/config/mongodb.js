import dns from "dns";
import mongoose from "mongoose";

// cache the connection so serverless invocations reuse it
let connection = null;
let triedPublicDns = false;

// Some home networks / local DNS resolvers refuse the SRV lookup that mongodb+srv:// needs (error "querySrv ECONNREFUSED").
// When that happens, retry once with public DNS servers. Only for the process that failed, nothing is saved anywhere.
const isDnsProblem = (err) => /querySrv|ENOTFOUND|ECONNREFUSED/i.test(`${err?.code || ""} ${err?.message || ""}`) && /^mongodb\+srv:/i.test(String(process.env.MONGODB_URL));

// Fail fast when the database cannot be reached: the default is to wait 30 seconds, which is longer than a Vercel
// function may run (10 s on the free plan), so the visitor would only ever see a timeout instead of a clear error.
const attempt = () => mongoose.connect(`${process.env.MONGODB_URL}`, { serverSelectionTimeoutMS: 8000 }).then((m) => {
  console.log("MongoDB connected successfully");
  return m.connection;
});

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connection) {
    // MONGODB_URL already contains the database name
    connection = attempt().catch(async (err) => {
      if (!triedPublicDns && isDnsProblem(err)) {
        triedPublicDns = true;
        console.log("DNS lookup for MongoDB failed, retrying with public DNS (8.8.8.8, 1.1.1.1)");
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
        return attempt();
      }
      throw err;
    }).catch((err) => {
      connection = null;
      throw err;
    });
  }
  return connection;
};

export default connectDB;
