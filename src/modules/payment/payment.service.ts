import Stripe from "stripe";
import { Types, type HydratedDocument } from "mongoose";
import { env } from "../../config/env.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import type { IOrder } from "../order/order.interface.js";
import { Order } from "../order/order.model.js";
import { Shop } from "../shop/shop.model.js";
import { User } from "../user/user.model.js";
import { AppError } from "../../utils/app-error.js";
import { Payment } from "./payment.model.js";
import type { IPayment, PaymentStatus } from "./payment.interface.js";
import type { PaymentHistoryQuery } from "./payment.validation.js";

type PaymentDocument = HydratedDocument<IPayment>;
type OrderDocument = HydratedDocument<IOrder>;

export interface PaymentResponse {
  id: string;
  orderId: string;
  orderNumber?: string;
  orderStatus?: IOrder["status"];
  method: IPayment["method"];
  status: PaymentStatus;
  amount: number;
  currency: string;
  transactionId?: string;
  attemptsCount?: number;
  paidAt?: string;
  createdAt?: string;
}

export interface PaymentPage {
  payment: PaymentResponse;
  checkoutUrl: string;
}

export interface PaymentPagination {
  payments: PaymentResponse[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalPayments: number;
    pageSize: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

const serializePayment = (
  payment: PaymentDocument,
  orderMeta?: { orderNumber?: string; status?: IOrder["status"] },
): PaymentResponse => ({
  id: payment._id.toString(),
  orderId: payment.order.toString(),
  ...(orderMeta?.orderNumber ? { orderNumber: orderMeta.orderNumber } : {}),
  ...(orderMeta?.status ? { orderStatus: orderMeta.status } : {}),
  method: payment.method,
  status: payment.status,
  amount: payment.amount,
  currency: payment.currency,
  ...(payment.providerReference ? { transactionId: payment.providerReference } : {}),
  attemptsCount: payment.attempts?.length ?? (payment.providerReference ? 1 : 0),
  ...(payment.paidAt ? { paidAt: payment.paidAt.toISOString() } : {}),
  ...(payment.createdAt ? { createdAt: payment.createdAt.toISOString() } : {}),
});

const stripeClient = (): Stripe | null =>
  env.STRIPE_SECRET_KEY
    ? new Stripe(env.STRIPE_SECRET_KEY)
    : null;

export const isStripeConfigured = (): boolean =>
  Boolean(
    env.STRIPE_SECRET_KEY &&
      env.STRIPE_WEBHOOK_SECRET &&
      env.STRIPE_CURRENCY.toLowerCase() === "bdt" &&
      env.FRONTEND_URL,
  );

const syncOrderWithPayment = async (
  order: OrderDocument,
  paymentStatus: PaymentStatus,
): Promise<OrderDocument> => {
  const nextOrderUpdate: Record<string, unknown> = {
    paymentStatus,
  };
  if (paymentStatus === "paid" && order.status === "pending") {
    nextOrderUpdate.status = "confirmed";
  }

  const updatedOrder = await Order.findOneAndUpdate(
    { _id: order._id },
    { $set: nextOrderUpdate },
    { new: true },
  );
  return updatedOrder ?? order;
};

const syncPaymentOutcome = async (
  payment: PaymentDocument,
  order: OrderDocument,
  nextStatus: PaymentStatus,
  options: {
    sessionId?: string | undefined;
    paymentIntentId?: string | undefined;
    failureReason?: string | undefined;
    webhookEventId?: string | undefined;
  } = {},
): Promise<{ payment: PaymentDocument; order: OrderDocument }> => {
  const now = new Date();
  const updateSet: Record<string, unknown> = {
    status: nextStatus,
  };
  if (nextStatus === "paid") {
    updateSet.paidAt = payment.paidAt ?? now;
    if (options.paymentIntentId) {
      updateSet.providerValidationId = options.paymentIntentId;
    }
  }

  const filter: Record<string, unknown> = { _id: payment._id };
  if (nextStatus !== "refunded") {
    filter.status = { $ne: "paid" };
  }
  if (options.webhookEventId) {
    filter.processedWebhookEvents = { $ne: options.webhookEventId };
  }

  const updateOps: Record<string, unknown> = {
    $set: updateSet,
    ...(options.webhookEventId
      ? { $addToSet: { processedWebhookEvents: options.webhookEventId } }
      : {}),
  };

  if (options.sessionId) {
    updateSet["attempts.$[attempt].status"] = nextStatus;
    updateSet["attempts.$[attempt].updatedAt"] = now;
    if (options.paymentIntentId) {
      updateSet["attempts.$[attempt].paymentIntentId"] = options.paymentIntentId;
    }
    if (options.failureReason) {
      updateSet["attempts.$[attempt].failureReason"] = options.failureReason;
    }
  }

  const updatedPayment = await Payment.findOneAndUpdate(
    filter,
    updateOps,
    {
      new: true,
      ...(options.sessionId
        ? { arrayFilters: [{ "attempt.sessionId": options.sessionId }] }
        : {}),
    },
  );

  const effectivePayment =
    updatedPayment ??
    ((await Payment.findById(payment._id)) as PaymentDocument | null) ??
    payment;

  if (
    options.webhookEventId &&
    !updatedPayment &&
    effectivePayment.status !== nextStatus
  ) {
    await Payment.updateOne(
      { _id: payment._id },
      { $addToSet: { processedWebhookEvents: options.webhookEventId } },
    );
  }

  const updatedOrder = await syncOrderWithPayment(order, effectivePayment.status);
  return { payment: effectivePayment, order: updatedOrder };
};

export const initiatePayment = async (
  orderId: Types.ObjectId,
  customerId: Types.ObjectId,
): Promise<PaymentPage> => {
  const order = await Order.findOne({ _id: orderId, customer: customerId });
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  if (order.status === "cancelled") {
    throw new AppError("Cancelled orders cannot be paid", HTTP_STATUS.CONFLICT);
  }
  if (order.status === "delivered") {
    throw new AppError("Delivered orders cannot start another payment", HTTP_STATUS.CONFLICT);
  }

  const payment = await Payment.findOne({ order: order._id, customer: customerId });
  if (!payment) throw new AppError("Payment record not found", HTTP_STATUS.NOT_FOUND);
  if (payment.method === "cash_on_delivery") {
    throw new AppError("Cash on delivery does not require online payment", HTTP_STATUS.BAD_REQUEST);
  }
  if (payment.status === "paid" || order.paymentStatus === "paid") {
    throw new AppError("Order is already paid", HTTP_STATUS.CONFLICT);
  }

  if (!isStripeConfigured()) {
    throw new AppError(
      "Stripe online payment requires STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, FRONTEND_URL, and STRIPE_CURRENCY=bdt. Use Cash on Delivery until the Stripe account supports BDT.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  }
  const stripe = stripeClient();
  if (!stripe) throw new AppError("Stripe is unavailable", HTTP_STATUS.SERVICE_UNAVAILABLE);

  // Reuse an active, non-expired Stripe session only if Stripe confirms it is still open.
  if (payment.status === "pending" && payment.redirectUrl && payment.providerReference) {
    try {
      const existingSession = await stripe.checkout.sessions.retrieve(payment.providerReference);
      if (existingSession.payment_status === "paid") {
        await syncPaymentOutcome(payment, order, "paid", {
          sessionId: existingSession.id,
          paymentIntentId:
            typeof existingSession.payment_intent === "string"
              ? existingSession.payment_intent
              : existingSession.payment_intent?.id,
        });
        throw new AppError("Order is already paid", HTTP_STATUS.CONFLICT);
      }
      if (existingSession.status === "open" && existingSession.url) {
        return {
          payment: serializePayment(payment, { orderNumber: order.orderNumber, status: order.status }),
          checkoutUrl: existingSession.url,
        };
      }
      if (existingSession.status === "expired") {
        await syncPaymentOutcome(payment, order, "cancelled", {
          sessionId: existingSession.id,
          failureReason: "Stripe checkout session expired",
        });
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
    }
  }

  const customer = await User.findById(customerId).select("name email");
  if (!customer) throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);

  const attemptNumber = (payment.attempts?.length ?? 0) + 1;

  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: customer.email,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "bdt",
              unit_amount: Math.round(order.total * 100),
              product_data: {
                name: `QuickBasket order ${order.orderNumber}`,
                description: order.items.map((item) => `${item.name} x${item.quantity}`).join(", ").slice(0, 500),
              },
            },
          },
        ],
        metadata: {
          orderId: order._id.toString(),
          paymentId: payment._id.toString(),
          attemptNumber: String(attemptNumber),
        },
        payment_intent_data: {
          metadata: {
            orderId: order._id.toString(),
            paymentId: payment._id.toString(),
            attemptNumber: String(attemptNumber),
          },
        },
        success_url: `${env.FRONTEND_URL}/checkout/payment-result?orderId=${encodeURIComponent(order._id.toString())}`,
        cancel_url: `${env.FRONTEND_URL}/checkout/payment-result?orderId=${encodeURIComponent(order._id.toString())}&cancelled=1`,
      },
      {
        idempotencyKey: `qb-checkout-${payment._id.toString()}-attempt-${attemptNumber}`,
      },
    );
    if (!session.url) {
      throw new AppError("Stripe did not return a checkout URL", HTTP_STATUS.BAD_GATEWAY);
    }

    const now = new Date();
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: ["pending", "failed", "cancelled"] } },
      {
        $set: {
          status: "pending",
          provider: "stripe",
          providerReference: session.id,
          redirectUrl: session.url,
          currency: "BDT",
        },
        $push: {
          attempts: {
            attemptNumber,
            provider: "stripe",
            sessionId: session.id,
            checkoutUrl: session.url,
            status: "pending",
            createdAt: now,
            updatedAt: now,
          },
        },
      },
      { new: true },
    );
    if (!updated) throw new AppError("Payment changed during Stripe initialization", HTTP_STATUS.CONFLICT);
    const syncedOrder = await syncOrderWithPayment(order, "pending");
    return {
      payment: serializePayment(updated, {
        orderNumber: syncedOrder.orderNumber,
        status: syncedOrder.status,
      }),
      checkoutUrl: session.url,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    const stripeMessage =
      typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "Stripe checkout could not be started";
    await Payment.updateOne(
      { _id: payment._id, status: { $in: ["pending", "cancelled"] } },
      { $set: { status: "failed", provider: "stripe" } },
    );
    await syncOrderWithPayment(order, "failed");
    throw new AppError(
      `Stripe could not start checkout. Your account may not support BDT or the Stripe configuration is invalid: ${stripeMessage}`,
      HTTP_STATUS.BAD_GATEWAY,
    );
  }
};

