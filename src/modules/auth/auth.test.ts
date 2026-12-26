import assert from "node:assert/strict";
import { test } from "node:test";
import { User } from "../user/user.model.js";
import { registerSchema, updateProfileSchema } from "./auth.validation.js";

const registration = {
  name: "QuickBasket User",
  email: "user@example.com",
  password: "correct-horse-battery",
};

test("new users receive a unique URL-safe default username", () => {
  const first = new User({
    ...registration,
    authProvider: "local",
    passwordHash: "hashed-password",
  });
  const second = new User({
    ...registration,
    authProvider: "local",
    passwordHash: "hashed-password",
  });

  assert.match(first.username, /^user-[a-f\d]{24}$/);
  assert.notEqual(first.username, second.username);
});

test("MongoDB enforces username uniqueness", () => {
  const usernameIndex = User.schema
    .indexes()
    .find(([fields]) => fields.username === 1);

  assert.equal(usernameIndex?.[1].unique, true);
});

test("registration normalizes optional usernames and accepts a bounded image", () => {
  const profilePicture =
    "data:image/png;base64," +
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");
  const result = registerSchema.parse({
    ...registration,
    username: "  Quick_Basket ",
    profilePicture,
  });

  assert.equal(result.username, "quick_basket");
  assert.equal(result.profilePicture, profilePicture);
  assert.equal(registerSchema.parse(registration).username, undefined);
});

test("profile updates accept contact details but cannot replace the registration picture", () => {
  assert.equal(
    updateProfileSchema.safeParse({
      username: "new_username",
      phoneNumber: "+8801712345678",
      address: "12 Market Road",
    }).success,
    true,
  );
  assert.equal(
    updateProfileSchema.safeParse({
      profilePicture: "data:image/png;base64,AA==",
    }).success,
    false,
  );
  assert.equal(
    updateProfileSchema.safeParse({ username: "invalid username" }).success,
    false,
  );
});

test("registration rejects unsupported and oversized profile pictures", () => {
  const svgPicture = `data:image/png;base64,${Buffer.from("<svg/>").toString("base64")}`;
  const oversizedPicture =
    "data:image/png;base64," +
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      Buffer.alloc(512 * 1024),
    ]).toString("base64");

  assert.equal(
    registerSchema.safeParse({ ...registration, profilePicture: svgPicture }).success,
    false,
  );
  assert.equal(
    registerSchema.safeParse({ ...registration, profilePicture: oversizedPicture }).success,
    false,
  );
});
