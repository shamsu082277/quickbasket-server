import { Types, type PipelineStage } from "mongoose";
import { env } from "../../config/env.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import type { GeoJSONPoint } from "../../interfaces/geo-point.interface.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import { AppError } from "../../utils/app-error.js";
import { Product } from "../product/product.model.js";
import { User } from "../user/user.model.js";
import type { IUser } from "../user/user.interface.js";
import { estimateDeliveryTime } from "./delivery-estimate.service.js";
import type {
  IShop,
  ShopDiscoveryItem,
  ShopDiscoveryResponse,
  ShopResponse,
} from "./shop.interface.js";
import type {
  CreateShopInput,
  NearbyShopsInput,
  UpdateShopInput,
} from "./shop.validation.js";
import { Shop } from "./shop.model.js";

interface ShopRecord extends IShop {
  _id: Types.ObjectId;
}

interface NearbyShopRecord extends ShopRecord {
  distanceMeters: number;
}

const serializeShop = (shop: ShopRecord): ShopResponse => ({
  id: shop._id.toString(),
  name: shop.name,
  ...(shop.image !== undefined ? { image: shop.image } : {}),
  ...(shop.description !== undefined ? { description: shop.description } : {}),
  address: shop.address,
  ...(shop.city !== undefined ? { city: shop.city } : {}),
  ...(shop.area !== undefined ? { area: shop.area } : {}),
  locality: shop.locality,
  localityType: shop.localityType,
  location: shop.location,
  openingHours: shop.openingHours,
  availability: shop.availability,
  estimatedPreparationMinutes: shop.estimatedPreparationMinutes,
  ...(shop.minimumOrder !== undefined ? { minimumOrder: shop.minimumOrder } : {}),
});

const serializeDiscoveryItem = (shop: NearbyShopRecord): ShopDiscoveryItem => {
  const distanceKm = shop.distanceMeters / 1000;
  const estimate = estimateDeliveryTime(shop.estimatedPreparationMinutes, distanceKm);

  return {
    ...serializeShop(shop),
    distanceKm: Number(distanceKm.toFixed(2)),
    estimatedPreparationMinutes: estimate.preparationMinutes,
    estimatedTravelMinutes: estimate.travelMinutes,
    estimatedDeliveryMinutes: estimate.totalMinutes,
    eligible:
      shop.availability === "open" && estimate.totalMinutes <= env.DELIVERY_TARGET_MINUTES,
  };
};

const getManager = async (managerId: Types.ObjectId): Promise<Types.ObjectId> => {
  const manager = await User.findOne({
    _id: managerId,
    role: "manager",
    accountStatus: "active",
  }).select("_id");
  if (!manager) {
    throw new AppError("An active manager account is required", HTTP_STATUS.BAD_REQUEST);
  }
  return manager._id;
};

const shopFilterForUser = (shopId: Types.ObjectId, user: AuthenticatedUser) =>
  user.role === "admin" ? { _id: shopId } : { _id: shopId, manager: user._id };

export const createShop = async (
  input: CreateShopInput,
  user: AuthenticatedUser,
): Promise<ShopResponse> => {
  let managerId: Types.ObjectId;
  if (user.role === "manager") {
    if (input.managerId !== undefined) {
      throw new AppError("Managers cannot assign shop ownership", HTTP_STATUS.FORBIDDEN);
    }
    managerId = user._id;
  } else if (user.role === "admin") {
    if (!input.managerId) {
      throw new AppError("managerId is required when an admin registers a shop", HTTP_STATUS.BAD_REQUEST);
    }
    managerId = await getManager(new Types.ObjectId(input.managerId));
  } else {
    throw new AppError("Insufficient permissions", HTTP_STATUS.FORBIDDEN);
  }

  const shop = await Shop.create({
    name: input.name,
    ...(input.image !== undefined ? { image: input.image } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    address: input.address,
    ...(input.city !== undefined ? { city: input.city } : {}),
    ...(input.area !== undefined ? { area: input.area } : {}),
    locality: input.locality,
    localityType: input.localityType,
    location: input.location,
    openingHours: input.openingHours.map((hours) => ({
      day: hours.day,
      isClosed: hours.isClosed,
      ...(hours.openTime !== undefined ? { openTime: hours.openTime } : {}),
      ...(hours.closeTime !== undefined ? { closeTime: hours.closeTime } : {}),
    })),
    estimatedPreparationMinutes: input.estimatedPreparationMinutes,
    ...(input.minimumOrder !== undefined ? { minimumOrder: input.minimumOrder } : {}),
    manager: managerId,
    availability: "closed",
  });
  return serializeShop(shop);
};

export const getShop = async (shopId: Types.ObjectId): Promise<ShopResponse> => {
  const shop = await Shop.findById(shopId);
  if (!shop) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  return serializeShop(shop);
};

export const getManagedShops = async (
  managerId: Types.ObjectId,
): Promise<ShopResponse[]> => {
  const shops = await Shop.find({ manager: managerId }).sort({ name: 1 });
  return shops.map(serializeShop);
};

export const getAllShops = async (): Promise<ShopResponse[]> => {
  const shops = await Shop.find().sort({ name: 1 });
  return shops.map(serializeShop);
};

export const updateShop = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  input: UpdateShopInput,
): Promise<ShopResponse> => {
  const shop = await Shop.findOneAndUpdate(shopFilterForUser(shopId, user), input, {
    new: true,
    runValidators: true,
  });
  if (!shop) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  return serializeShop(shop);
};

