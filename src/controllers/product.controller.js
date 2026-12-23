
import Product from "../models/Product.js";
import Store from "../models/Store.js";
import Category from "../models/Category.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { createUniqueSlug } from "../utils/slug.js";
import cloudinary, {
  isCloudinaryConfigured,
} from "../config/cloudinary.js";

const populateProduct = (query) =>
  query
    .populate("category", "name slug image")
    .populate("store", "name slug logo address contactPhone");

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

const getWritableStore = async (user, storeId) => {
  let store;

  if (user.role === "admin") {
    if (!storeId) {
      throw new AppError("Store ID is required for administrators.", 400);
    }

    store = await Store.findOne({
      _id: storeId,
      status: "active",
      isActive: true,
    });
  } else {
    store = await getManagerStore(user._id);
  }

  if (!store) {
    throw new AppError("Active store not found.", 404);
  }

  return store;
};

const ensureProductAccess = async (product, user) => {
  if (!product) {
    throw new AppError("Product not found.", 404);
  }

  if (user.role === "admin") return;

  if (user.role !== "manager") {
    throw new AppError("You do not have permission.", 403);
  }

  const store = await getManagerStore(user._id);

  if (product.store.toString() !== store._id.toString()) {
    throw new AppError(
      "You can only manage products belonging to your assigned store.",
      403
    );
  }
};

const ensureActiveCategory = async (categoryId) => {
  const category = await Category.findOne({
    _id: categoryId,
    isActive: true,
  });

  if (!category) {
    throw new AppError("Active category not found.", 404);
  }

  return category;
};

const uploadBufferToCloudinary = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "greenbasket/products",
        resource_type: "image",
        transformation: [
          { width: 1200, height: 1200, crop: "limit" },
          { quality: "auto", fetch_format: "auto" },
        ],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(buffer);
  });

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseOptionalNumber = (value, fieldName) => {
  if (value === undefined || value === "") return undefined;

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError(`${fieldName} must be a valid non-negative number.`, 400);
  }

  return parsed;
};

const isValidObjectId = (value) =>
  /^[a-f\d]{24}$/i.test(value);

/**
 * 8.1–8.7
 * GET /api/v1/products
 *
 * Search, filtering, sorting, and pagination.
 * Public route.
 */
