import { seedTasks } from "@/app/lib/seeds";

runSeed().catch((error) => {
  console.error("❌ Seed failed");
  console.error(error);
  process.exit(1);
});

async function runSeed() {
  console.log("⏳ Seeding tasks...");

  const start = Date.now();

  await seedTasks({ count: 100 });

  const end = Date.now();

  console.log(`✅ Seed completed in ${end - start}ms`);

  process.exit(0);
}
