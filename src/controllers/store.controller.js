
import mongoose from "mongoose";

import Store from "../models/Store.js";
import User from "../models/User.js";

import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { createUniqueSlug } from "../utils/slug.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const getManagerStore = async (managerId) => {
  return Store.findOne({
    manager: managerId,
    isActive: true,
    status: "active",
  }).populate("manager", "name email avatar role isActive");
};

// 6.1 Create a store (Admin)
export const createStore = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    managerId,
    logo,
    address,
    contactPhone,
  } = req.validatedBody;

  const manager = await User.findById(managerId);

  if (!manager || manager.role !== "manager") {
    throw new AppError(
      "The selected user is not a registered Store Manager.",
      404
    );
  }

  const existingAssignment = await Store.findOne({
    manager: manager._id,
  });

  if (existingAssignment) {
    throw new AppError(
      "This Store Manager is already assigned to another store.",
      409
    );
  }

  const slug = await createUniqueSlug(Store, name);

  const store = await Store.create({
    name,
    slug,
    description,
    manager: manager._id,
    logo,
    address,
    contactPhone,
    isActive: true,
    status: manager.isActive ? "active" : "pending",
  });

  const populatedStore = await Store.findById(store._id).populate(
    "manager",
    "name email avatar role isActive"
  );

  res.status(201).json({
    success: true,
    message: "Store created and Store Manager assigned successfully.",
    data: {
      store: populatedStore,
    },
  });
});

// Public read-only store summaries for product filters
export const getPublicStores = asyncHandler(async (req, res) => {
  const stores = await Store.find({
    isActive: true,
    status: "active",
  })
    .select("name slug logo")
    .sort({ name: 1 })
    .lean();

  res.status(200).json({
    success: true,
    message: "Public stores retrieved successfully.",
    data: { stores },
  });
});

