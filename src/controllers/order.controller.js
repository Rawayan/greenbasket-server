
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import Cart from "../models/Cart.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Store from "../models/Store.js";

import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

import {
  createOrderSchema,
  updateOrderStatusSchema,
  cancelOrderSchema,
} from "../validators/order.validator.js";

const validateBody = (schema, body) => {
  const result = schema.safeParse(body);

  if (!result.success) {
    throw new AppError(
      result.error.issues.map((issue) => issue.message).join(" "),
      400
    );
  }

  return result.data;
};

const validateObjectId = (id, label = "ID") => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(`Invalid ${label}.`, 400);
  }
};

const generateOrderNumber = () => {
  const date = new Date();
  const datePart = date.toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = randomBytes(4).toString("hex").toUpperCase();

  return `GB-${datePart}-${randomPart}`;
};

const getManagerStore = async (managerId) => {
  const store = await Store.findOne({
    manager: managerId,
    status: "active",
    isActive: true,
  });

  if (!store) {
    throw new AppError("You do not have an active assigned store.", 403);
  }

  return store;
};

const restoreOrderStock = async (order, session) => {
  for (const item of order.items) {
    if (!item.product) continue;

    await Product.updateOne(
      { _id: item.product },
      { $inc: { stock: item.quantity } },
      { session }
    );
  }
};

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "ready_for_delivery",
  "out_for_delivery",
  "shipped",
  "delivered",
  "cancelled",
];

const orderPopulate = [
  {
    path: "customer",
    select: "name email phone avatar",
  },
  {
    path: "items.product",
    select: "name slug images sku",
  },
  {
    path: "items.store",
    select: "name slug logo",
  },
];

const populatedOrderQuery = (query) => query.populate(orderPopulate);

/**
 * 10.1–10.3
 * POST /api/v1/orders
 *
 * Creates one order per store represented in the customer's cart.
 * Inventory deduction and order creation are transactional.
 */
export const createOrder = asyncHandler(async (req, res) => {
  const { shippingAddress, notes } = validateBody(
    createOrderSchema,
    req.body
  );

  const session = await mongoose.startSession();

  let createdOrders = [];

  try {
    await session.withTransaction(async () => {
      const cart = await Cart.findOne({
        user: req.user._id,
      }).session(session);

      if (!cart || cart.items.length === 0) {
        throw new AppError("Your cart is empty.", 400);
      }

      const productIds = cart.items.map((item) => item.product);

      const products = await Product.find({
        _id: { $in: productIds },
        isActive: true,
      })
        .populate("store", "name status isActive")
        .session(session);

      const productMap = new Map(
        products.map((product) => [product._id.toString(), product])
      );

      const storeGroups = new Map();

      for (const cartItem of cart.items) {
        const product = productMap.get(cartItem.product.toString());

        if (!product) {
          throw new AppError(
            "A product in your cart is no longer available. Please update your cart.",
            400
          );
        }

        if (
          !product.store ||
          product.store.status !== "active" ||
          !product.store.isActive
        ) {
          throw new AppError(
            `${product.name} belongs to an inactive store.`,
            400
          );
        }

        if (cartItem.quantity > product.stock) {
          throw new AppError(
            `Insufficient stock for ${product.name}. Available: ${product.stock}.`,
            400
          );
        }

        const storeId = product.store._id.toString();

        if (!storeGroups.has(storeId)) {
          storeGroups.set(storeId, {
            store: product.store._id,
            items: [],
            subtotal: 0,
          });
        }

        const group = storeGroups.get(storeId);
        const lineSubtotal = product.price * cartItem.quantity;

        group.items.push({
          product: product._id,
          productName: product.name,
          productImage: product.images?.[0] || "",
          store: product.store._id,
          sku: product.sku,
          unit: product.unit,
          quantity: cartItem.quantity,
          unitPrice: product.price,
          subtotal: lineSubtotal,
        });

        group.subtotal += lineSubtotal;
      }

      const deliveryFee = Number(process.env.DELIVERY_FEE || 0);

      if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
        throw new AppError("Invalid delivery fee configuration.", 500);
      }

      const orderDocuments = [];

      for (const group of storeGroups.values()) {
        // Atomic stock deduction prevents overselling.
        for (const item of group.items) {
          const updatedProduct = await Product.findOneAndUpdate(
            {
              _id: item.product,
              isActive: true,
              stock: { $gte: item.quantity },
            },
            {
              $inc: { stock: -item.quantity },
            },
            {
              new: true,
              session,
            }
          );

          if (!updatedProduct) {
            throw new AppError(
              `Insufficient stock for ${item.productName}. Please refresh your cart.`,
              409
            );
          }
        }

        const subtotal = Number(group.subtotal.toFixed(2));
        const totalAmount = Number((subtotal + deliveryFee).toFixed(2));

        orderDocuments.push({
          orderNumber: generateOrderNumber(),
          customer: req.user._id,
          items: group.items,
          shippingAddress,
          subtotal,
          deliveryFee,
          discount: 0,
          totalAmount,
          status: "pending",
          paymentStatus: "unpaid",
          notes,
        });
      }

      const insertedOrders = await Order.create(orderDocuments, {
        session,
      });

      createdOrders = insertedOrders.map((order) => order._id);

      // Clear the cart only after all orders have been created.
      cart.items = [];
      await cart.save({ session });
    });
  } finally {
    await session.endSession();
  }

  const orders = await populatedOrderQuery(
    Order.find({ _id: { $in: createdOrders } })
  ).sort({ createdAt: -1 });

  res.status(201).json({
    success: true,
    message: "Order placed successfully.",
    count: orders.length,
    data: { orders },
  });
});

