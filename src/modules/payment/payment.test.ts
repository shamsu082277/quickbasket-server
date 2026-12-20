import assert from "node:assert/strict";
import { test } from "node:test";
import {
  paymentCallbackOutcomeSchema,
  paymentCallbackSchema,
  verifyPaymentSchema,
} from "./payment.validation.js";

test("payment callbacks require a transaction id and optionally accept a validation id", () => {
  assert.equal(
    paymentCallbackSchema.safeParse({ tran_id: "QBabc123", val_id: "VALID123" }).success,
    true,
  );
  assert.equal(paymentCallbackSchema.safeParse({ tran_id: "QBabc123" }).success, true);
  assert.equal(paymentCallbackSchema.safeParse({ val_id: "VALID123" }).success, false);
  assert.equal(paymentCallbackOutcomeSchema.safeParse("ipn").success, true);
  assert.equal(paymentCallbackOutcomeSchema.safeParse("unknown").success, false);
});

test("payment verification accepts only a provider validation id", () => {
  assert.equal(verifyPaymentSchema.safeParse({ val_id: "VALID123" }).success, true);
  assert.equal(verifyPaymentSchema.safeParse({ val_id: "VALID123", status: "VALID" }).success, false);
});
