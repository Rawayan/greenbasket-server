import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

import {
  assistantRateLimiter,
  assistantDailyLimit,
} from "../middlewares/assistantRateLimit.middleware.js";

import {
  chatWithAssistant,
  recommendProducts,
  suggestAlternatives,
  createWeeklyShoppingList,
  suggestMealGroceries,
} from "../controllers/assistant.controller.js";

const router = Router();

// All AI Assistant endpoints require customer authentication.
router.use(authenticate);
router.use(authorize("customer"));

// Apply usage limits to all assistant endpoints.
router.use(assistantRateLimiter);
router.use(assistantDailyLimit);

router.post("/chat", chatWithAssistant);

router.post("/recommendations", recommendProducts);

router.post("/alternatives", suggestAlternatives);

router.post("/weekly-list", createWeeklyShoppingList);

router.post("/meal-suggestions", suggestMealGroceries);

export default router;