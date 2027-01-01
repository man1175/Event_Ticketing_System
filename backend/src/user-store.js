import mongoose from "mongoose";

export async function saveUser(user) {
    const users = mongoose.connection.collection("users");
    await users.insertOne(user);
}

export async function findUserByEmail(email) {
    const users = mongoose.connection.collection("users");
    const user = await users.findOne({ email: email });
    return user;
}