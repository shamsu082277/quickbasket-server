import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { AddressSnapshot, IAddress } from "./address.interface.js";
import { Address } from "./address.model.js";
import type { CreateAddressInput, UpdateAddressInput } from "./address.validation.js";
import { AppError } from "../../utils/app-error.js";

export interface AddressResponse extends Omit<IAddress, "user"> {
  id: string;
}

const serializeAddress = (
  address: IAddress & { _id: Types.ObjectId },
): AddressResponse => ({
  id: address._id.toString(),
  label: address.label,
  recipientName: address.recipientName,
  phone: address.phone,
  streetAddress: address.streetAddress,
  locality: address.locality,
  localityType: address.localityType,
  ...(address.city !== undefined ? { city: address.city } : {}),
  ...(address.area !== undefined ? { area: address.area } : {}),
  ...(address.postalCode !== undefined ? { postalCode: address.postalCode } : {}),
  ...(address.location !== undefined ? { location: address.location } : {}),
  isDefault: address.isDefault,
});

export const createAddress = async (
  userId: Types.ObjectId,
  input: CreateAddressInput,
): Promise<AddressResponse> => {
  const shouldBeDefault =
    input.isDefault || (await Address.countDocuments({ user: userId })) === 0;
  if (shouldBeDefault) {
    await Address.updateMany({ user: userId }, { $set: { isDefault: false } });
  }
  const { location } = input;
  const address = await Address.create({
    label: input.label,
    recipientName: input.recipientName,
    phone: input.phone,
    streetAddress: input.streetAddress,
    locality: input.locality,
    localityType: input.localityType,
    ...(input.city !== undefined ? { city: input.city } : {}),
    ...(input.area !== undefined ? { area: input.area } : {}),
    ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
    isDefault: shouldBeDefault,
    location: { type: "Point", coordinates: location.coordinates },
    user: userId,
  });
  return serializeAddress(address);
};

export const getAddresses = async (userId: Types.ObjectId): Promise<AddressResponse[]> => {
  const addresses = await Address.find({ user: userId }).sort({ isDefault: -1, updatedAt: -1 });
  return addresses.map(serializeAddress);
};

export const updateAddress = async (
  userId: Types.ObjectId,
  addressId: Types.ObjectId,
  input: UpdateAddressInput,
): Promise<AddressResponse> => {
  if (input.isDefault) {
    await Address.updateMany(
      { user: userId, _id: { $ne: addressId } },
      { $set: { isDefault: false } },
    );
  }
  const update: Record<string, unknown> = { ...input };
  if (input.location) {
    update.location = {
      type: "Point",
      coordinates: input.location.coordinates,
    };
  }
  const address = await Address.findOneAndUpdate(
    { _id: addressId, user: userId },
    { $set: update },
    { new: true, runValidators: true },
  );
  if (!address) {
    throw new AppError("Address not found", HTTP_STATUS.NOT_FOUND);
  }
  return serializeAddress(address);
};

export const deleteAddress = async (
  userId: Types.ObjectId,
  addressId: Types.ObjectId,
): Promise<void> => {
  const result = await Address.deleteOne({ _id: addressId, user: userId });
  if (result.deletedCount !== 1) {
    throw new AppError("Address not found", HTTP_STATUS.NOT_FOUND);
  }
};

export const getOwnedAddressSnapshot = async (
  userId: Types.ObjectId,
  addressId: Types.ObjectId,
  contactNumber: string,
): Promise<{ address: IAddress & { _id: Types.ObjectId }; snapshot: AddressSnapshot }> => {
  const address = await Address.findOne({ _id: addressId, user: userId });
  if (!address) {
    throw new AppError("Address not found", HTTP_STATUS.NOT_FOUND);
  }
  if (!address.location) {
    throw new AppError("Delivery address must include coordinates", HTTP_STATUS.BAD_REQUEST);
  }

  const snapshot: AddressSnapshot = {
    recipientName: address.recipientName,
    phone: contactNumber,
    streetAddress: address.streetAddress,
    locality: address.locality,
    localityType: address.localityType,
    ...(address.city !== undefined ? { city: address.city } : {}),
    ...(address.area !== undefined ? { area: address.area } : {}),
    ...(address.postalCode !== undefined ? { postalCode: address.postalCode } : {}),
  };
  return { address, snapshot };
};
