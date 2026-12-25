import type { Types } from "mongoose";
import { env } from "../../config/env.js";
import { Order } from "../order/order.model.js";
import { Payment } from "../payment/payment.model.js";
import { Product } from "../product/product.model.js";
import type { AnalyticsQuery } from "./analytics.validation.js";

interface DashboardOrder {
  id: string;
  orderNumber: string;
  shopId: string;
  status: string;
  total: number;
  createdAt: string | null;
}

export interface DashboardResponse {
  summary: {
    orderCount: number;
    deliveredOrderCount: number;
    cancelledOrderCount: number;
    orderValue: number;
    deliveredOrderValue: number;
    paidAmount: number;
    lowStockProductCount: number | null;
  };
  recentOrders: DashboardOrder[];
  pagination: {
    currentPage: number;
    pageSize: number;
    totalOrders: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

type DashboardScope = { customer?: Types.ObjectId; shop?: Types.ObjectId };

interface OrderTotals {
  orderCount: number;
  deliveredOrderCount: number;
  cancelledOrderCount: number;
  orderValue: number;
  deliveredOrderValue: number;
}

interface PaidTotals {
  paidAmount: number;
}

const dateFilter = (query: AnalyticsQuery): Record<string, Date> | undefined => {
  if (!query.from && !query.to) return undefined;
  return {
    ...(query.from ? { $gte: new Date(query.from) } : {}),
    ...(query.to ? { $lte: new Date(query.to) } : {}),
  };
};

const buildDashboard = async (
  scope: DashboardScope,
  query: AnalyticsQuery,
): Promise<DashboardResponse> => {
  const createdAt = dateFilter(query);
  const orderFilter = {
    ...(scope.customer ? { customer: scope.customer } : {}),
    ...(scope.shop ? { shop: scope.shop } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
  const paymentFilter = {
    ...(scope.customer ? { customer: scope.customer } : {}),
    ...(scope.shop ? { shop: scope.shop } : {}),
    status: "paid",
    ...(createdAt ? { createdAt } : {}),
  };
  const productFilter = {
    ...(scope.shop ? { shop: scope.shop } : {}),
    isAvailable: true,
    stockQuantity: { $lte: env.LOW_STOCK_THRESHOLD },
  };

  const [totalsResult, paidResult, recentOrders, totalOrders, lowStockProductCount] =
    await Promise.all([
      Order.aggregate<OrderTotals>([
        { $match: orderFilter },
        {
          $group: {
            _id: null,
            orderCount: { $sum: 1 },
            deliveredOrderCount: {
              $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
            },
            cancelledOrderCount: {
              $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] },
            },
            orderValue: {
              $sum: {
                $cond: [{ $ne: ["$status", "cancelled"] }, "$total", 0],
              },
            },
            deliveredOrderValue: {
              $sum: {
                $cond: [{ $eq: ["$status", "delivered"] }, "$total", 0],
              },
            },
          },
        },
      ]),
      Payment.aggregate<PaidTotals>([
        { $match: paymentFilter },
        { $group: { _id: null, paidAmount: { $sum: "$amount" } } },
      ]),
      Order.find(orderFilter)
        .select("orderNumber shop status total createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean(),
      Order.countDocuments(orderFilter),
      scope.customer ? Promise.resolve(0) : Product.countDocuments(productFilter),
    ]);

  const totals = totalsResult[0];
  const paidTotals = paidResult[0];
  const totalPages = Math.ceil(totalOrders / query.pageSize);
  return {
    summary: {
      orderCount: totals?.orderCount ?? 0,
      deliveredOrderCount: totals?.deliveredOrderCount ?? 0,
      cancelledOrderCount: totals?.cancelledOrderCount ?? 0,
      orderValue: totals?.orderValue ?? 0,
      deliveredOrderValue: totals?.deliveredOrderValue ?? 0,
      paidAmount: paidTotals?.paidAmount ?? 0,
      lowStockProductCount: scope.customer ? null : lowStockProductCount,
    },
    recentOrders: recentOrders.map((order) => ({
      id: order._id.toString(),
      orderNumber: order.orderNumber,
      shopId: order.shop.toString(),
      status: order.status,
      total: order.total,
      createdAt: order.createdAt?.toISOString() ?? null,
    })),
    pagination: {
      currentPage: query.page,
      pageSize: query.pageSize,
      totalOrders,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalOrders > 0,
    },
  };
};

export const getAdminDashboard = (query: AnalyticsQuery): Promise<DashboardResponse> =>
  buildDashboard({}, query);

export const getManagerDashboard = (
  shopId: Types.ObjectId,
  query: AnalyticsQuery,
): Promise<DashboardResponse> => buildDashboard({ shop: shopId }, query);

export const getCustomerDashboard = (
  customerId: Types.ObjectId,
  query: AnalyticsQuery,
): Promise<DashboardResponse> => buildDashboard({ customer: customerId }, query);