// 6.2 Get all stores (Admin)
export const getAllStores = asyncHandler(async (req, res) => {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);

  const limit = Math.min(
    Math.max(Number.parseInt(req.query.limit, 10) || 10, 1),
    100
  );

  const filter = {};

  if (req.query.status) {
    if (!["pending", "active", "suspended"].includes(req.query.status)) {
      throw new AppError("Invalid store status filter.", 400);
    }

    filter.status = req.query.status;
  }

  if (req.query.isActive !== undefined) {
    if (!["true", "false"].includes(req.query.isActive)) {
      throw new AppError("Invalid isActive filter.", 400);
    }

    filter.isActive = req.query.isActive === "true";
  }

  if (req.query.search) {
    const search = String(req.query.search).trim();

    if (search.length > 100) {
      throw new AppError("Search query is too long.", 400);
    }

    filter.name = {
      $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
  }

  const [stores, total] = await Promise.all([
    Store.find(filter)
      .populate("manager", "name email avatar role isActive")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),

    Store.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: "Stores retrieved successfully.",
    data: {
      stores,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
});

// Get one store by ID (Admin)
export const getStoreById = asyncHandler(async (req, res) => {
  const { storeId } = req.params;

  if (!isValidId(storeId)) {
    throw new AppError("Invalid store ID.", 400);
  }

  const store = await Store.findById(storeId).populate(
    "manager",
    "name email avatar role isActive"
  );

  if (!store) {
    throw new AppError("Store not found.", 404);
  }

  res.status(200).json({
    success: true,
    message: "Store retrieved successfully.",
    data: { store },
  });
});

// Update store details (Admin)
export const updateStore = asyncHandler(async (req, res) => {
  const { storeId } = req.params;
  const updates = { ...req.validatedBody };

  if (!isValidId(storeId)) {
    throw new AppError("Invalid store ID.", 400);
  }

  const store = await Store.findById(storeId);

  if (!store) {
    throw new AppError("Store not found.", 404);
  }

  // Manager activation is managed through the manager-status endpoint.
  // Prevent an ordinary store update from bypassing that workflow.
  delete updates.isActive;
  delete updates.status;

  if (updates.name && updates.name !== store.name) {
    updates.slug = await createUniqueSlug(
      Store,
      updates.name,
      store._id
    );
  }

  Object.assign(store, updates);

  await store.save();

  const updatedStore = await Store.findById(store._id).populate(
    "manager",
    "name email avatar role isActive"
  );

  res.status(200).json({
    success: true,
    message: "Store updated successfully.",
    data: { store: updatedStore },
  });
});

// 6.2 Assign or reassign a Store Manager (Admin)
export const assignStoreManager = asyncHandler(async (req, res) => {
  const { storeId } = req.params;
  const { managerId } = req.validatedBody;

  if (!isValidId(storeId)) {
    throw new AppError("Invalid store ID.", 400);
  }

  const [store, manager] = await Promise.all([
    Store.findById(storeId),
    User.findById(managerId),
  ]);

  if (!store) {
    throw new AppError("Store not found.", 404);
  }

  if (!manager || manager.role !== "manager") {
    throw new AppError(
      "The selected user is not a registered Store Manager.",
      404
    );
  }

  const existingAssignment = await Store.findOne({
    manager: manager._id,
    _id: { $ne: store._id },
  });

  if (existingAssignment) {
    throw new AppError(
      "This Store Manager is already assigned to another store.",
      409
    );
  }

  store.manager = manager._id;
  store.isActive = true;
  store.status = manager.isActive ? "active" : "pending";

  await store.save();

  const updatedStore = await Store.findById(store._id).populate(
    "manager",
    "name email avatar role isActive"
  );

  res.status(200).json({
    success: true,
    message: "Store Manager assigned successfully.",
    data: { store: updatedStore },
  });
});

// 6.3 Activate or deactivate a Store Manager (Admin)
export const updateManagerStatus = asyncHandler(async (req, res) => {
  const { managerId } = req.params;
  const { isActive } = req.validatedBody;

  if (!isValidId(managerId)) {
    throw new AppError("Invalid manager ID.", 400);
  }

  const manager = await User.findById(managerId);

  if (!manager || manager.role !== "manager") {
    throw new AppError("Store Manager not found.", 404);
  }

  manager.isActive = isActive;

  // Invalidate the manager's current refresh session when deactivated.
  if (!isActive) {
    manager.refreshTokenHash = null;
  }

  await manager.save();

  const store = await Store.findOne({ manager: manager._id });

  if (store) {
    if (isActive) {
      store.isActive = true;
      store.status = "active";
    } else {
      store.isActive = false;
      store.status = "suspended";
    }

    await store.save();
  }

  res.status(200).json({
    success: true,
    message: isActive
      ? "Store Manager activated successfully."
      : "Store Manager deactivated successfully.",
    data: {
      manager: {
        id: manager._id,
        name: manager.name,
        email: manager.email,
        role: manager.role,
        isActive: manager.isActive,
      },
      store: store
        ? {
            id: store._id,
            name: store.name,
            status: store.status,
            isActive: store.isActive,
          }
        : null,
    },
  });
});

// Get the currently assigned store (Manager)
export const getMyStore = asyncHandler(async (req, res) => {
  const store = await getManagerStore(req.user._id);

  if (!store) {
    throw new AppError(
      "You do not have an active assigned store.",
      404
    );
  }

  res.status(200).json({
    success: true,
    message: "Assigned store retrieved successfully.",
    data: { store },
  });
});

// Manager-safe store profile update
export const updateMyStore = asyncHandler(async (req, res) => {
  const store = await getManagerStore(req.user._id);

  if (!store) {
    throw new AppError(
      "You do not have an active assigned store.",
      404
    );
  }

  const updates = { ...req.validatedBody };

  // Managers cannot change assignment, status, or activation.
  delete updates.manager;
  delete updates.managerId;
  delete updates.status;
  delete updates.isActive;

  if (updates.name && updates.name !== store.name) {
    updates.slug = await createUniqueSlug(
      Store,
      updates.name,
      store._id
    );
  }

  Object.assign(store, updates);

  await store.save();

  res.status(200).json({
    success: true,
    message: "Your store information was updated successfully.",
    data: { store },
  });
});
