import "dotenv/config";

import crypto from "node:crypto";
import dns from "node:dns";

import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import { Category, Product, Store, User } from "../models/index.js";

try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (error) {
  console.error("DNS configuration failed:", error.message);
}

const DEMO_MANAGER_EMAIL = "demo.manager@greenbasket.local";
const DEMO_STORE_SLUG = "greenbasket-demo";

const categories = [
  {
    name: "Fruits",
    slug: "fruits",
    description: "Fresh seasonal fruits.",
    displayOrder: 1,
  },
  {
    name: "Vegetables",
    slug: "vegetables",
    description: "Fresh vegetables and greens.",
    displayOrder: 2,
  },
  {
    name: "Dairy & Eggs",
    slug: "dairy-eggs",
    description: "Milk, dairy products, and eggs.",
    displayOrder: 3,
  },
  {
    name: "Bakery",
    slug: "bakery",
    description: "Bread and bakery products.",
    displayOrder: 5,
  },
  {
    name: "Beverages",
    slug: "beverages",
    description: "Drinks and beverages.",
    displayOrder: 6,
  },
  {
    name: "Snacks",
    slug: "snacks",
    description: "Snacks and packaged foods.",
    displayOrder: 7,
  },
  {
    name: "Household",
    slug: "household",
    description: "Daily household essentials.",
    displayOrder: 8,
  },
];

const products = [
  {
    name: "Banana",
    slug: "banana",
    sku: "GB-DEMO-001",
    categorySlug: "fruits",
    description: "Ripe, sweet bananas packed with natural energy.",
    price: 60,
    compareAtPrice: 75,
    unit: "kg",
    stock: 80,
    isFeatured: true,
  },
  {
    name: "Red Apple",
    slug: "red-apple",
    sku: "GB-DEMO-002",
    categorySlug: "fruits",
    description: "Crisp red apples, perfect for a healthy snack.",
    price: 180,
    compareAtPrice: 220,
    unit: "kg",
    stock: 45,
    isFeatured: true,
  },
  {
    name: "Mango",
    slug: "mango",
    sku: "GB-DEMO-003",
    categorySlug: "fruits",
    description: "Seasonal mangoes with a rich, sweet flavour.",
    price: 220,
    unit: "kg",
    stock: 30,
    isFeatured: false,
  },
  {
    name: "Tomato",
    slug: "tomato",
    sku: "GB-DEMO-004",
    categorySlug: "vegetables",
    description: "Fresh tomatoes for salads, curries, and sauces.",
    price: 80,
    compareAtPrice: 100,
    unit: "kg",
    stock: 60,
    isFeatured: true,
  },
  {
    name: "Potato",
    slug: "potato",
    sku: "GB-DEMO-005",
    categorySlug: "vegetables",
    description: "Versatile potatoes sourced from local farms.",
    price: 55,
    unit: "kg",
    stock: 120,
    isFeatured: false,
  },
  {
    name: "Spinach",
    slug: "spinach",
    sku: "GB-DEMO-006",
    categorySlug: "vegetables",
    description: "Tender green spinach bunches, washed and ready.",
    price: 70,
    unit: "bunch",
    stock: 25,
    isFeatured: false,
  },
  {
    name: "Fresh Milk",
    slug: "fresh-milk",
    sku: "GB-DEMO-007",
    categorySlug: "dairy-eggs",
    description: "Farm-fresh full-cream milk in a sealed one-litre pack.",
    price: 120,
    compareAtPrice: 140,
    unit: "1 L",
    stock: 50,
    isFeatured: true,
  },
  {
    name: "Chicken Eggs",
    slug: "chicken-eggs",
    sku: "GB-DEMO-008",
    categorySlug: "dairy-eggs",
    description: "Clean, graded chicken eggs in a dozen-pack tray.",
    price: 160,
    unit: "dozen",
    stock: 40,
    isFeatured: false,
  },
  {
    name: "Whole Wheat Bread",
    slug: "whole-wheat-bread",
    sku: "GB-DEMO-009",
    categorySlug: "bakery",
    description: "Soft whole wheat bread baked fresh each morning.",
    price: 90,
    unit: "loaf",
    stock: 35,
    isFeatured: false,
  },
  {
    name: "Orange Juice",
    slug: "orange-juice",
    sku: "GB-DEMO-010",
    categorySlug: "beverages",
    description: "Refreshing orange juice with no added sugar.",
    price: 150,
    unit: "1 L",
    stock: 28,
    isFeatured: false,
  },
  {
    name: "Roasted Almonds",
    slug: "roasted-almonds",
    sku: "GB-DEMO-011",
    categorySlug: "snacks",
    description: "Lightly salted roasted almonds in a resealable pack.",
    price: 350,
    unit: "200 g",
    stock: 20,
    isFeatured: false,
  },
  {
    name: "Dish Wash Liquid",
    slug: "dish-wash-liquid",
    sku: "GB-DEMO-012",
    categorySlug: "household",
    description: "Effective dish wash liquid that is gentle on hands.",
    price: 180,
    unit: "500 ml",
    stock: 60,
    isFeatured: false,
  },
];

