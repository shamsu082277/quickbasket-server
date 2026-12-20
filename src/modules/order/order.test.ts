import assert from "node:assert/strict";
import { test } from "node:test";
import { Types } from "mongoose";
import { checkoutSchema } from "./order.validation.js";
import { distanceBetweenPointsKm } from "../../utils/distance.js";

test("checkout requires an idempotency key and rejects client-controlled totals or shop ids", () => {
  const request = {
    addressId: new Types.ObjectId().toString(),
    contactNumber: "+8801712345678",
    paymentMethod: "cash_on_delivery",
    idempotencyKey: "b5d4b8f5-1a48-4db4-b0f2-4c69f449d77c",
  };
  assert.equal(checkoutSchema.safeParse(request).success, true);
  assert.equal(
    checkoutSchema.safeParse({ ...request, total: 1, shopId: new Types.ObjectId().toString() })
      .success,
    false,
  );
  assert.equal(checkoutSchema.safeParse({ ...request, idempotencyKey: "invalid" }).success, false);
});

test("delivery distance uses both shop and customer GeoJSON coordinates", () => {
  const distance = distanceBetweenPointsKm(
    { type: "Point", coordinates: [0, 0] },
    { type: "Point", coordinates: [1, 0] },
  );
  assert.ok(distance > 111 && distance < 112);
});
