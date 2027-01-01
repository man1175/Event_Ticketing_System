import mongoose from "mongoose";

// Share index setup across concurrent registrations on the same database.
const emailIndexes = new WeakMap();

function ensureEmailIndex(db, users) {
    if (!emailIndexes.has(db)) {
        const ready = users.createIndex({ email: 1 }, { unique: true }).catch(error => {
            emailIndexes.delete(db);
            throw error;
        });
        emailIndexes.set(db, ready);
    }
    return emailIndexes.get(db);
}

export async function saveUser(user) {
    const users = mongoose.connection.collection("users");
    await ensureEmailIndex(mongoose.connection.db, users);
    await users.insertOne(user);
}

export async function findUserByEmail(email) {
    const users = mongoose.connection.collection("users");
    const user = await users.findOne({ email: email });
    return user;
}
export async function findAccountRole(userId) {
  const users = mongoose.connection.collection("users");
  return users.findOne({ id: userId }, { projection: { _id: 0, id: 1, role: 1 } });
}