export const cancelPaymentAttempt = async (
  orderId: Types.ObjectId,
  customerId: Types.ObjectId,
): Promise<PaymentResponse> => {
  const order = await Order.findOne({ _id: orderId, customer: customerId });
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  const payment = await Payment.findOne({ order: order._id, customer: customerId });
  if (!payment) throw new AppError("Payment record not found", HTTP_STATUS.NOT_FOUND);

  if (payment.status === "paid") {
    return serializePayment(payment, { orderNumber: order.orderNumber, status: order.status });
  }

  if (payment.provider === "stripe" && payment.providerReference) {
    const stripe = stripeClient();
    if (stripe) {
      try {
        const session = await stripe.checkout.sessions.retrieve(payment.providerReference);
        if (session.payment_status === "paid") {
          const synced = await syncPaymentOutcome(payment, order, "paid", {
            sessionId: session.id,
            paymentIntentId:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id,
          });
          return serializePayment(synced.payment, {
            orderNumber: synced.order.orderNumber,
            status: synced.order.status,
          });
        }
        if (session.status === "open") {
          await stripe.checkout.sessions.expire(session.id);
        }
      } catch {
        // Proceed to mark local attempt cancelled if session was already closed.
      }
    }
  }

  const synced = await syncPaymentOutcome(payment, order, "cancelled", {
    sessionId: payment.providerReference,
    failureReason: "Customer cancelled payment at checkout",
  });
  return serializePayment(synced.payment, {
    orderNumber: synced.order.orderNumber,
    status: synced.order.status,
  });
};

