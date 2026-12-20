import assert from "node:assert/strict";
import { test } from "node:test";
import { analyticsQuerySchema } from "./analytics.validation.js";

test("analytics query bounds recent data and validates date ranges", () => {
  const parsed = analyticsQuerySchema.parse({ page: "2", pageSize: "50" });
  assert.equal(parsed.page, 2);
  assert.equal(parsed.pageSize, 50);
  assert.equal(
    analyticsQuerySchema.safeParse({ pageSize: 101 }).success,
    false,
  );
  assert.equal(
    analyticsQuerySchema.safeParse({
      from: "2025-02-02T00:00:00.000Z",
      to: "2025-02-01T00:00:00.000Z",
    }).success,
    false,
  );
});
