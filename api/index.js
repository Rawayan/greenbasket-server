import "dotenv/config";
import dns from "node:dns";
import mongoose from "mongoose";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";

let dbReady;

const ensureDb = async () => {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!dbReady) {
    try {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    } catch {
      // DNS override is best-effort on serverless.
    }

    dbReady = connectDB().catch((error) => {
      dbReady = undefined;
      throw error;
    });
  }

  await dbReady;
};

export default async function handler(req, res) {
  await ensureDb();
  return app(req, res);
}