export const verifyPayment = async (
  paymentId: Types.ObjectId,
  customerId: Types.ObjectId,
  sessionId: string,
): Promise<PaymentResponse> => {
  const payment = await Payment.findOne({ _id: paymentId, customer: customerId });
  if (!payment) throw new AppError("Payment not found", HTTP_STATUS.NOT_FOUND);
  const matchesAttempt =
    payment.providerReference === sessionId ||
    payment.attempts?.some((attempt) => attempt.sessionId === sessionId);
  if (payment.provider !== "stripe" || !matchesAttempt) {
    throw new AppError("This payment cannot be verified with Stripe", HTTP_STATUS.BAD_REQUEST);
  }
  const stripe = stripeClient();
  if (!stripe) throw new AppError("Stripe is unavailable", HTTP_STATUS.SERVICE_UNAVAILABLE);

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    throw new AppError("Stripe session could not be retrieved", HTTP_STATUS.BAD_GATEWAY);
  }
  const order = await Order.findById(payment.order);
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  if (
    session.metadata?.orderId !== order._id.toString() ||
    session.metadata?.paymentId !== payment._id.toString() ||
    session.currency?.toUpperCase() !== "BDT" ||
    Number(session.amount_total ?? 0) !== Math.round(order.total * 100)
  ) {
    throw new AppError("Stripe payment details do not match the order", HTTP_STATUS.CONFLICT);
  }
  if (session.payment_status !== "paid") {
    if (session.status === "expired") {
      const synced = await syncPaymentOutcome(payment, order, "cancelled", {
        sessionId: session.id,
        failureReason: "Stripe checkout session expired",
      });
      return serializePayment(synced.payment, {
        orderNumber: synced.order.orderNumber,
        status: synced.order.status,
      });
    }
    return serializePayment(payment, { orderNumber: order.orderNumber, status: order.status });
  }

  const synced = await syncPaymentOutcome(payment, order, "paid", {
    sessionId: session.id,
    paymentIntentId:
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id,
  });
  return serializePayment(synced.payment, {
    orderNumber: synced.order.orderNumber,
    status: synced.order.status,
  });
};

