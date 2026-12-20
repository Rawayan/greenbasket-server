import Payment from "../models/Payment.js";
import Order from "../models/Order.js";

import getStripeClient from "../config/stripe.js";

const markPaymentFailed = async (metadata, eventObject) => {
  const { paymentId, orderId } = metadata || {};

  if (!paymentId || !orderId) {
    return;
  }

  const payment = await Payment.findOne({
    _id: paymentId,
    order: orderId,
    provider: "stripe",
  });

  if (!payment) {
    return;
  }

  // Never downgrade a completed or refunded payment.
  if (
    ["completed", "refunded"].includes(payment.status)
  ) {
    return;
  }

  payment.status = "failed";
  payment.gatewayResponse = eventObject;

  await payment.save();

  const order = await Order.findById(orderId);

  if (
    order &&
    !["paid", "refunded"].includes(order.paymentStatus)
  ) {
    order.paymentStatus = "failed";
    await order.save();
  }
};

const markPaymentCompleted = async (session) => {
  const { paymentId, orderId } = session.metadata || {};

  if (!paymentId || !orderId) {
    return;
  }

  const payment = await Payment.findOne({
    _id: paymentId,
    order: orderId,
    provider: "stripe",
  });

  if (!payment) {
    return;
  }

  // Prevent duplicate webhook processing.
  if (
    ["completed", "refunded"].includes(payment.status)
  ) {
    return;
  }

  if (payment.gatewaySessionId !== session.id) {
    throw new Error("Stripe session ID mismatch.");
  }

  const expectedAmount = Math.round(
    payment.amount * 100
  );

  if (
    session.amount_total !== expectedAmount ||
    session.currency?.toUpperCase() !== payment.currency
  ) {
    throw new Error(
      "Stripe payment amount or currency mismatch."
    );
  }

  if (session.payment_status !== "paid") {
    return;
  }

  const order = await Order.findById(orderId);

  if (!order) {
    throw new Error("Related order not found.");
  }

  const stripe = getStripeClient();

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;

  if (!paymentIntentId) {
    throw new Error("Stripe PaymentIntent not found.");
  }

  // If the order was cancelled while payment was processing,
  // automatically refund the successful payment.
  if (order.status === "cancelled") {
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,

      metadata: {
        orderId: order._id.toString(),
        paymentId: payment._id.toString(),
        reason: "Order was cancelled before payment confirmation.",
      },
    });

    payment.transactionId = paymentIntentId;

    payment.status =
      refund.status === "succeeded"
        ? "refunded"
        : "completed";

    payment.paidAt = new Date();

    payment.gatewayResponse = {
      checkoutSession: session,
      refund,
    };

    await payment.save();

    order.paymentStatus =
      refund.status === "succeeded"
        ? "refunded"
        : "paid";

    await order.save();

    return;
  }

  payment.transactionId = paymentIntentId;
  payment.status = "completed";
  payment.paidAt = new Date();
  payment.gatewayResponse = session;

  await payment.save();

  order.paymentStatus = "paid";
  await order.save();
};

export const handleStripeWebhook = async (req, res) => {
  const signature = req.headers["stripe-signature"];

  if (!signature) {
    return res.status(400).send(
      "Missing Stripe signature."
    );
  }

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    console.error(
      "STRIPE_WEBHOOK_SECRET is not configured."
    );

    return res.status(500).send(
      "Webhook configuration error."
    );
  }

  const stripe = getStripeClient();

  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    console.error(
      "Stripe webhook signature verification failed:",
      error.message
    );

    return res.status(400).send(
      "Invalid Stripe webhook signature."
    );
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        await markPaymentCompleted(
          event.data.object
        );

        break;
      }

      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const session = event.data.object;

        await markPaymentFailed(
          session.metadata,
          session
        );

        break;
      }

      case "payment_intent.payment_failed": {
        const intent = event.data.object;

        await markPaymentFailed(
          intent.metadata,
          intent
        );

        break;
      }

      default: {
        // Ignore unrelated Stripe events.
        break;
      }
    }

    return res.status(200).json({
      received: true,
    });
  } catch (error) {
    console.error(
      "Stripe webhook processing failed:",
      error
    );

    // Stripe can retry events when it receives a server error.
    return res.status(500).json({
      received: false,
      message: "Webhook processing failed.",
    });
  }
};