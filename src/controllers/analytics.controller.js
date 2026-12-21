
import mongoose from "mongoose";

import User from "../models/User.js";
import Store from "../models/Store.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";

import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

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

const getSixMonthStart = () => {
  const date = new Date();
  date.setUTCDate(1);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCMonth(date.getUTCMonth() - 5);
  return date;
};

const getMonthLabels = () => {
  const labels = [];
  const current = new Date();

  for (let i = 5; i >= 0; i -= 1) {
    const date = new Date(
      Date.UTC(
        current.getUTCFullYear(),
        current.getUTCMonth() - i,
        1
      )
    );

    labels.push({
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      label: date.toLocaleString("en-US", {
        month: "short",
        timeZone: "UTC",
      }),
    });
  }

  return labels;
};

const createOrderStatusPipeline = (match = {}) => [
  { $match: match },
  {
    $group: {
      _id: "$status",
      count: { $sum: 1 },
    },
  },
];

const createMonthlySalesPipeline = (match = {}) => [
  {
    $match: {
      ...match,
      paymentStatus: "paid",
      createdAt: { $gte: getSixMonthStart() },
    },
  },
  {
    $group: {
      _id: {
        year: { $year: "$createdAt" },
        month: { $month: "$createdAt" },
      },
      revenue: { $sum: "$totalAmount" },
      orders: { $sum: 1 },
    },
  },
  {
    $sort: {
      "_id.year": 1,
      "_id.month": 1,
    },
  },
];

const createStoreMonthlySalesPipeline = (storeId) => [
  {
    $match: {
      paymentStatus: "paid",
      createdAt: { $gte: getSixMonthStart() },
      "items.store": storeId,
    },
  },
  { $unwind: "$items" },
  {
    $match: {
      "items.store": storeId,
    },
  },
  {
    $group: {
      _id: {
        year: { $year: "$createdAt" },
        month: { $month: "$createdAt" },
      },
      revenue: {
        $sum: {
          $multiply: [
            "$items.unitPrice",
            "$items.quantity",
          ],
        },
      },
      itemsSold: { $sum: "$items.quantity" },
      orders: { $addToSet: "$_id" },
    },
  },
  {
    $project: {
      _id: 1,
      revenue: 1,
      itemsSold: 1,
      orders: { $size: "$orders" },
    },
  },
  {
    $sort: {
      "_id.year": 1,
      "_id.month": 1,
    },
  },
];

const createStoreOrderStatusPipeline = (storeId) => [
  {
    $match: {
      "items.store": storeId,
    },
  },
  {
    $group: {
      _id: {
        orderId: "$_id",
        status: "$status",
      },
    },
  },
  {
    $group: {
      _id: "$_id.status",
      count: { $sum: 1 },
    },
  },
];

const normalizeOrderStatuses = (results) => {
  const counts = Object.fromEntries(
    ORDER_STATUSES.map((status) => [status, 0])
  );

  for (const item of results) {
    if (item._id && Object.hasOwn(counts, item._id)) {
      counts[item._id] = item.count;
    }
  }

  return counts;
};

const formatMonthlySales = (results) => {
  const labels = getMonthLabels();

  const salesMap = new Map(
    results.map((item) => [
      `${item._id.year}-${item._id.month}`,
      item,
    ])
  );

  return labels.map((month) => {
    const key = `${month.year}-${month.month}`;
    const record = salesMap.get(key);

    return {
      year: month.year,
      month: month.month,
      label: month.label,
      revenue: Number((record?.revenue || 0).toFixed(2)),
      orders: record?.orders || 0,
      itemsSold: record?.itemsSold || 0,
    };
  });
};

const getAdminMonthlySales = async () => {
  const results = await Order.aggregate(
    createMonthlySalesPipeline()
  );

  return formatMonthlySales(results);
};

const getStoreMonthlySales = async (storeId) => {
  const results = await Order.aggregate(
    createStoreMonthlySalesPipeline(storeId)
  );

  return formatMonthlySales(results);
};

/**
 * 12.1, 12.4, 12.5, 12.6, 12.7
 *
 * GET /api/v1/analytics/admin
 *
 * Admin dashboard overview.
 */
