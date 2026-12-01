import { AppDataSource } from "./dist/database/data-source.js";

try {
  await AppDataSource.initialize();

  const result = await AppDataSource.query(
    'SELECT COUNT(*)::int AS total FROM "courses"'
  );

  console.log("O'chirishdan oldingi kurslar soni:", result[0].total);

  const deleted = await AppDataSource.query(
    'DELETE FROM "courses" RETURNING id, title'
  );

  console.log("O'chirilgan kurslar:", deleted);
  console.log("Jami o'chirildi:", deleted.length);
} catch (error) {
  console.error("XATOLIK:", error.message);
  process.exitCode = 1;
} finally {
  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy();
  }
}
