require("dotenv").config();
const bcrypt = require("bcryptjs");
const { memoryOps } = require("./models");

async function createDemoUser() {
  try {
    // Check if demo user already exists
    const existingUser = memoryOps.findUser({ username: "demo" });
    if (existingUser) {
      console.log("Demo user already exists");
      return;
    }

    // Create demo user
    const hashedPassword = await bcrypt.hash("demo123", 12);
    memoryOps.createUser({
      username: "demo",
      password: hashedPassword,
      email: "demo@example.com",
      isAdmin: false
    });

    console.log("✅ Demo user created successfully");
    console.log("Username: demo");
    console.log("Password: demo123");

  } catch (error) {
    console.error("❌ Error creating demo user:", error);
  } finally {
    process.exit(0);
  }
}

createDemoUser();