export const getProducts = asyncHandler(async (req, res) => {
  const {
    search,
    category,
    store,
    minPrice,
    maxPrice,
    availability,
    available,
    sort = "newest",
  } = req.query;

  // Pagination
  const page = Number.parseInt(req.query.page || "1", 10);
  const limit = Number.parseInt(req.query.limit || "12", 10);

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError("Page must be a positive integer.", 400);
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError("Limit must be between 1 and 100.", 400);
  }

  // Search by product name, description, or brand.
  const filter = {
    isActive: true,
  };

  if (search && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

    filter.$or = [
      { name: searchRegex },
      { description: searchRegex },
      { brand: searchRegex },
    ];
  }

  // Category filter
  if (category) {
    if (!isValidObjectId(category)) {
      throw new AppError("Invalid category ID.", 400);
    }

    const activeCategory = await Category.findOne({
      _id: category,
      isActive: true,
    }).select("_id");

    if (!activeCategory) {
      throw new AppError("Active category not found.", 404);
    }

    filter.category = activeCategory._id;
  }

  // Only show products from active stores.
  const activeStoreIds = await Store.find({
    status: "active",
    isActive: true,
  }).distinct("_id");

  filter.store = { $in: activeStoreIds };

  // Store filter
  if (store) {
    if (!isValidObjectId(store)) {
      throw new AppError("Invalid store ID.", 400);
    }

    const selectedStoreIsActive = activeStoreIds.some(
      (id) => id.toString() === store
    );

    filter.store = selectedStoreIsActive
      ? { $in: [store] }
      : { $in: [] };
  }

  // Price range filter
  const minimumPrice = parseOptionalNumber(minPrice, "Minimum price");
  const maximumPrice = parseOptionalNumber(maxPrice, "Maximum price");

  if (
    minimumPrice !== undefined &&
    maximumPrice !== undefined &&
    minimumPrice > maximumPrice
  ) {
    throw new AppError(
      "Minimum price cannot be greater than maximum price.",
      400
    );
  }

  if (minimumPrice !== undefined || maximumPrice !== undefined) {
    filter.price = {};

    if (minimumPrice !== undefined) {
      filter.price.$gte = minimumPrice;
    }

    if (maximumPrice !== undefined) {
      filter.price.$lte = maximumPrice;
    }
  }

  // Availability filter
  const selectedAvailability =
    availability ??
    (available === "true"
      ? "in-stock"
      : available === "false"
        ? "out-of-stock"
        : "all");

  if (!["all", "in-stock", "out-of-stock"].includes(selectedAvailability)) {
    throw new AppError(
      "Availability must be all, in-stock, or out-of-stock.",
      400
    );
  }

  if (selectedAvailability === "in-stock") {
    filter.stock = { $gt: 0 };
  } else if (selectedAvailability === "out-of-stock") {
    filter.stock = 0;
  }

  // Sorting: allow only predefined fields.
  const sortOptions = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    price_asc: { price: 1 },
    price_desc: { price: -1 },
    name_asc: { name: 1 },
    name_desc: { name: -1 },
  };

  if (!Object.prototype.hasOwnProperty.call(sortOptions, sort)) {
    throw new AppError(
      "Invalid sort option. Use newest, oldest, price_asc, price_desc, name_asc, or name_desc.",
      400
    );
  }

  const skip = (page - 1) * limit;

  // Total count and paginated product query.
  const [totalProducts, products] = await Promise.all([
    Product.countDocuments(filter),
    populateProduct(
      Product.find(filter)
        .sort(sortOptions[sort])
        .skip(skip)
        .limit(limit)
    ),
  ]);

  const totalPages = Math.ceil(totalProducts / limit);

  res.status(200).json({
    success: true,
    count: products.length,
    pagination: {
      totalProducts,
      totalPages,
      currentPage: page,
      limit,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
    filters: {
      search: search?.trim() || null,
      category: category || null,
      store: store || null,
      minPrice: minimumPrice ?? null,
      maxPrice: maximumPrice ?? null,
      availability: selectedAvailability,
      sort,
    },
    data: { products },
  });
});

/**
 * POST /api/v1/products
 * Admin and Store Manager
 */
export const createProduct = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    sku,
    storeId,
    categoryId,
    price,
    compareAtPrice,
    unit,
    stock,
    lowStockThreshold,
    brand,
    isFeatured,
  } = req.body;

  const store = await getWritableStore(req.user, storeId);

  await ensureActiveCategory(categoryId);

  const normalizedSku = sku.trim().toUpperCase();

  const existingSku = await Product.findOne({
    store: store._id,
    sku: normalizedSku,
  });

  if (existingSku) {
    throw new AppError(
      "A product with this SKU already exists in this store.",
      409
    );
  }

  const slug = await createUniqueSlug(Product, name);

  const product = await Product.create({
    name,
    slug,
    description,
    sku: normalizedSku,
    store: store._id,
    category: categoryId,
    price,
    compareAtPrice: compareAtPrice ?? null,
    unit: unit || "piece",
    stock,
    lowStockThreshold: lowStockThreshold ?? 5,
    brand: brand || "",
    isFeatured: isFeatured ?? false,
  });

  const populatedProduct = await populateProduct(
    Product.findById(product._id)
  );

  res.status(201).json({
    success: true,
    message: "Product created successfully.",
    data: { product: populatedProduct },
  });
});

/**
 * GET /api/v1/products/mine
 * Store Manager
 */
export const getMyProducts = asyncHandler(async (req, res) => {
  const store = await getManagerStore(req.user._id);

  const products = await populateProduct(
    Product.find({ store: store._id }).sort({ createdAt: -1 })
  );

  res.status(200).json({
    success: true,
    count: products.length,
    data: { products },
  });
});

/**
 * GET /api/v1/products/:productId
 * Public
 */