/**
 * 10.4
 * GET /api/v1/orders/store
 * Store Manager: orders containing products from assigned store.
 */
export const getStoreOrders = asyncHandler(async (req, res) => {
  const store = await getManagerStore(req.user._id);

  const filter = {
    "items.store": store._id,
  };

  if (req.query.status) {
    if (!ORDER_STATUSES.includes(req.query.status)) {
      throw new AppError("Invalid order status filter.", 400);
    }

    filter.status = req.query.status;
  }

  const page = Number.parseInt(req.query.page || "1", 10);
  const limit = Number.parseInt(req.query.limit || "20", 10);

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError("Page must be a positive integer.", 400);
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError("Limit must be between 1 and 100.", 400);
  }

  const [orders, totalOrders] = await Promise.all([
    populatedOrderQuery(
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    ),
    Order.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: orders.length,
    pagination: {
      totalOrders,
      currentPage: page,
      limit,
      totalPages: Math.ceil(totalOrders / limit),
    },
    data: { orders },
  });
});

/**
 * Admin: view all orders.
 */
export const getAllOrders = asyncHandler(async (req, res) => {
  const filter = {};

  if (req.query.status) {
    filter.status = req.query.status;
  }

  const page = Number.parseInt(req.query.page || "1", 10);
  const limit = Number.parseInt(req.query.limit || "20", 10);

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError("Page must be a positive integer.", 400);
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError("Limit must be between 1 and 100.", 400);
  }

  const [orders, totalOrders] = await Promise.all([
    populatedOrderQuery(
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    ),
    Order.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: orders.length,
    pagination: {
      totalOrders,
      currentPage: page,
      limit,
      totalPages: Math.ceil(totalOrders / limit),
    },
    data: { orders },
  });
});

/**
 * 10.5
 * PATCH /api/v1/orders/:orderId/status
 * Assigned Store Manager updates order lifecycle.
 */
