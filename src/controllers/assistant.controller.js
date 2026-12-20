import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";

import {
  askGroceryAssistant,
  getProductRecommendations,
  getProductAlternatives,
  generateWeeklyShoppingList,
  generateMealGrocerySuggestions,
} from "../services/assistant.service.js";

const getRequiredText = (body, field, label) => {
  const value = body?.[field];

  if (typeof value !== "string" || !value.trim()) {
    throw new AppError(`${label} is required.`, 400);
  }

  return value.trim();
};

// POST /api/v1/assistant/chat
export const chatWithAssistant = asyncHandler(async (req, res) => {
  const message = getRequiredText(
    req.body,
    "message",
    "Message"
  );

  const answer = await askGroceryAssistant(message);

  res.status(200).json({
    success: true,
    message: "AI response generated successfully.",
    data: {
      answer,
    },
  });
});

// POST /api/v1/assistant/recommendations
export const recommendProducts = asyncHandler(async (req, res) => {
  const preferences = getRequiredText(
    req.body,
    "preferences",
    "Preferences"
  );

  const answer = await getProductRecommendations(preferences);

  res.status(200).json({
    success: true,
    message: "Product recommendations generated successfully.",
    data: {
      answer,
    },
  });
});

// POST /api/v1/assistant/alternatives
export const suggestAlternatives = asyncHandler(async (req, res) => {
  const productName = getRequiredText(
    req.body,
    "productName",
    "Product name"
  );

  const answer = await getProductAlternatives(productName);

  res.status(200).json({
    success: true,
    message: "Product alternatives generated successfully.",
    data: {
      answer,
    },
  });
});

// POST /api/v1/assistant/weekly-list
export const createWeeklyShoppingList = asyncHandler(
  async (req, res) => {
    const preferences = getRequiredText(
      req.body,
      "preferences",
      "Preferences"
    );

    const answer = await generateWeeklyShoppingList(preferences);

    res.status(200).json({
      success: true,
      message: "Weekly shopping list generated successfully.",
      data: {
        answer,
      },
    });
  }
);

// POST /api/v1/assistant/meal-suggestions
export const suggestMealGroceries = asyncHandler(
  async (req, res) => {
    const mealDetails = getRequiredText(
      req.body,
      "mealDetails",
      "Meal details"
    );

    const answer = await generateMealGrocerySuggestions(mealDetails);

    res.status(200).json({
      success: true,
      message: "Meal grocery suggestions generated successfully.",
      data: {
        answer,
      },
    });
  }
);