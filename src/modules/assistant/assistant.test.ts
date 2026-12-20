import assert from "node:assert/strict";
import { test } from "node:test";
import { assistantRequestSchema, assistantResultSchema } from "./assistant.validation.js";

test("assistant requests accept bounded grocery messages only", () => {
  assert.equal(assistantRequestSchema.safeParse({ message: "Suggest breakfast" }).success, true);
  assert.equal(assistantRequestSchema.safeParse({ message: "x".repeat(1001) }).success, false);
  assert.equal(
    assistantRequestSchema.safeParse({ message: "Suggest breakfast", role: "admin" }).success,
    false,
  );
});

test("assistant results require valid product ids and reject extra output fields", () => {
  assert.equal(
    assistantResultSchema.safeParse({
      message: "Try these options.",
      recommendedProductIds: ["507f1f77bcf86cd799439011"],
    }).success,
    true,
  );
  assert.equal(
    assistantResultSchema.safeParse({
      message: "Try this.",
      recommendedProductIds: ["not-a-product"],
    }).success,
    false,
  );
  assert.equal(
    assistantResultSchema.safeParse({
      message: "Try this.",
      recommendedProductIds: [],
      orderId: "untrusted",
    }).success,
    false,
  );
});
