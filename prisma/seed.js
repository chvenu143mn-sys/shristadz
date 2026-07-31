require("dotenv").config({ path: ".env" });
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const categories = [
  { name: "Tech", slug: "tech", icon: "Cpu" },
  { name: "Home", slug: "home", icon: "Home" },
  { name: "Fashion", slug: "fashion", icon: "Shirt" },
  { name: "Beauty", slug: "beauty", icon: "Sparkles" },
  { name: "Fitness", slug: "fitness", icon: "Dumbbell" },
  { name: "Food", slug: "food", icon: "UtensilsCrossed" },
  { name: "Travel", slug: "travel", icon: "Plane" },
];

async function main() {
  console.log("Seeding categories (non-destructive)...");
  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, icon: cat.icon },
      create: cat,
    });
    console.log("  upserted:", cat.slug);
  }
  const count = await prisma.category.count();
  console.log("Done. Total categories:", count);
}

main()
  .catch((e) => {
    console.error("Seed failed:", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
