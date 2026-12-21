import mongoose from "mongoose";

await mongoose.connect(process.env.MONGODB_URI);
console.log("Connected to MongoDB");
await mongoose.disconnect();