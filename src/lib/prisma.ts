import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var prismaGlobal: PrismaClient | undefined;
}

const createPrismaClient = () => {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
};

export const prisma: PrismaClient = global.prismaGlobal || createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.prismaGlobal = prisma;
}

// Test database connection on startup
async function testConnection() {
  const maxRetries = 10;
  let retries = 0;

  console.log("🔌 Attempting to connect to database...");
  console.log(
    `📍 Database URL: ${process.env.DATABASE_URL?.replace(
      /:[^:@]*@/,
      ":****@"
    )}`
  );

  while (retries < maxRetries) {
    try {
      await prisma.$connect();
      console.log("✅ Database connection successful!");
      console.log(
        `🗄️  Connected to: ${
          process.env.DATABASE_URL?.split("@")[1]?.split("?")[0] || "database"
        }`
      );
      return;
    } catch (error) {
      retries++;
      console.log(
        `⚠️  Database connection attempt ${retries}/${maxRetries} failed, retrying in 2s...`
      );

      if (retries >= maxRetries) {
        console.error(
          "❌ Failed to connect to database after",
          maxRetries,
          "attempts"
        );
        console.error("🔍 Error details:", error);
        if (error instanceof Error) {
          console.error("   Error message:", error.message);
          console.error("   Error name:", error.name);
        }
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

// Test connection on startup (both development and production)
testConnection().catch((error) => {
  console.error("💥 Fatal database connection error:", error);
  process.exit(1);
});
