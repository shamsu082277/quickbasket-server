import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  createAddress,
  deleteAddress,
  getAddresses,
  updateAddress,
  type AddressResponse,
} from "./address.service.js";
import {
  addressIdSchema,
  createAddressSchema,
  updateAddressSchema,
} from "./address.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

const parseAddressId = (id: unknown): Types.ObjectId =>
  new Types.ObjectId(addressIdSchema.parse(id));

export const createAddressController: RequestHandler = async (req, res) => {
  const address = await createAddress(
    authenticatedUser(req)._id,
    createAddressSchema.parse(req.body),
  );
  const response: ApiResponse<AddressResponse> = {
    status: "success",
    message: "Address created",
    data: address,
  };
  res.status(HTTP_STATUS.CREATED).json(response);
};

export const getAddressesController: RequestHandler = async (req, res) => {
  const addresses = await getAddresses(authenticatedUser(req)._id);
  const response: ApiResponse<AddressResponse[]> = {
    status: "success",
    message: "Addresses loaded",
    data: addresses,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const updateAddressController: RequestHandler = async (req, res) => {
  const address = await updateAddress(
    authenticatedUser(req)._id,
    parseAddressId(req.params.addressId),
    updateAddressSchema.parse(req.body),
  );
  const response: ApiResponse<AddressResponse> = {
    status: "success",
    message: "Address updated",
    data: address,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const deleteAddressController: RequestHandler = async (req, res) => {
  await deleteAddress(authenticatedUser(req)._id, parseAddressId(req.params.addressId));
  const response: ApiResponse<never> = { status: "success", message: "Address deleted" };
  res.status(HTTP_STATUS.OK).json(response);
};
