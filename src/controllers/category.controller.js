
import mongoose from "mongoose";

import Category from "../models/Category.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { createUniqueSlug } from "../utils/slug.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// Public category list: active categories only
export const getCategories = asyncHandler(async (req, res) => {
  const categories = await Category.find({
    isActive: true,
  }).sort({
    displayOrder: 1,
    name: 1,
  });

  res.status(200).json({
    success: true,
    message: "Categories retrieved successfully.",
    data: {
      categories,
    },
  });
});

// Admin: list all categories, including inactive ones
export const getAllCategoriesAdmin = asyncHandler(
  async (req, res) => {
    const categories = await Category.find().sort({
      displayOrder: 1,
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      message: "All categories retrieved successfully.",
      data: {
        categories,
      },
    });
  }
);

// Admin: create category
export const createCategory = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    image,
    displayOrder,
  } = req.validatedBody;

  const existingCategory = await Category.findOne({
    name: {
      $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      $options: "i",
    },
  });

  if (existingCategory) {
    throw new AppError(
      "A category with this name already exists.",
      409
    );
  }

  const slug = await createUniqueSlug(Category, name);

  const category = await Category.create({
    name,
    slug,
    description,
    image,
    displayOrder,
    isActive: true,
  });

  res.status(201).json({
    success: true,
    message: "Category created successfully.",
    data: {
      category,
    },
  });
});

// Admin: update category
export const updateCategory = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;

  if (!isValidId(categoryId)) {
    throw new AppError("Invalid category ID.", 400);
  }

  const category = await Category.findById(categoryId);

  if (!category) {
    throw new AppError("Category not found.", 404);
  }

  const updates = { ...req.validatedBody };

  if (updates.name && updates.name !== category.name) {
    const duplicate = await Category.findOne({
      name: {
        $regex: `^${updates.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
      _id: { $ne: category._id },
    });

    if (duplicate) {
      throw new AppError(
        "Another category already uses this name.",
        409
      );
    }

    updates.slug = await createUniqueSlug(
      Category,
      updates.name,
      category._id
    );
  }

  Object.assign(category, updates);

  await category.save();

  res.status(200).json({
    success: true,
    message: "Category updated successfully.",
    data: {
      category,
    },
  });
});

// Admin: soft-delete category
export const deleteCategory = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;

  if (!isValidId(categoryId)) {
    throw new AppError("Invalid category ID.", 400);
  }

  const category = await Category.findById(categoryId);

  if (!category) {
    throw new AppError("Category not found.", 404);
  }

  if (!category.isActive) {
    throw new AppError("Category is already inactive.", 400);
  }

  category.isActive = false;

  await category.save();

  res.status(200).json({
    success: true,
    message: "Category deactivated successfully.",
    data: {
      category,
    },
  });
});

// Admin: reactivate a category
export const activateCategory = asyncHandler(
  async (req, res) => {
    const { categoryId } = req.params;

    if (!isValidId(categoryId)) {
      throw new AppError("Invalid category ID.", 400);
    }

    const category = await Category.findById(categoryId);

    if (!category) {
      throw new AppError("Category not found.", 404);
    }

    category.isActive = true;

    await category.save();

    res.status(200).json({
      success: true,
      message: "Category activated successfully.",
      data: {
        category,
      },
    });
  }
);