export const getProductById = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.productId)) {
    throw new AppError("Invalid product ID.", 400);
  }

  const product = await populateProduct(
    Product.findOne({
      _id: req.params.productId,
      isActive: true,
    })
  );

  if (!product) {
    throw new AppError("Product not found.", 404);
  }

  res.status(200).json({
    success: true,
    data: { product },
  });
});

/**
 * PATCH /api/v1/products/:productId
 * Admin and assigned Store Manager
 */
export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.productId);

  await ensureProductAccess(product, req.user);

  const updates = { ...req.validatedBody };

  if (updates.categoryId) {
    await ensureActiveCategory(updates.categoryId);
    updates.category = updates.categoryId;
    delete updates.categoryId;
  }

  if (updates.sku) {
    updates.sku = updates.sku.trim().toUpperCase();

    const duplicateSku = await Product.findOne({
      _id: { $ne: product._id },
      store: product.store,
      sku: updates.sku,
    });

    if (duplicateSku) {
      throw new AppError(
        "Another product already uses this SKU in this store.",
        409
      );
    }
  }

  if (updates.name && updates.name !== product.name) {
    updates.slug = await createUniqueSlug(
      Product,
      updates.name,
      product._id
    );
  }

  const nextPrice =
    updates.price !== undefined ? updates.price : product.price;

  const nextCompareAtPrice =
    updates.compareAtPrice !== undefined
      ? updates.compareAtPrice
      : product.compareAtPrice;

  if (
    nextCompareAtPrice !== null &&
    nextCompareAtPrice !== undefined &&
    nextCompareAtPrice <= nextPrice
  ) {
    throw new AppError(
      "Compare-at price must be greater than selling price.",
      400
    );
  }

  Object.assign(product, updates);

  await product.save();

  const populatedProduct = await populateProduct(
    Product.findById(product._id)
  );

  res.status(200).json({
    success: true,
    message: "Product updated successfully.",
    data: { product: populatedProduct },
  });
});

/**
 * DELETE /api/v1/products/:productId
 * Admin and assigned Store Manager
 */
export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.productId);

  await ensureProductAccess(product, req.user);

  product.isActive = false;
  product.isFeatured = false;

  await product.save();

  res.status(200).json({
    success: true,
    message: "Product deactivated successfully.",
  });
});

/**
 * POST /api/v1/products/:productId/images
 * Admin and assigned Store Manager
 */
export const uploadProductImagesController = asyncHandler(
  async (req, res) => {
    const product = await Product.findById(req.params.productId);

    await ensureProductAccess(product, req.user);

    if (!req.files || req.files.length === 0) {
      throw new AppError("Please select at least one image.", 400);
    }

    if (!isCloudinaryConfigured()) {
      throw new AppError(
        "Cloudinary is not configured. Please set the Cloudinary environment variables.",
        503
      );
    }

    if (product.images.length + req.files.length > 8) {
      throw new AppError(
        "A product can have a maximum of 8 images.",
        400
      );
    }

    const uploadedImages = [];

    for (const file of req.files) {
      const result = await uploadBufferToCloudinary(file.buffer);
      uploadedImages.push(result.secure_url);
    }

    product.images.push(...uploadedImages);
    await product.save();

    res.status(200).json({
      success: true,
      message: "Product images uploaded successfully.",
      data: {
        images: product.images,
        productId: product._id,
      },
    });
  }
);

/**
 * DELETE /api/v1/products/:productId/images
 * Admin and assigned Store Manager
 */
export const removeProductImage = asyncHandler(async (req, res) => {
  const { imageUrl } = req.body;

  if (!imageUrl || typeof imageUrl !== "string") {
    throw new AppError("Image URL is required.", 400);
  }

  const product = await Product.findById(req.params.productId);

  await ensureProductAccess(product, req.user);

  if (!product.images.includes(imageUrl)) {
    throw new AppError("Image not found in this product.", 404);
  }

  product.images = product.images.filter((image) => image !== imageUrl);
  await product.save();

  res.status(200).json({
    success: true,
    message: "Product image removed successfully.",
    data: { images: product.images },
  });
});
