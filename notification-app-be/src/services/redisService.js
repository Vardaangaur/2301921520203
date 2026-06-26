const Redis = require("ioredis");
const { Log } = require("../utils/logger");

let redisClient = null;
let redisConnected = false;

try {
  // Use redis URI from env or default to localhost
  const redisUri = process.env.REDIS_URL || "redis://127.0.0.1:6379";
  redisClient = new Redis(redisUri, {
    maxRetriesPerRequest: 1,
    connectTimeout: 2000, // 2 seconds timeout to fail fast
    retryStrategy(times) {
      // Retry once then stop automatic reconnect loops if unavailable
      if (times > 1) return null;
      return 1000;
    }
  });

  redisClient.on("connect", () => {
    redisConnected = true;
    console.log("Redis connected successfully");
    Log("backend", "info", "cache", "Redis connected successfully");
  });

  redisClient.on("error", (err) => {
    if (redisConnected) {
      console.warn("Redis error occurred:", err.message);
      Log("backend", "warn", "cache", "Redis error: " + err.message);
    }
    redisConnected = false;
  });
} catch (error) {
  console.warn("Redis client initialization failed:", error.message);
  redisConnected = false;
}

async function getCache(key) {
  if (!redisConnected || !redisClient) return null;
  try {
    const data = await redisClient.get(key);
    if (data) {
      Log("backend", "debug", "cache", `Cache hit for key: ${key}`);
      return JSON.parse(data);
    }
    Log("backend", "debug", "cache", `Cache miss for key: ${key}`);
  } catch (err) {
    console.error("Redis get error:", err.message);
  }
  return null;
}

async function setCache(key, value, ttl = 60) {
  if (!redisConnected || !redisClient) return;
  try {
    const stringData = JSON.stringify(value);
    await redisClient.set(key, stringData, "EX", ttl);
    Log("backend", "debug", "cache", `Cache set for key: ${key} with TTL: ${ttl}`);
  } catch (err) {
    console.error("Redis set error:", err.message);
  }
}

async function clearCache(studentId) {
  if (!redisConnected || !redisClient) return;
  try {
    // Find all keys matching notifications for this student
    const pattern = `student:notifications:${studentId}:*`;
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(...keys);
      Log("backend", "debug", "cache", `Cleared ${keys.length} cache keys for student ${studentId}`);
    }
  } catch (err) {
    console.error("Redis clear error:", err.message);
  }
}

module.exports = {
  getCache,
  setCache,
  clearCache,
  isRedisConnected: () => redisConnected
};
