import { GoogleGenAI } from "@google/genai";
import AppError from "../utils/AppError.js";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn(
    "GEMINI_API_KEY is missing. AI Assistant endpoints will be unavailable."
  );
}

const gemini = apiKey
  ? new GoogleGenAI({ apiKey })
  : null;

export const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.8-flash";

export const getGeminiClient = () => {
  if (!gemini) {
    throw new AppError(
      "AI Assistant is not configured. Please contact the administrator.",
      503
    );
  }

  return gemini;
};