const seedDemoData = async () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seeding is disabled when NODE_ENV=production.");
  }

  await connectDB();

  for (const category of categories) {
    await Category.updateOne(
      { slug: category.slug },
      { $setOnInsert: category },
      { upsert: true }
    );
  }

  const categoryDocs = await Category.find({
    slug: { $in: categories.map((category) => category.slug) },
  });

  const categoryIds = new Map(
    categoryDocs.map((category) => [category.slug, category._id])
  );

  let manager = await User.findOne({ email: DEMO_MANAGER_EMAIL });

  if (manager && manager.role !== "manager") {
    throw new Error(
      "The demo manager email already belongs to a non-manager account. No changes were made."
    );
  }

  let generatedPassword = "";

  if (!manager) {
    const configuredPassword = process.env.DEMO_MANAGER_PASSWORD;
    const password =
      configuredPassword || crypto.randomBytes(18).toString("base64url");

    if (!configuredPassword) {
      generatedPassword = password;
    }

    manager = await User.create({
      name: "Demo Store Manager",
      email: DEMO_MANAGER_EMAIL,
      passwordHash: await bcrypt.hash(password, 12),
      role: "manager",
      authProvider: "local",
      isActive: true,
      isEmailVerified: true,
    });
  }

  let store = await Store.findOne({ slug: DEMO_STORE_SLUG });

  if (!store) {
    store = await Store.create({
      name: "GreenBasket Demo Store",
      slug: DEMO_STORE_SLUG,
      description: "A sample store of fresh groceries for local development.",
      manager: manager._id,
      logo: "",
      address: {
        street: "1 Green Basket Lane",
        city: "Dhaka",
        district: "Dhaka",
        postalCode: "1000",
      },
      contactPhone: "",
      status: "active",
      isActive: true,
    });
  }

  let insertedProducts = 0;

  for (const item of products) {
    const category = categoryIds.get(item.categorySlug);

    if (!category) {
      continue;
    }

    const { categorySlug, ...productData } = item;

    const result = await Product.updateOne(
      { store: store._id, slug: item.slug },
      {
        $setOnInsert: {
          ...productData,
          store: store._id,
          category,
          images: [],
          lowStockThreshold: 5,
          isActive: true,
        },
      },
      { upsert: true }
    );

    if (result.upsertedCount > 0) {
      insertedProducts += 1;
    }
  }

  const totalProducts = await Product.countDocuments({
    store: store._id,
  });

  console.log("GreenBasket development demo data is ready.");
  console.log(`Demo store: ${store.name}`);
  console.log(
    `Products in demo store: ${totalProducts} (${insertedProducts} newly added).`
  );
  console.log(`Demo manager email: ${DEMO_MANAGER_EMAIL}`);

  if (generatedPassword) {
    console.log(`Demo manager one-time password: ${generatedPassword}`);
  }
};

try {
  await seedDemoData();
} catch (error) {
  console.error("Demo data seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
