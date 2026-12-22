import { getGeminiClient, GEMINI_MODEL } from "../config/gemini.js";
import assistantSystemPrompt from "./assistant.prompt.js";
import Product from "../models/Product.js";
import AppError from "../utils/AppError.js";

const MAX_CATALOGUE_PRODUCTS = 60;
const AI_REQUEST_TIMEOUT_MS = 30000;

const FALLBACK_MODELS = [
  "gemini-flash-latest",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.1-flash-lite",
];

const normalizeModelName = (model) => {
  if (typeof model !== "string") return "";
  return model.trim().replace(/^models\//, "");
};

const getModelCandidates = () => {
  const configured = normalizeModelName(GEMINI_MODEL);
  const candidates = [configured, ...FALLBACK_MODELS]
    .map(normalizeModelName)
    .filter(Boolean);

  return [...new Set(candidates)];
};

const isModelUnavailableError = (error) => {
  const status = Number(error?.status || error?.code);
  const message = String(error?.message || "").toLowerCase();

  return (
    status === 404 ||
    message.includes("not found") ||
    message.includes("not supported") ||
    message.includes("unavailable")
  );
};

const productFields = [
  "name",
  "description",
  "price",
  "compareAtPrice",
  "unit",
  "brand",
  "stock",
  "isFeatured",
  "store",
  "category",
];

const getProductCatalogue = async () => {
  const products = await Product.find({
    isActive: true,
    stock: { $gt: 0 },
  })
    .select(productFields.join(" "))
    .sort({ isFeatured: -1, name: 1 })
    .limit(MAX_CATALOGUE_PRODUCTS)
    .lean();

  return products.map((product) => ({
    id: product._id.toString(),
    name: product.name,
    description: product.description || "",
    price: product.price,
    compareAtPrice: product.compareAtPrice ?? null,
    unit: product.unit || "",
    brand: product.brand || "",
    stock: product.stock,
    featured: Boolean(product.isFeatured),
    category: product.category?.toString() || null,
    store: product.store?.toString() || null,
  }));
};

const normalizeText = (value) => {
  if (typeof value !== "string") {
    throw new AppError("A valid message is required.", 400);
  }

  const normalized = value.trim();

  if (!normalized) {
    throw new AppError("Message cannot be empty.", 400);
  }

  if (normalized.length > 2000) {
    throw new AppError(
      "Message cannot exceed 2000 characters.",
      400
    );
  }

  return normalized;
};

const generateAIResponse = async ({
  message,
  catalogue,
  additionalInstructions = "",
}) => {
  const client = getGeminiClient();

  const prompt = `
${assistantSystemPrompt}

ADDITIONAL TASK INSTRUCTIONS:
${additionalInstructions}

CURRENT GREENBASKET PRODUCT CATALOGUE:
${JSON.stringify(catalogue)}

CUSTOMER MESSAGE:
${message}

Provide a helpful response based on the rules and catalogue above.
`;

  const modelCandidates = getModelCandidates();
  let lastError = null;

  for (const model of modelCandidates) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.5,
          maxOutputTokens: 1500,
          abortSignal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
        },
      });

      const answer = response.text?.trim();

      if (!answer) {
        throw new AppError(
          "The AI assistant could not generate a response. Please try again.",
          502
        );
      }

      return answer;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      lastError = { error, model };

      console.error("Gemini API error:", {
        name: error.name,
        message: error.message,
        status: error.status ?? error.code ?? null,
        code: error.code ?? null,
        model,
      });

      if (isModelUnavailableError(error)) {
        continue;
      }

      const status = Number(error.status || error.code);

      if (status === 429) {
        throw new AppError(
          "AI usage limit reached. Please try again later.",
          429
        );
      }

      if (status === 401 || status === 403) {
        throw new AppError(
          "AI service authentication failed. Please contact the administrator.",
          503
        );
      }

      if (status === 400) {
        throw new AppError(
          "The AI assistant could not process this request.",
          400
        );
      }

      throw new AppError(
        "AI service is temporarily unavailable. Please try again later.",
        503
      );
    }
  }

  if (lastError) {
    console.error("Gemini model fallback exhausted:", {
      attemptedModels: modelCandidates,
      lastStatus: lastError.error?.status ?? lastError.error?.code ?? null,
      lastMessage: lastError.error?.message,
    });
  }

  throw new AppError(
    "The configured AI model is unavailable. Please contact the administrator.",
    503
  );
};

export const askGroceryAssistant = async (message) => {
  const normalizedMessage = normalizeText(message);
  const catalogue = await getProductCatalogue();

  return generateAIResponse({
    message: normalizedMessage,
    catalogue,
    additionalInstructions:
      "Answer the customer's grocery-related question. Recommend catalogue products only when relevant.",
  });
};

export const getProductRecommendations = async (preferences) => {
  const normalizedPreferences = normalizeText(preferences);
  const catalogue = await getProductCatalogue();

  return generateAIResponse({
    message: normalizedPreferences,
    catalogue,
    additionalInstructions: `
Recommend suitable products based on the customer's preferences.

For each recommendation, include:
- Product name
- Current price in BDT
- Unit
- A short reason for recommending it

Only recommend products that exist in the catalogue and have available stock.
`,
  });
};

export const getProductAlternatives = async (productName) => {
  const normalizedName = normalizeText(productName);
  const catalogue = await getProductCatalogue();

  const matchingProducts = catalogue.filter((product) =>
    product.name.toLowerCase().includes(normalizedName.toLowerCase())
  );

  if (matchingProducts.length === 0) {
    throw new AppError(
      "The requested product was not found in the available catalogue.",
      404
    );
  }

  return generateAIResponse({
    message: `Find alternatives for: ${normalizedName}`,
    catalogue,
    additionalInstructions: `
Find suitable alternatives for the requested product.

Requested product:
${JSON.stringify(matchingProducts)}

Suggest other relevant products from the catalogue.
Do not recommend the exact same product as its own alternative.
Include product name, price, unit, and reason.
`,
  });
};

export const generateWeeklyShoppingList = async (preferences) => {
  const normalizedPreferences = normalizeText(preferences);
  const catalogue = await getProductCatalogue();

  return generateAIResponse({
    message: normalizedPreferences,
    catalogue,
    additionalInstructions: `
Create a practical seven-day grocery shopping list.

Consider:
- Household size and preferences if supplied.
- Breakfast, lunch, dinner, and snacks.
- Reasonable grocery quantities.
- Budget preferences if supplied.

Organize the list by category.
Recommend available GreenBasket products where relevant.
Do not invent catalogue products or exact prices.
`,
  });
};

export const generateMealGrocerySuggestions = async (mealDetails) => {
  const normalizedMealDetails = normalizeText(mealDetails);
  const catalogue = await getProductCatalogue();

  return generateAIResponse({
    message: normalizedMealDetails,
    catalogue,
    additionalInstructions: `
Suggest groceries and ingredients for the requested meal or meals.

Include:
- Suggested meal idea.
- Required ingredients.
- Suggested quantities when reasonable.
- Matching available GreenBasket products.
- Estimated product cost only when it can be calculated from catalogue prices.

Clearly distinguish general ingredients from actual GreenBasket catalogue products.
`,
  });
};