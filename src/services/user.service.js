import mongoose from "mongoose";
import User from "../models/User.js";
import Store from "../models/Store.js";
import cloudinary, {
  isCloudinaryConfigured,
} from "../config/cloudinary.js";
import AppError from "../utils/AppError.js";

const safeUserFields =
  "name email phone avatar role isActive isEmailVerified authProvider lastLoginAt createdAt updatedAt";

const getSafeUser = async (userId) => {
  const user = await User.findById(userId)
    .select(safeUserFields)
    .lean();

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  return user;
};

export const uploadAvatarToCloudinary = (buffer, userId) => {
  if (!isCloudinaryConfigured()) {
    throw new AppError(
      "Profile image service is not configured.",
      503
    );
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "greenbasket/profiles",
        public_id: `user-${userId}-${Date.now()}`,
        resource_type: "image",
        transformation: [
          {
            width: 600,
            height: 600,
            crop: "limit",
            quality: "auto",
            fetch_format: "auto",
          },
        ],
      },
      (error, result) => {
        if (error) {
          return reject(
            new AppError(
              "Profile image upload failed. Please try again.",
              502
            )
          );
        }

        if (!result?.secure_url) {
          return reject(
            new AppError(
              "Could not save the uploaded profile image.",
              502
            )
          );
        }

        resolve(result);
      }
    );

    stream.end(buffer);
  });
};

export const getMyProfile = async (userId) => {
  const user = await getSafeUser(userId);

  let assignedStore = null;

  if (user.role === "manager") {
    assignedStore = await Store.findOne({
      manager: user._id,
    })
      .select("name slug logo status isActive")
      .lean();
  }

  return {
    user,
    assignedStore,
  };
};

export const updateMyProfile = async (userId, payload) => {
  const updates = {};

  if (payload.name !== undefined) {
    if (typeof payload.name !== "string" || !payload.name.trim()) {
      throw new AppError("Name cannot be empty.", 400);
    }

    if (payload.name.trim().length > 80) {
      throw new AppError("Name cannot exceed 80 characters.", 400);
    }

    updates.name = payload.name.trim();
  }

  if (payload.phone !== undefined) {
    if (typeof payload.phone !== "string") {
      throw new AppError("Phone number must be a string.", 400);
    }

    const phone = payload.phone.trim();

    if (phone.length > 20) {
      throw new AppError("Phone number is too long.", 400);
    }

    updates.phone = phone;
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError("No valid profile fields were provided.", 400);
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    {
      new: true,
      runValidators: true,
    }
  ).select(safeUserFields);

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  return user;
};

export const updateMyProfileAvatar = async (userId, file) => {
  if (!file?.buffer) {
    throw new AppError("Please select a profile image.", 400);
  }

  const uploadResult = await uploadAvatarToCloudinary(
    file.buffer,
    userId
  );

  const user = await User.findByIdAndUpdate(
    userId,
    {
      $set: {
        avatar: uploadResult.secure_url,
      },
    },
    {
      new: true,
      runValidators: true,
    }
  ).select(safeUserFields);

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  return user;
};

// Admin: list users with search, filtering, and pagination.
export const getAllUsers = async (query) => {
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);

  const limit = Math.min(
    Math.max(Number.parseInt(query.limit, 10) || 10, 1),
    100
  );

  const filter = {};

  if (query.role) {
    const allowedRoles = ["admin", "manager", "customer"];

    if (!allowedRoles.includes(query.role)) {
      throw new AppError("Invalid user role filter.", 400);
    }

    filter.role = query.role;
  }

  if (query.status === "active") {
    filter.isActive = true;
  } else if (query.status === "inactive") {
    filter.isActive = false;
  } else if (query.status) {
    throw new AppError("Invalid user status filter.", 400);
  }

  if (query.search) {
    const search = String(query.search).trim().slice(0, 100);

    if (search) {
      const escapedSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const searchRegex = new RegExp(escapedSearch, "i");

      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
      ];
    }
  }

  const skip = (page - 1) * limit;

  const [users, totalUsers] = await Promise.all([
    User.find(filter)
      .select(safeUserFields)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    User.countDocuments(filter),
  ]);

  return {
    users,
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(totalUsers / limit),
      totalUsers,
      limit,
      hasNextPage: page * limit < totalUsers,
      hasPreviousPage: page > 1,
    },
  };
};

// Admin: get a single user's details.
export const getUserById = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError("Invalid user ID.", 400);
  }

  const user = await getSafeUser(userId);

  let assignedStore = null;

  if (user.role === "manager") {
    assignedStore = await Store.findOne({
      manager: user._id,
    })
      .select("name slug status isActive")
      .lean();
  }

  return {
    user,
    assignedStore,
  };
};

// Admin: update a user's role.
export const updateUserRole = async (
  targetUserId,
  role,
  currentAdminId
) => {
  const allowedRoles = ["admin", "manager", "customer"];

  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError("Invalid user ID.", 400);
  }

  if (!allowedRoles.includes(role)) {
    throw new AppError("Invalid user role.", 400);
  }

  if (String(targetUserId) === String(currentAdminId) && role !== "admin") {
    throw new AppError(
      "You cannot remove your own administrator role.",
      403
    );
  }

  const targetUser = await User.findById(targetUserId);

  if (!targetUser) {
    throw new AppError("User not found.", 404);
  }

  if (
    targetUser.role === "admin" &&
    role !== "admin" &&
    targetUser.isActive
  ) {
    const activeAdminCount = await User.countDocuments({
      role: "admin",
      isActive: true,
    });

    if (activeAdminCount <= 1) {
      throw new AppError(
        "The last active administrator cannot be demoted.",
        400
      );
    }
  }

  if (targetUser.role === "manager" && role !== "manager") {
    const assignedStore = await Store.findOne({
      manager: targetUser._id,
    });

    if (assignedStore) {
      throw new AppError(
        "Remove the manager assignment from the store before changing this role.",
        400
      );
    }
  }

  targetUser.role = role;
  await targetUser.save();

  return getSafeUser(targetUser._id);
};

// Admin: activate or deactivate a user.
export const updateUserStatus = async (
  targetUserId,
  isActive,
  currentAdminId
) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError("Invalid user ID.", 400);
  }

  if (typeof isActive !== "boolean") {
    throw new AppError("isActive must be true or false.", 400);
  }

  if (
    String(targetUserId) === String(currentAdminId) &&
    !isActive
  ) {
    throw new AppError(
      "You cannot deactivate your own account.",
      403
    );
  }

  const targetUser = await User.findById(targetUserId);

  if (!targetUser) {
    throw new AppError("User not found.", 404);
  }

  if (
    targetUser.role === "admin" &&
    targetUser.isActive &&
    !isActive
  ) {
    const activeAdminCount = await User.countDocuments({
      role: "admin",
      isActive: true,
    });

    if (activeAdminCount <= 1) {
      throw new AppError(
        "The last active administrator cannot be deactivated.",
        400
      );
    }
  }

  targetUser.isActive = isActive;
  await targetUser.save();

  return getSafeUser(targetUser._id);
};