export const updateOrderStatus = asyncHandler(async (req, res) => {
  validateObjectId(req.params.orderId, "order ID");

  const { status } = validateBody(
    updateOrderStatusSchema,
    req.body
  );

  const allowedTransitions = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["processing", "ready_for_delivery", "cancelled"],
    processing: ["ready_for_delivery", "out_for_delivery", "shipped"],
    ready_for_delivery: ["out_for_delivery", "delivered", "shipped"],
    out_for_delivery: ["delivered"],
    shipped: ["delivered"],
  };

  const session = await mongoose.startSession();

  let updatedOrderId;

  try {
    await session.withTransaction(async () => {
      const store = await getManagerStore(req.user._id);

      const order = await Order.findOne({
        _id: req.params.orderId,
        "items.store": store._id,
      }).session(session);

      if (!order) {
        throw new AppError("Order not found for your assigned store.", 404);
      }

      if (status === "cancelled" && order.paymentStatus === "paid") {
        throw new AppError(
          "Paid orders cannot be cancelled from the manager panel. Please process a refund flow.",
          400
        );
      }

      if (!allowedTransitions[order.status]?.includes(status)) {
        throw new AppError(
          `Cannot change order status from ${order.status} to ${status}.`,
          400
        );
      }

      if (status === "cancelled") {
        await restoreOrderStock(order, session);

        order.cancelledAt = new Date();
        if (!order.cancellationReason) {
          order.cancellationReason = "Cancelled by store manager.";
        }
      }

      order.status = status;

      if (status === "delivered") {
        order.deliveredAt = new Date();
      }

      await order.save({ session });

      updatedOrderId = order._id;
    });
  } finally {
    await session.endSession();
  }

  const populatedOrder = await populatedOrderQuery(
    Order.findById(updatedOrderId)
  );

  res.status(200).json({
    success: true,
    message: `Order status updated to ${status}.`,
    data: { order: populatedOrder },
  });
});

/**
 * 10.6–10.7
 * PATCH /api/v1/orders/:orderId/cancel
 * Customer can cancel pending or confirmed unpaid orders.
 * Inventory is restored in the same transaction.
 */
export const cancelOrder = asyncHandler(async (req, res) => {
  validateObjectId(req.params.orderId, "order ID");

  const { reason } = validateBody(
    cancelOrderSchema,
    req.body || {}
  );

  const session = await mongoose.startSession();

  let cancelledOrderId;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: req.params.orderId,
        customer: req.user._id,
      }).session(session);

      if (!order) {
        throw new AppError("Order not found.", 404);
      }

      if (!["pending", "confirmed"].includes(order.status)) {
        throw new AppError(
          "This order can no longer be cancelled.",
          400
        );
      }

      if (order.paymentStatus === "paid") {
        throw new AppError(
          "This order has already been paid. Contact support for cancellation and refund.",
          400
        );
      }

      await restoreOrderStock(order, session);

      order.status = "cancelled";
      order.cancellationReason = reason;
      order.cancelledAt = new Date();

      await order.save({ session });

      cancelledOrderId = order._id;
    });
  } finally {
    await session.endSession();
  }

  const order = await populatedOrderQuery(
    Order.findById(cancelledOrderId)
  );

  res.status(200).json({
    success: true,
    message: "Order cancelled and inventory restored successfully.",
    data: { order },
  });
});

/**
 * 10.8
 * GET /api/v1/orders/my
 * Customer order history.
 */
export const getMyOrders = asyncHandler(async (req, res) => {
  const page = Number.parseInt(req.query.page || "1", 10);
  const limit = Number.parseInt(req.query.limit || "10", 10);

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError("Page must be a positive integer.", 400);
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError("Limit must be between 1 and 100.", 400);
  }

  const filter = {
    customer: req.user._id,
  };

  const [orders, totalOrders] = await Promise.all([
    populatedOrderQuery(
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    ),
    Order.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: orders.length,
    pagination: {
      totalOrders,
      currentPage: page,
      limit,
      totalPages: Math.ceil(totalOrders / limit),
    },
    data: { orders },
  });
});
