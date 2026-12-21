
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";
import Store from "../models/Store.js";
import "../models/Category.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

import {
  addCartItemSchema,
  updateCartItemSchema,
  cartProductIdSchema,
} from "../validators/cart.validator.js";

const productPopulate = {
  path: "product",
  select:
    "name slug sku price compareAtPrice unit images stock isActive store category",
  populate: [
    {
      path: "store",
      select: "name slug logo status isActive",
    },
    {
      path: "category",
      select: "name slug image",
    },
  ],
};

const getOrCreateCart = async (userId) => {
  let cart = await Cart.findOne({ user: userId });

  if (cart) return cart;

  try {
    cart = await Cart.create({
      user: userId,
      items: [],
    });

    return cart;
  } catch (error) {
    // Handle simultaneous first-time cart creation.
    if (error.code === 11000) {
      const existingCart = await Cart.findOne({ user: userId });

      if (existingCart) {
        return existingCart;
      }

      throw error;
    }

    throw error;
  }
};

const getActiveProduct = async (productId) => {
  const product = await Product.findOne({
    _id: productId,
    isActive: true,
  }).populate("store", "status isActive");

  if (!product) {
    throw new AppError("Product not found or unavailable.", 404);
  }

  if (
    !product.store ||
    product.store.status !== "active" ||
    !product.store.isActive
  ) {
    throw new AppError("This product's store is not active.", 400);
  }

  return product;
};

const validateQuantityAgainstStock = (quantity, stock) => {
  if (quantity > stock) {
    throw new AppError(
      `Only ${stock} item(s) are currently available in stock.`,
      400
    );
  }
};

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

const validateProductId = (productId) => {
  const result = cartProductIdSchema.safeParse(productId);

  if (!result.success) {
    throw new AppError("Invalid product ID.", 400);
  }

  return result.data;
};

const buildCartResponse = async (cart) => {
  const populatedCart = await Cart.findById(cart._id).populate(
    productPopulate
  );

  if (!populatedCart) {
    throw new AppError("Cart not found.", 404);
  }

  const items = [];
  let subtotal = 0;
  let totalItems = 0;

  for (const item of populatedCart.items || []) {
    const product = item.product;

    const storeIsActive =
      product?.store?.status === "active" &&
      product?.store?.isActive === true;

    const isAvailable =
      Boolean(product) &&
      product.isActive === true &&
      storeIsActive &&
      product.stock >= item.quantity;

    const unitPrice = product?.price ?? 0;
    const lineSubtotal = product ? unitPrice * item.quantity : 0;

    subtotal += lineSubtotal;
    totalItems += item.quantity;

    items.push({
      product,
      quantity: item.quantity,
      unitPrice,
      lineSubtotal,
      isAvailable,
      availableStock: product?.stock ?? 0,
    });
  }

  return {
    _id: populatedCart._id,
    items,
    totalItems,
    subtotal: Number(subtotal.toFixed(2)),
    itemCount: items.length,
    updatedAt: populatedCart.updatedAt,
  };
};

/**
 * GET /api/v1/cart
 * Customer: get own cart
 */
export const getCart = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  const cartData = await buildCartResponse(cart);

  res.status(200).json({
    success: true,
    message: "Cart retrieved successfully.",
    data: { cart: cartData },
  });
});

/**
 * POST /api/v1/cart/items
 * Customer: add item or increase existing quantity
 */
export const addCartItem = asyncHandler(async (req, res) => {
  const { productId, quantity } = validateBody(
    addCartItemSchema,
    req.body
  );

  const product = await getActiveProduct(productId);

  const cart = await getOrCreateCart(req.user._id);

  const existingItem = cart.items.find(
    (item) => item.product?.toString() === productId
  );

  const newQuantity = existingItem
    ? existingItem.quantity + quantity
    : quantity;

  validateQuantityAgainstStock(newQuantity, product.stock);

  if (existingItem) {
    existingItem.quantity = newQuantity;
  } else {
    cart.items.push({
      product: product._id,
      quantity,
    });
  }

  await cart.save();

  const cartData = await buildCartResponse(cart);

  res.status(200).json({
    success: true,
    message: existingItem
      ? "Cart item quantity increased successfully."
      : "Product added to cart successfully.",
    data: { cart: cartData },
  });
});

/**
 * PATCH /api/v1/cart/items/:productId
 * Customer: set an item's quantity
 *
 * Send a smaller quantity to decrease it,
 * or a larger quantity to increase it.
 */
export const updateCartItem = asyncHandler(async (req, res) => {
  const productId = validateProductId(req.params.productId);

  const { quantity } = validateBody(
    updateCartItemSchema,
    req.body
  );

  const product = await getActiveProduct(productId);

  validateQuantityAgainstStock(quantity, product.stock);

  const cart = await Cart.findOne({
    user: req.user._id,
  });

  if (!cart) {
    throw new AppError("Cart not found.", 404);
  }

  const item = cart.items.find(
    (cartItem) => cartItem.product?.toString() === productId
  );

  if (!item) {
    throw new AppError("Product is not in your cart.", 404);
  }

  item.quantity = quantity;

  await cart.save();

  const cartData = await buildCartResponse(cart);

  res.status(200).json({
    success: true,
    message: "Cart quantity updated successfully.",
    data: { cart: cartData },
  });
});

/**
 * DELETE /api/v1/cart/items/:productId
 * Customer: remove one item
 */
export const removeCartItem = asyncHandler(async (req, res) => {
  const productId = validateProductId(req.params.productId);

  const cart = await Cart.findOne({
    user: req.user._id,
  });

  if (!cart) {
    throw new AppError("Cart not found.", 404);
  }

  const originalLength = cart.items.length;

  cart.items = cart.items.filter(
    (item) => item.product?.toString() !== productId
  );

  if (cart.items.length === originalLength) {
    throw new AppError("Product is not in your cart.", 404);
  }

  await cart.save();

  const cartData = await buildCartResponse(cart);

  res.status(200).json({
    success: true,
    message: "Product removed from cart successfully.",
    data: { cart: cartData },
  });
});

/**
 * DELETE /api/v1/cart
 * Customer: clear all items from own cart
 */
export const clearCart = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);

  cart.items = [];

  await cart.save();

  const cartData = await buildCartResponse(cart);

  res.status(200).json({
    success: true,
    message: "Cart cleared successfully.",
    data: { cart: cartData },
  });
});
