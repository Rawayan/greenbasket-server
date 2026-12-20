
import cors from "cors";
import AppError from "../utils/AppError.js";

const getAllowedOrigins = () => {
  const configuredOrigins = process.env.CLIENT_URL || "http://localhost:5173";

  return configuredOrigins
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
};

const corsOptions = {
  origin(origin, callback) {
    // Requests without an Origin header include server-to-server
    // requests and local tools such as PowerShell.
    if (!origin) {
      return callback(null, true);
    }

    const allowedOrigins = getAllowedOrigins();
    const normalizedOrigin = origin.replace(/\/$/, "");

    if (allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }

    return callback(
      new AppError("Origin is not allowed by CORS.", 403)
    );
  },

  credentials: true,

  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

  allowedHeaders: ["Content-Type", "Authorization"],

  optionsSuccessStatus: 204,
};

const corsMiddleware = cors(corsOptions);

export default corsMiddleware;
