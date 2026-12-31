import { prisma } from "../../lib/prisma";
import { MOCK_PRODUCTS } from "../mockData/products";

async function main() {
  const count = await prisma.product.count();
  if (count > 0) {
    console.log(`Products already exist (${count}), skipping seed.`);
    return;
  }

  await prisma.product.createMany({
    data: MOCK_PRODUCTS.map((p) => ({
      title: p.title,
      description: p.description,
      image: p.image,
      category: p.category,
      price: p.price,
      currency: "USD",
      availability: p.availability,
      stockQuantity: 100,
      reservedQuantity: 0,
    })),
  });

  const newCount = await prisma.product.count();
  console.log(`Seeded ${newCount} products.`);
}

main()
  .catch((err) => {
    console.error("Failed to seed products", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

