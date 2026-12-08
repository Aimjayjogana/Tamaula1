
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

async function promoteAdmins() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from your environment.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const result = await mongoose.connection
      .collection("users")
      .updateMany(
        { role: "admin" },
        {
          $set: { role: "super_admin" }
        }
      );

    console.log("Role migration completed.");
    console.log(`Matched accounts: ${result.matchedCount}`);
    console.log(`Promoted accounts: ${result.modifiedCount}`);
  } catch (error) {
    console.error("Role migration failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

promoteAdmins();