export const getAdminDashboard = asyncHandler(
  async (req, res) => {
    const [
      totalUsers,
      totalCustomers,
      totalManagers,
      totalStores,
      activeStores,
      totalProducts,
      activeProducts,
      totalOrders,
      paidRevenue,
      pendingPayments,
      orderStatusResults,
      monthlySales,
      recentOrders,
      topProducts,
    ] = await Promise.all([
      User.countDocuments(),

      User.countDocuments({ role: "customer" }),

      User.countDocuments({ role: "manager" }),

      Store.countDocuments(),

      Store.countDocuments({
        status: "active",
        isActive: true,
      }),

      Product.countDocuments(),

      Product.countDocuments({ isActive: true }),

      Order.countDocuments(),

      Order.aggregate([
        {
          $match: {
            paymentStatus: "paid",
          },
        },
        {
          $group: {
            _id: null,
            revenue: { $sum: "$totalAmount" },
          },
        },
      ]),

      Payment.countDocuments({
        status: { $in: ["initiated", "pending"] },
      }),

      Order.aggregate(createOrderStatusPipeline()),

      getAdminMonthlySales(),

      Order.find()
        .sort({ createdAt: -1 })
        .limit(8)
        .populate("customer", "name email")
        .select(
          "orderNumber customer totalAmount status paymentStatus createdAt"
        )
        .lean(),

      Order.aggregate([
        {
          $match: {
            paymentStatus: "paid",
          },
        },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.product",
            productName: { $first: "$items.productName" },
            productImage: { $first: "$items.productImage" },
            quantitySold: { $sum: "$items.quantity" },
            revenue: {
              $sum: {
                $multiply: [
                  "$items.unitPrice",
                  "$items.quantity",
                ],
              },
            },
          },
        },
        { $sort: { quantitySold: -1 } },
        { $limit: 5 },
      ]),
    ]);

    const orderStatuses = normalizeOrderStatuses(
      orderStatusResults
    );

    const revenue = paidRevenue[0]?.revenue || 0;

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalUsers,
          totalCustomers,
          totalManagers,
          totalStores,
          activeStores,
          totalProducts,
          activeProducts,
          totalOrders,
          totalRevenue: Number(revenue.toFixed(2)),
          pendingPayments,
        },
        orderStatuses,
        monthlySales,
        recentOrders,
        topProducts,
      },
    });
  }
);

/**
 * 12.2, 12.4, 12.5, 12.6, 12.7
 *
 * GET /api/v1/analytics/manager
 *
 * Store Manager dashboard.
 * All order analytics are restricted to the assigned store.
 */
