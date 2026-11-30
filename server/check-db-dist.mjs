import { AppDataSource } from "./dist/database/data-source.js";

try {
  await AppDataSource.initialize();
  console.log("DATABASE CONNECTED");

  const result = await AppDataSource.query(
    "SELECT current_database() AS db, current_user AS usr"
  );
  console.log("DATABASE INFO:", result);

  const tables = await AppDataSource.query(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
  );
  console.log("EXISTING TABLES:", tables);
} catch (error) {
  console.error("ERROR:", error);
  process.exitCode = 1;
} finally {
  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy();
  }
}
