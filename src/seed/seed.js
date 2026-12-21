
import "dotenv/config";
import dns from "node:dns";

import connectDB from "../config/db.js";
import { Category } from "../models/index.js";

try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (error) {
  console.error("DNS configuration failed:", error.message);
}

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
    name: "Meat & Fish",
    slug: "meat-fish",
    description: "Fresh meat and fish products.",
    displayOrder: 4,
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

const seedDatabase = async () => {
  try {
    await connectDB();

    for (const category of categories) {
      await Category.updateOne(
        { slug: category.slug },
        { $setOnInsert: category },
        { upsert: true }
      );
    }

    console.log("Initial grocery categories seeded successfully.");

    const totalCategories = await Category.countDocuments();

    console.log(`Total categories in database: ${totalCategories}`);

    process.exitCode = 0;
  } catch (error) {
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  } finally {
    const mongoose = await import("mongoose");
    await mongoose.default.disconnect();
  }
};

seedDatabase();
