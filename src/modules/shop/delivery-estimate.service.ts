import { env } from "../../config/env.js";

export interface DeliveryEstimate {
  preparationMinutes: number;
  travelMinutes: number;
  totalMinutes: number;
}

export const estimateDeliveryTime = (
  shopPreparationMinutes: number,
  straightLineDistanceKm: number,
): DeliveryEstimate => {
  const preparationMinutes =
    Math.max(shopPreparationMinutes, env.DEFAULT_SHOP_PREPARATION_MINUTES) +
    env.DELIVERY_PREPARATION_BUFFER_MINUTES;
  const adjustedTravelDistanceKm =
    straightLineDistanceKm * env.DELIVERY_ROUTE_DISTANCE_FACTOR;
  const travelMinutes = Math.ceil(
    (adjustedTravelDistanceKm / env.DELIVERY_AVERAGE_SPEED_KMH) * 60,
  );

  return {
    preparationMinutes,
    travelMinutes,
    totalMinutes: preparationMinutes + travelMinutes,
  };
};
