
import mongoose from "mongoose";

import Order from "../models/Order.js";
import Payment from "../models/Payment.js";

import getStripeClient from "../config/stripe.js";

import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

export const createCheckoutSession = asyncHandler(
  async (req, res) => {
    const { orderId } = req.body;

    if (!mongoose.isValidObjectId(orderId)) {
      throw new AppError("Invalid order ID.", 400);
    }

    if (!process.env.CLIENT_URL) {
      throw new AppError("Client URL is not configured.", 500);
    }

    const order = await Order.findOne({
      _id: orderId,
      customer: req.user._id,
    });

    if (!order) {
      throw new AppError("Order not found.", 404);
    }

    if (order.status === "cancelled") {
      throw new AppError("Cancelled orders cannot be paid.", 400);
    }

    if (!["pending", "confirmed"].includes(order.status)) {
      throw new AppError(
        "This order is not eligible for payment.",
        400
      );
    }

    if (order.paymentStatus === "paid") {
      throw new AppError(
        "This order has already been paid.",
        400
      );
    }

    if (order.paymentStatus === "refunded") {
      throw new AppError(
        "This order has already been refunded.",
        400
      );
    }

    const amount = Number(order.totalAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError("Invalid order payment amount.", 400);
    }

    // BDT uses two decimal places.
    const amountInMinorUnit = Math.round(amount * 100);

    if (amountInMinorUnit <= 0) {
      throw new AppError(
        "Payment amount must be greater than zero.",
        400
      );
    }

    const currency = (
      process.env.STRIPE_CURRENCY || "bdt"
    ).toLowerCase();

    if (!/^[a-z]{3}$/.test(currency)) {
      throw new AppError(
        "Invalid Stripe currency configuration.",
        500
      );
    }

    const stripe = getStripeClient();

    const payment = await Payment.create({
      order: order._id,
      customer: req.user._id,
      provider: "stripe",
      amount,
      currency: currency.toUpperCase(),
      status: "initiated",
    });

    try {
      const clientUrl = process.env.CLIENT_URL.replace(/\/$/, "");

      const session = await stripe.checkout.sessions.create({
        mode: "payment",

        // Payment methods are managed through Stripe Dashboard.
        // Do not pass the deprecated payment_method_types parameter.

        customer_email: req.user.email,

        line_items: [
          {
            price_data: {
              currency,
              product_data: {
                name: `GreenBasket Order ${order.orderNumber}`,
                description: `Grocery order containing ${order.items.length} item(s).`,
              },
              unit_amount: amountInMinorUnit,
            },
            quantity: 1,
          },
        ],

        metadata: {
          orderId: order._id.toString(),
          paymentId: payment._id.toString(),
          customerId: req.user._id.toString(),
        },

        payment_intent_data: {
          metadata: {
            orderId: order._id.toString(),
            paymentId: payment._id.toString(),
            customerId: req.user._id.toString(),
          },
        },

        success_url:
          `${clientUrl}/payment/success` +
          `?payment_id=${payment._id}` +
          "&session_id={CHECKOUT_SESSION_ID}",

        cancel_url:
          `${clientUrl}/payment/cancel` +
          `?orderId=${order._id}` +
          `&payment_id=${payment._id}`,
      });

      payment.gatewaySessionId = session.id;
      payment.status = "pending";
      payment.gatewayResponse = {
        sessionId: session.id,
        checkoutUrl: session.url,
      };

      await payment.save();

      // Update the order only after Stripe successfully creates
      // the Checkout Session.
      order.paymentStatus = "pending";
      await order.save();

      res.status(201).json({
        success: true,
        message: "Stripe checkout session created successfully.",
        data: {
          paymentId: payment._id,
          orderId: order._id,
          sessionId: session.id,
          checkoutUrl: session.url,
          amount,
          currency: currency.toUpperCase(),
        },
      });
    } catch (error) {
      payment.status = "failed";
      payment.gatewayResponse = {
        error: error.message,
      };

      await payment.save();

      // Do not mark the order as failed merely because
      // Checkout Session creation failed.
      throw error;
    }
  }
);

export const getPaymentStatus = asyncHandler(
  async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.paymentId)) {
      throw new AppError("Invalid payment ID.", 400);
    }

    const payment = await Payment.findOne({
      _id: req.params.paymentId,
      customer: req.user._id,
    }).populate(
      "order",
      "orderNumber totalAmount status paymentStatus"
    );

    if (!payment) {
      throw new AppError("Payment not found.", 404);
    }

    res.status(200).json({
      success: true,
      data: {
        payment,
      },
    });
  }
);