export const getPaymentStatusForOrder = async (
  orderId: Types.ObjectId,
  customerId: Types.ObjectId,
): Promise<PaymentResponse> => {
  const order = await Order.findOne({ _id: orderId, customer: customerId });
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  const payment = await Payment.findOne({ order: order._id, customer: customerId });
  if (!payment) throw new AppError("Payment record not found", HTTP_STATUS.NOT_FOUND);

  if (payment.provider === "stripe" && payment.providerReference && payment.status === "pending") {
    const stripe = stripeClient();
    if (stripe) {
      try {
        const session = await stripe.checkout.sessions.retrieve(payment.providerReference);
        if (
          session.metadata?.orderId === order._id.toString() &&
          session.metadata?.paymentId === payment._id.toString() &&
          session.currency?.toUpperCase() === "BDT" &&
          Number(session.amount_total ?? 0) === Math.round(order.total * 100)
        ) {
          if (session.payment_status === "paid") {
            const synced = await syncPaymentOutcome(payment, order, "paid", {
              sessionId: session.id,
              paymentIntentId:
                typeof session.payment_intent === "string"
                  ? session.payment_intent
                  : session.payment_intent?.id,
            });
            return serializePayment(synced.payment, {
              orderNumber: synced.order.orderNumber,
              status: synced.order.status,
            });
          }
          if (session.status === "expired") {
            const synced = await syncPaymentOutcome(payment, order, "cancelled", {
              sessionId: session.id,
              failureReason: "Stripe checkout session expired",
            });
            return serializePayment(synced.payment, {
              orderNumber: synced.order.orderNumber,
              status: synced.order.status,
            });
          }
        }
      } catch {
        // Keep the persisted pending state if Stripe is temporarily unavailable.
      }
    }
  }
  return serializePayment(payment, { orderNumber: order.orderNumber, status: order.status });
};

