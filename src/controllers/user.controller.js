import asyncHandler from "../utils/asyncHandler.js";

import {
  getMyProfile,
  updateMyProfile,
  updateMyProfileAvatar,
  getAllUsers,
  getUserById,
  updateUserRole,
  updateUserStatus,
} from "../services/user.service.js";

// GET /api/v1/users/me
export const getMyProfileController = asyncHandler(
  async (req, res) => {
    const profile = await getMyProfile(req.user._id);

    res.status(200).json({
      success: true,
      message: "Profile retrieved successfully.",
      data: profile,
    });
  }
);

// PATCH /api/v1/users/me
export const updateMyProfileController = asyncHandler(
  async (req, res) => {
    const user = await updateMyProfile(
      req.user._id,
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: {
        user,
      },
    });
  }
);

// PATCH /api/v1/users/me/avatar
export const updateMyProfileAvatarController = asyncHandler(
  async (req, res) => {
    const user = await updateMyProfileAvatar(
      req.user._id,
      req.file
    );

    res.status(200).json({
      success: true,
      message: "Profile image updated successfully.",
      data: {
        user,
      },
    });
  }
);

// GET /api/v1/users/admin
export const getAllUsersController = asyncHandler(
  async (req, res) => {
    const result = await getAllUsers(req.query);

    res.status(200).json({
      success: true,
      message: "Users retrieved successfully.",
      data: result,
    });
  }
);

// GET /api/v1/users/admin/:userId
export const getUserByIdController = asyncHandler(
  async (req, res) => {
    const result = await getUserById(req.params.userId);

    res.status(200).json({
      success: true,
      message: "User details retrieved successfully.",
      data: result,
    });
  }
);

// PATCH /api/v1/users/admin/:userId/role
export const updateUserRoleController = asyncHandler(
  async (req, res) => {
    const user = await updateUserRole(
      req.params.userId,
      req.body.role,
      req.user._id
    );

    res.status(200).json({
      success: true,
      message: "User role updated successfully.",
      data: {
        user,
      },
    });
  }
);

// PATCH /api/v1/users/admin/:userId/status
export const updateUserStatusController = asyncHandler(
  async (req, res) => {
    const user = await updateUserStatus(
      req.params.userId,
      req.body.isActive,
      req.user._id
    );

    res.status(200).json({
      success: true,
      message: "User account status updated successfully.",
      data: {
        user,
      },
    });
  }
);