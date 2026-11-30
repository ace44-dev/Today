import { AppDataSource } from "./src/database/data-source.ts";

console.log("1. DATA SOURCE IMPORT OK");

try {
  console.log("2. INITIALIZING DATABASE...");
  await AppDataSource.initialize();
  console.log("3. DATABASE INITIALIZED");

  const result = await AppDataSource.query(
    "SELECT current_database() AS db, current_user AS usr"
  );
  console.log("4. CONNECTION OK:", result);
} catch (error) {
  console.error("ERROR NAME:", error?.name);
  console.error("ERROR MESSAGE:", error?.message);
  console.error("ERROR STACK:", error?.stack);
  console.error("ERROR CAUSE:", error?.cause);
  process.exitCode = 1;
} finally {
  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy();
  }
}