export const processStripeWebhook = async (
  rawBody: Buffer,
  signature: string,
): Promise<PaymentResponse[]> => {
  const stripe = stripeClient();
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError("Stripe webhook is not configured", HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (error) {
    throw new AppError(
      error instanceof Error ? `Invalid Stripe webhook signature: ${error.message}` : "Invalid Stripe webhook signature",
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const paymentIntentId =
      typeof charge.payment_intent === "string"
        ? charge.payment_intent
        : charge.payment_intent?.id;
    if (!paymentIntentId) return [];
    const payment = await Payment.findOne({ providerValidationId: paymentIntentId });
    if (!payment) return [];
    if (payment.processedWebhookEvents?.includes(event.id)) {
      return [serializePayment(payment)];
    }
    const order = await Order.findById(payment.order);
    if (!order) return [];
    const synced = await syncPaymentOutcome(payment, order, "refunded", {
      paymentIntentId,
      webhookEventId: event.id,
    });
    return [
      serializePayment(synced.payment, {
        orderNumber: synced.order.orderNumber,
        status: synced.order.status,
      }),
    ];
  }

  if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const paymentId = intent.metadata?.paymentId;
    const orderId = intent.metadata?.orderId;
    if (!paymentId || !orderId) return [];
    const payment = await Payment.findById(paymentId);
    if (!payment || payment.provider !== "stripe") return [];
    if (payment.processedWebhookEvents?.includes(event.id) || payment.status === "paid") {
      return [serializePayment(payment)];
    }
    const order = await Order.findById(orderId);
    if (!order) return [];
    const synced = await syncPaymentOutcome(payment, order, "failed", {
      paymentIntentId: intent.id,
      failureReason: intent.last_payment_error?.message ?? "Card payment failed",
      webhookEventId: event.id,
    });
    return [
      serializePayment(synced.payment, {
        orderNumber: synced.order.orderNumber,
        status: synced.order.status,
      }),
    ];
  }

  if (![
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
  ].includes(event.type)) {
    return [];
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const paymentId = session.metadata?.paymentId;
  const orderId = session.metadata?.orderId;
  if (!paymentId || !orderId) return [];

  const payment = await Payment.findById(paymentId);
  if (!payment || payment.provider !== "stripe") return [];
  if (payment.processedWebhookEvents?.includes(event.id)) {
    return [serializePayment(payment)];
  }

  const order = await Order.findById(orderId);
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);

  const isLatestSession = payment.providerReference === session.id;
  const isTrackedAttempt =
    isLatestSession ||
    payment.attempts?.some((attempt) => attempt.sessionId === session.id);

  if (
    !isTrackedAttempt ||
    session.currency?.toUpperCase() !== "BDT" ||
    Number(session.amount_total ?? 0) !== Math.round(order.total * 100)
  ) {
    throw new AppError("Stripe webhook details do not match the order", HTTP_STATUS.CONFLICT);
  }

  // Ignore late expiration/failure events from superseded sessions once a newer attempt is active or paid.
  if (!isLatestSession && session.payment_status !== "paid") {
    await Payment.updateOne(
      { _id: payment._id },
      {
        $set: {
          "attempts.$[attempt].status":
            event.type === "checkout.session.expired" ? "cancelled" : "failed",
          "attempts.$[attempt].updatedAt": new Date(),
        },
        $addToSet: { processedWebhookEvents: event.id },
      },
      { arrayFilters: [{ "attempt.sessionId": session.id }] },
    );
    return [serializePayment(payment, { orderNumber: order.orderNumber, status: order.status })];
  }

  let status: PaymentStatus;
  if (
    (event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded") &&
    session.payment_status === "paid"
  ) {
    status = "paid";
  } else if (event.type === "checkout.session.expired") {
    status = "cancelled";
  } else {
    status = "failed";
  }

  const synced = await syncPaymentOutcome(payment, order, status, {
    sessionId: session.id,
    paymentIntentId:
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id,
    ...(status === "cancelled"
      ? { failureReason: "Stripe checkout session expired" }
      : status === "failed"
        ? { failureReason: "Stripe payment did not succeed" }
        : {}),
    webhookEventId: event.id,
  });
  return [
    serializePayment(synced.payment, {
      orderNumber: synced.order.orderNumber,
      status: synced.order.status,
    }),
  ];
};

const getPaymentPage = async (
  baseFilter: Record<string, unknown>,
  query: PaymentHistoryQuery,
): Promise<PaymentPagination> => {
  const filter = {
    ...baseFilter,
    ...(query.status ? { status: query.status } : {}),
  };
  const [payments, totalPayments] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize),
    Payment.countDocuments(filter),
  ]);

  const orderIds = payments.map((payment) => payment.order);
  const orders =
    orderIds.length > 0
      ? await Order.find({ _id: { $in: orderIds } }).select("orderNumber status").lean()
      : [];
  const orderMap = new Map(
    orders.map((order) => [
      order._id.toString(),
      { orderNumber: order.orderNumber, status: order.status },
    ]),
  );

  const totalPages = Math.ceil(totalPayments / query.pageSize);
  return {
    payments: payments.map((payment) =>
      serializePayment(payment, orderMap.get(payment.order.toString())),
    ),
    pagination: {
      currentPage: query.page,
      totalPages,
      totalPayments,
      pageSize: query.pageSize,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalPayments > 0,
    },
  };
};

export const getCustomerPaymentHistory = (
  customerId: Types.ObjectId,
  query: PaymentHistoryQuery,
): Promise<PaymentPagination> => getPaymentPage({ customer: customerId }, query);

export const getShopPaymentHistory = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  query: PaymentHistoryQuery,
): Promise<PaymentPagination> => {
  const filter =
    user.role === "admin"
      ? { _id: shopId }
      : { _id: shopId, manager: user._id };
  if (!(await Shop.exists(filter))) throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  return getPaymentPage({ shop: shopId }, query);
};

export const getAdminPaymentHistory = (query: PaymentHistoryQuery): Promise<PaymentPagination> =>
  getPaymentPage({}, query);
