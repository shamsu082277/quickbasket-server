import assert from "node:assert/strict";
import { test } from "node:test";
import { Types } from "mongoose";
import { addCartItemSchema, updateCartItemSchema } from "./cart.validation.js";

test("cart item requests require a valid product id and positive integer quantity", () => {
  const productId = new Types.ObjectId().toString();
  assert.equal(addCartItemSchema.safeParse({ productId, quantity: 1 }).success, true);
  assert.equal(addCartItemSchema.safeParse({ productId, quantity: 0 }).success, false);
  assert.equal(addCartItemSchema.safeParse({ productId, quantity: 1.5 }).success, false);
});

test("cart updates reject frontend-supplied price fields", () => {
  assert.equal(updateCartItemSchema.safeParse({ quantity: 3 }).success, true);
  assert.equal(
    updateCartItemSchema.safeParse({ quantity: 3, unitPrice: 0.01 }).success,
    false,
  );
});
