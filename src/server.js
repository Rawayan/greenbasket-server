import "dotenv/config";
import dns from "node:dns";
import mongoose from "mongoose";
import app from "./app.js";
import connectDB from "./config/db.js";

// Use reliable DNS resolvers for MongoDB SRV records.
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
  console.log("Node.js DNS configured: Google DNS + Cloudflare DNS");
} catch (error) {
  console.error("DNS configuration failed:", error.message);
}

const PORT = process.env.PORT || 5000;

let server;

const startServer = async () => {
  try {
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`GreenBasket server running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  console.log(`${signal} received. Shutting down GreenBasket...`);

  if (server) {
    server.close(async () => {
      try {
        await mongoose.connection.close();
        console.log("MongoDB connection closed.");
        process.exit(0);
      } catch (error) {
        console.error("Shutdown error:", error.message);
        process.exit(1);
      }
    });

    setTimeout(() => {
      console.error("Graceful shutdown timed out.");
      process.exit(1);
    }, 10000).unref();
  } else {
    await mongoose.connection.close();
    process.exit(0);
  }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();