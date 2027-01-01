import { connectDatabase, disconnectDatabase } from "./src/config/database.js";

await connectDatabase();
console.log("Connected to MongoDB");
await disconnectDatabase();
