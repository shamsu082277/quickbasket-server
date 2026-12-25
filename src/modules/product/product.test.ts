import assert from "node:assert/strict";
import { test } from "node:test";
import { Types } from "mongoose";
import { Product } from "./product.model.js";
import { createProductSchema, productQuerySchema } from "./product.validation.js";

test("product input rejects negative price and stock", () => {
  const validProduct = {
    categoryId: new Types.ObjectId().toString(),
    name: "Apples",
    price: 3,
    unit: "kg",
    stockQuantity: 4,
  };

  assert.equal(createProductSchema.parse(validProduct).isAvailable, true);
  assert.equal(
    createProductSchema.safeParse({ ...validProduct, price: -1 }).success,
    false,
  );
  assert.equal(
    createProductSchema.safeParse({ ...validProduct, stockQuantity: -1 }).success,
    false,
  );
});

test("product input does not allow discounts above the regular price", () => {
  const product = {
    categoryId: new Types.ObjectId().toString(),
    name: "Apples",
    price: 3,
    unit: "kg",
    stockQuantity: 4,
    discountedPrice: 3.01,
  };

  assert.equal(createProductSchema.safeParse(product).success, false);
  assert.equal(createProductSchema.safeParse({ ...product, discountedPrice: 3 }).success, true);
});

test("product queries validate range and supply bounded pagination defaults", () => {
  const query = productQuerySchema.parse({});
  assert.deepEqual(
    {
      page: query.page,
      pageSize: query.pageSize,
      availability: query.availability,
      sortBy: query.sortBy,
    },
    { page: 1, pageSize: 20, availability: "available", sortBy: "recommended" },
  );
  assert.equal(productQuerySchema.safeParse({ minPrice: 8, maxPrice: 2 }).success, false);
});

test("Mongoose product validation rejects a discount above its regular price", async () => {
  const product = new Product({
    shop: new Types.ObjectId(),
    category: new Types.ObjectId(),
    name: "Apples",
    price: 3,
    discountedPrice: 3.01,
    unit: "kg",
    stockQuantity: 4,
  });

  await assert.rejects(product.validate(), (error: unknown) => {
    return (
      error instanceof Error &&
      "errors" in error &&
      typeof error.errors === "object" &&
      error.errors !== null &&
      "discountedPrice" in error.errors
    );
  });
});