export const getManagerDashboard = asyncHandler(
  async (req, res) => {
    const store = await Store.findOne({
      manager: req.user._id,
    }).lean();

    if (!store) {
      throw new AppError(
        "You do not have an assigned store.",
        404
      );
    }

    const storeId = new mongoose.Types.ObjectId(
      store._id
    );

    const [
      totalProducts,
      activeProducts,
      lowStockProducts,
      outOfStockProducts,
      totalOrders,
      paidRevenue,
      orderStatusResults,
      monthlySales,
      recentOrders,
      topProducts,
    ] = await Promise.all([
      Product.countDocuments({
        store: storeId,
      }),

      Product.countDocuments({
        store: storeId,
        isActive: true,
      }),

      Product.countDocuments({
        store: storeId,
        isActive: true,
        $expr: {
          $and: [
            { $gt: ["$stock", 0] },
            {
              $lte: [
                "$stock",
                "$lowStockThreshold",
              ],
            },
          ],
        },
      }),

      Product.countDocuments({
        store: storeId,
        isActive: true,
        stock: 0,
      }),

      Order.countDocuments({
        "items.store": storeId,
      }),

      Order.aggregate([
        {
          $match: {
            "items.store": storeId,
            paymentStatus: "paid",
          },
        },
        { $unwind: "$items" },
        {
          $match: {
            "items.store": storeId,
          },
        },
        {
          $group: {
            _id: null,
            revenue: {
              $sum: {
                $multiply: [
                  "$items.unitPrice",
                  "$items.quantity",
                ],
              },
            },
          },
        },
      ]),

      Order.aggregate(
        createStoreOrderStatusPipeline(storeId)
      ),

      getStoreMonthlySales(storeId),

      Order.find({
        "items.store": storeId,
      })
        .sort({ createdAt: -1 })
        .limit(8)
        .populate("customer", "name email")
        .select(
          "orderNumber customer items totalAmount status paymentStatus createdAt"
        )
        .lean(),

      Order.aggregate([
        {
          $match: {
            "items.store": storeId,
            paymentStatus: "paid",
          },
        },
        { $unwind: "$items" },
        {
          $match: {
            "items.store": storeId,
          },
        },
        {
          $group: {
            _id: "$items.product",
            productName: { $first: "$items.productName" },
            productImage: { $first: "$items.productImage" },
            quantitySold: { $sum: "$items.quantity" },
            revenue: {
              $sum: {
                $multiply: [
                  "$items.unitPrice",
                  "$items.quantity",
                ],
              },
            },
          },
        },
        { $sort: { quantitySold: -1 } },
        { $limit: 5 },
      ]),
    ]);

    const orderStatuses = normalizeOrderStatuses(
      orderStatusResults
    );

    const revenue = paidRevenue[0]?.revenue || 0;

    res.status(200).json({
      success: true,
      data: {
        store: {
          _id: store._id,
          name: store.name,
          slug: store.slug,
          status: store.status,
          isActive: store.isActive,
        },
        overview: {
          totalProducts,
          activeProducts,
          lowStockProducts,
          outOfStockProducts,
          totalOrders,
          totalRevenue: Number(revenue.toFixed(2)),
        },
        orderStatuses,
        monthlySales,
        recentOrders,
        topProducts,
      },
    });
  }
);

/**
 * 12.3, 12.6, 12.7
 *
 * GET /api/v1/analytics/customer
 *
 * Customer dashboard overview.
 */
export const getCustomerDashboard = asyncHandler(
  async (req, res) => {
    const customerId = req.user._id;

    const [
      totalOrders,
      paidOrders,
      pendingOrders,
      deliveredOrders,
      cancelledOrders,
      totalSpent,
      recentOrders,
      monthlyOrders,
    ] = await Promise.all([
      Order.countDocuments({
        customer: customerId,
      }),

      Order.countDocuments({
        customer: customerId,
        paymentStatus: "paid",
      }),

      Order.countDocuments({
        customer: customerId,
        status: {
          $in: ["pending", "confirmed", "processing", "shipped"],
        },
      }),

      Order.countDocuments({
        customer: customerId,
        status: "delivered",
      }),

      Order.countDocuments({
        customer: customerId,
        status: "cancelled",
      }),

      Order.aggregate([
        {
          $match: {
            customer: customerId,
            paymentStatus: "paid",
          },
        },
        {
          $group: {
            _id: null,
            totalSpent: {
              $sum: "$totalAmount",
            },
          },
        },
      ]),

      Order.find({
        customer: customerId,
      })
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          "orderNumber items totalAmount status paymentStatus createdAt"
        )
        .lean(),

      Order.aggregate([
        {
          $match: {
            customer: customerId,
            createdAt: {
              $gte: getSixMonthStart(),
            },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            orders: { $sum: 1 },
          },
        },
        {
          $sort: {
            "_id.year": 1,
            "_id.month": 1,
          },
        },
      ]),
    ]);

    const spending = totalSpent[0]?.totalSpent || 0;

    const orderHistory = getMonthLabels().map((month) => {
      const record = monthlyOrders.find(
        (item) =>
          item._id.year === month.year &&
          item._id.month === month.month
      );

      return {
        year: month.year,
        month: month.month,
        label: month.label,
        orders: record?.orders || 0,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalOrders,
          paidOrders,
          pendingOrders,
          deliveredOrders,
          cancelledOrders,
          totalSpent: Number(spending.toFixed(2)),
        },
        orderHistory,
        recentOrders,
      },
    });
  }
);
