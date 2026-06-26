const mongoose = require("mongoose");
const { Log } = require("./utils/logger");

global.dbConnected = false;

async function connectDB() {
    try {
        console.log("Connecting to MongoDB...");
        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 5000 
        });

        console.log("MongoDB Connected");
        global.dbConnected = true;
        Log("backend", "info", "db", "MongoDB Connected successfully");
    } catch (err) {
        console.log("MongoDB Connection Error: " + err.message);
        global.dbConnected = false;
        Log("backend", "error", "db", "MongoDB Connection failed: " + err.message);
    }
}
console.log("DB ENV INSIDE DB.JS:", process.env.MONGO_URI);
module.exports = connectDB;