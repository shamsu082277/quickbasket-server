import Stripe from "stripe";
import { Types, type HydratedDocument } from "mongoose";
import { env } from "../../config/env.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { Order } from "../order/order.model.js";
import { Shop } from "../shop/shop.model.js";
import { User } from "../user/user.model.js";
import { AppError } from "../../utils/app-error.js";
import { Payment } from "./payment.model.js";
import type { IPayment, PaymentStatus } from "./payment.interface.js";
import type { PaymentHistoryQuery } from "./payment.validation.js";

type PaymentDocument = HydratedDocument<IPayment>;

export interface PaymentResponse {
  id: string;
  orderId: string;
  method: IPayment["method"];
  status: PaymentStatus;
  amount: number;
  currency: string;
  transactionId?: string;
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

const serializePayment = (payment: PaymentDocument): PaymentResponse => ({
  id: payment._id.toString(),
  orderId: payment.order.toString(),
  method: payment.method,
  status: payment.status,
  amount: payment.amount,
  currency: payment.currency,
  ...(payment.providerReference ? { transactionId: payment.providerReference } : {}),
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
  if (payment.status === "paid") {
    throw new AppError("Order is already paid", HTTP_STATUS.CONFLICT);
  }
  if (payment.status === "pending" && payment.redirectUrl && payment.providerReference) {
    return { payment: serializePayment(payment), checkoutUrl: payment.redirectUrl };
  }

  if (!isStripeConfigured()) {
    throw new AppError(
      "Stripe online payment requires STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, FRONTEND_URL, and STRIPE_CURRENCY=bdt. Use Cash on Delivery until the Stripe account supports BDT.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  }
  const stripe = stripeClient();
  if (!stripe) throw new AppError("Stripe is unavailable", HTTP_STATUS.SERVICE_UNAVAILABLE);

  const customer = await User.findById(customerId).select("name email");
  if (!customer) throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);

  try {
    const session = await stripe.checkout.sessions.create({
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
      },
      payment_intent_data: {
        metadata: {
          orderId: order._id.toString(),
          paymentId: payment._id.toString(),
        },
      },
      success_url: `${env.FRONTEND_URL}/checkout/payment-result?orderId=${encodeURIComponent(order._id.toString())}`,
      cancel_url: `${env.FRONTEND_URL}/checkout/payment-result?orderId=${encodeURIComponent(order._id.toString())}&cancelled=1`,
    });
    if (!session.url) {
      throw new AppError("Stripe did not return a checkout URL", HTTP_STATUS.BAD_GATEWAY);
    }

    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: ["pending", "failed", "cancelled"] } },
      {
        $set: {
          provider: "stripe",
          providerReference: session.id,
          redirectUrl: session.url,
          currency: "BDT",
        },
      },
      { new: true },
    );
    if (!updated) throw new AppError("Payment changed during Stripe initialization", HTTP_STATUS.CONFLICT);
    return { payment: serializePayment(updated), checkoutUrl: session.url };
  } catch (error) {
    if (error instanceof AppError) throw error;
    await Payment.updateOne(
      { _id: payment._id, status: "pending" },
      { $set: { status: "failed", provider: "stripe" } },
    );
    const stripeMessage =
      typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "Stripe checkout could not be started";
    throw new AppError(
      `Stripe could not start checkout. Your account may not support BDT or the Stripe configuration is invalid: ${stripeMessage}`,
      HTTP_STATUS.BAD_GATEWAY,
    );
  }
};

export const verifyPayment = async (
  paymentId: Types.ObjectId,
  customerId: Types.ObjectId,
  sessionId: string,
): Promise<PaymentResponse> => {
  const payment = await Payment.findOne({ _id: paymentId, customer: customerId });
  if (!payment) throw new AppError("Payment not found", HTTP_STATUS.NOT_FOUND);
  if (payment.provider !== "stripe" || payment.providerReference !== sessionId) {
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
      await Payment.updateOne({ _id: payment._id }, { $set: { status: "cancelled" } });
    }
    return serializePayment(await Payment.findById(payment._id) as PaymentDocument);
  }

  const updated = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $ne: "paid" } },
    {
      $set: {
        status: "paid",
        providerValidationId: typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id,
        paidAt: new Date(),
      },
    },
    { new: true },
  );
  return serializePayment(updated ?? payment);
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
            const updated = await Payment.findOneAndUpdate(
              { _id: payment._id, status: { $ne: "paid" } },
              {
                $set: {
                  status: "paid",
                  providerValidationId: typeof session.payment_intent === "string"
                    ? session.payment_intent
                    : session.payment_intent?.id,
                  paidAt: new Date(),
                },
              },
              { new: true },
            );
            return serializePayment(updated ?? payment);
          }
          if (session.status === "expired") {
            const updated = await Payment.findOneAndUpdate(
              { _id: payment._id },
              { $set: { status: "cancelled" } },
              { new: true },
            );
            return serializePayment(updated ?? payment);
          }
        }
      } catch {
        // Keep the persisted pending state if Stripe is temporarily unavailable.
      }
    }
  }
  return serializePayment(payment);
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
  const order = await Order.findById(orderId);
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);

  if (
    payment.providerReference !== session.id ||
    session.currency?.toUpperCase() !== "BDT" ||
    Number(session.amount_total ?? 0) !== Math.round(order.total * 100)
  ) {
    throw new AppError("Stripe webhook details do not match the order", HTTP_STATUS.CONFLICT);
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

  const updated = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $ne: "paid" } },
    {
      $set: {
        status,
        ...(status === "paid"
          ? {
              paidAt: new Date(),
              providerValidationId: typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id,
            }
          : {}),
      },
    },
    { new: true },
  );
  return updated ? [serializePayment(updated)] : [serializePayment(payment)];
};

const getPaymentPage = async (
  filter: Record<string, unknown>,
  query: PaymentHistoryQuery,
): Promise<PaymentPagination> => {
  const [payments, totalPayments] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize),
    Payment.countDocuments(filter),
  ]);
  const totalPages = Math.ceil(totalPayments / query.pageSize);
  return {
    payments: payments.map(serializePayment),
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
