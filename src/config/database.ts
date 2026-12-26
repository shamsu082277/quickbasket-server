import mongoose from "mongoose";
import { env } from "./env.js";
import { User, defaultUsernameForId } from "../modules/user/user.model.js";

export const connectDatabase = async (): Promise<void> => {
  await mongoose.connect(env.MONGODB_URI);
  const usersWithoutUsername = await User.find({ username: { $exists: false } })
    .select("_id")
    .lean();
  if (usersWithoutUsername.length > 0) {
    await User.bulkWrite(
      usersWithoutUsername.map(({ _id }) => ({
        updateOne: {
          filter: { _id, username: { $exists: false } },
          update: { $set: { username: defaultUsernameForId(_id.toString()) } },
        },
      })),
    );
    console.info(`Added public usernames to ${usersWithoutUsername.length} existing users`);
  }
  await User.collection.createIndex(
    { username: 1 },
    {
      unique: true,
      name: "username_1",
      partialFilterExpression: { username: { $type: "string" } },
    },
  );
  console.info("Connected to MongoDB");
};
