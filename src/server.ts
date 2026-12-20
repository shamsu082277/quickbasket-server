import app from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";

const startServer = async (): Promise<void> => {
  await connectDatabase();

  app.listen(env.PORT, () => {
    console.info(`QuickBasket API listening on port ${env.PORT}`);
  });
};

startServer().catch((error: unknown) => {
  console.error("Failed to start QuickBasket API", error);
  process.exitCode = 1;
});