export const updateShopLocation = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  location: GeoJSONPoint,
): Promise<ShopResponse> => {
  const shop = await Shop.findOneAndUpdate(
    shopFilterForUser(shopId, user),
    { $set: { location } },
    { new: true, runValidators: true },
  );
  if (!shop) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  return serializeShop(shop);
};

export const updateShopAvailability = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  availability: IShop["availability"],
): Promise<ShopResponse> => {
  const shop = await Shop.findOneAndUpdate(
    shopFilterForUser(shopId, user),
    { $set: { availability } },
    { new: true, runValidators: true },
  );
  if (!shop) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  return serializeShop(shop);
};

export const assignShopManager = async (
  shopId: Types.ObjectId,
  managerId: Types.ObjectId,
): Promise<ShopResponse> => {
  const verifiedManagerId = await getManager(managerId);
  const shop = await Shop.findByIdAndUpdate(
    shopId,
    { $set: { manager: verifiedManagerId } },
    { new: true, runValidators: true },
  );
  if (!shop) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  return serializeShop(shop);
};

export const discoverShops = async (
  input: NearbyShopsInput,
): Promise<ShopDiscoveryResponse> => {
  const pipeline: PipelineStage[] = [
    {
      $geoNear: {
        near: {
          type: "Point",
          coordinates: [input.longitude, input.latitude],
        },
        distanceField: "distanceMeters",
        maxDistance: input.radiusKm * 1000,
        spherical: true,
      },
    },
  ];

  if (input.categoryId) {
    const categoryId = new Types.ObjectId(input.categoryId);
    pipeline.push(
      {
        $lookup: {
          from: Product.collection.name,
          let: { shopId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$shop", "$$shopId"] },
                    { $eq: ["$category", categoryId] },
                    { $eq: ["$isAvailable", true] },
                    { $gt: ["$stockQuantity", 0] },
                  ],
                },
              },
            },
            { $limit: 1 },
            { $project: { _id: 1 } },
          ],
          as: "matchingProducts",
        },
      },
      { $match: { "matchingProducts.0": { $exists: true } } },
      { $project: { matchingProducts: 0 } },
    );
  }

  const nearbyShops = (await Shop.aggregate<NearbyShopRecord>(pipeline)
    .exec())
    .sort((left, right) => left.distanceMeters - right.distanceMeters);
  const shops = nearbyShops
    .filter((shop) => shop.availability === input.availability)
    .map(serializeDiscoveryItem);
  const eligibleShops = shops.filter((shop) => shop.eligible);
  const alternatives =
    eligibleShops.length === 0
      ? nearbyShops
          .filter((shop) => shop.availability === "open")
          .map(serializeDiscoveryItem)
      : [];

  return {
    searchRadiusKm: input.radiusKm,
    requestedAvailability: input.availability,
    shops,
    eligibleShops,
    alternatives,
    deliveryEstimate: {
      targetMinutes: env.DELIVERY_TARGET_MINUTES,
      guaranteed: false,
      assumptions: {
        averageTravelSpeedKmh: env.DELIVERY_AVERAGE_SPEED_KMH,
        routeDistanceFactor: env.DELIVERY_ROUTE_DISTANCE_FACTOR,
        minimumPreparationMinutes: env.DEFAULT_SHOP_PREPARATION_MINUTES,
        preparationBufferMinutes: env.DELIVERY_PREPARATION_BUFFER_MINUTES,
      },
      method:
        "Approximate preparation time plus travel time from straight-line distance adjusted by a route factor; actual road conditions may differ.",
    },
  };
};
