const { Queue, Worker } = require("bullmq");
const { isRedisConnected } = require("./redisService");
const Notification = require("../models/Notification");
const { Log } = require("../utils/logger");

const QUEUE_NAME = "notification-dispatch";
let dispatchQueue = null;
let queueWorker = null;

// Get Redis connection URI or options
const redisOptions = {
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: parseInt(process.env.REDIS_PORT || "6379", 10),
  maxRetriesPerRequest: null // Required by BullMQ
};

// Initialize BullMQ if Redis is available
function initQueue() {
  if (isRedisConnected()) {
    try {
      dispatchQueue = new Queue(QUEUE_NAME, { connection: redisOptions });
      console.log("BullMQ Dispatch Queue Initialized");
      Log("backend", "info", "config", "BullMQ Dispatch Queue Initialized");

      queueWorker = new Worker(
        QUEUE_NAME,
        async (job) => {
          const { studentIds, message, type } = job.data;
          console.log(`Processing batch dispatch job ${job.id} for ${studentIds.length} students`);
          await processDispatch(studentIds, message, type, job.app);
        },
        { 
          connection: redisOptions,
          concurrency: 5 // Process 5 batches in parallel
        }
      );

      queueWorker.on("completed", (job) => {
        Log("backend", "info", "cron_job", `Queue job ${job.id} completed successfully`);
      });

      queueWorker.on("failed", (job, err) => {
        Log("backend", "error", "cron_job", `Queue job ${job.id} failed: ${err.message}`);
      });
    } catch (error) {
      console.warn("Failed to initialize BullMQ:", error.message);
    }
  }
}

// Internal processing function
async function processDispatch(studentIds, message, type, appInstance) {
  const io = appInstance ? appInstance.get("io") : null;
  const { clearCache } = require("./redisService");

  // Process in chunks of 500 to optimize database roundtrips and avoid call-stack size limits
  const chunkSize = 500;
  for (let i = 0; i < studentIds.length; i += chunkSize) {
    const chunk = studentIds.slice(i, i + chunkSize);
    
    // 1. Bulk DB insertion (super fast and optimized)
    let createdDocs = [];
    if (global.dbConnected) {
      try {
        const notificationsData = chunk.map(id => ({
          studentId: id,
          type,
          message,
          isRead: false
        }));
        createdDocs = await Notification.insertMany(notificationsData, { ordered: false });
      } catch (err) {
        console.error("Database insert error during batch dispatch:", err.message);
        Log("backend", "error", "db", "Batch insert failed: " + err.message);
      }
    } else {
      // In-Memory Fallback
      if (!global.mockNotifications) global.mockNotifications = [];
      chunk.forEach(id => {
        const mockDoc = {
          _id: "mock_" + Math.random().toString(36).substr(2, 9),
          studentId: id,
          type,
          message,
          isRead: false,
          createdAt: new Date(),
          updatedAt: new Date()
        };
        global.mockNotifications.unshift(mockDoc);
        createdDocs.push(mockDoc);
      });
    }

    // 2. Real-Time and Cache invalidation for each student
    for (const doc of createdDocs) {
      // Clear Redis cache for the student
      await clearCache(doc.studentId);

      // Push real-time event via Socket.io to the student's room
      if (io) {
        io.to(`student:${doc.studentId}`).emit("new_notification", doc);
      }
    }

    // 3. Simulate calling external third-party service (e.g. Email/SMS gateway)
    // To ensure reliability, we simulate retrying on transient failure
    try {
      await simulateThirdPartyCall(message);
    } catch (error) {
      console.warn("Third-party gateway temporary failure. Retrying...");
      Log("backend", "warn", "service", "Third-party gateway call failed, triggering retry");
      // Retrying logic (normally handled by BullMQ retry options, but simulated here for mock too)
      await new Promise(resolve => setTimeout(resolve, 500));
      await simulateThirdPartyCall(message);
    }
  }
}

async function simulateThirdPartyCall(message) {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 10));
  // 5% chance of transient error
  if (Math.random() < 0.05) {
    throw new Error("SMTP / SMS Gateway timeout");
  }
}

// Main exported interface
async function addBroadcastJob(studentIds, message, type, appInstance) {
  // Try initializing queue if it was not done due to lazy connection
  if (!dispatchQueue && isRedisConnected()) {
    initQueue();
  }

  // Attach app instance to queue worker if active
  if (queueWorker) {
    queueWorker.app = appInstance;
  }

  if (dispatchQueue && isRedisConnected()) {
    // Add job to BullMQ
    const job = await dispatchQueue.add("broadcast-alert", { studentIds, message, type });
    Log("backend", "info", "controller", `Enqueued broadcast job ${job.id} for ${studentIds.length} students`);
    return { queued: true, jobId: job.id };
  } else {
    // In-memory async fallback (run in background using setImmediate)
    console.log("Redis offline. Executing in-memory asynchronous broadcast...");
    Log("backend", "info", "controller", `In-memory asynchronous broadcast started for ${studentIds.length} students`);
    
    setImmediate(async () => {
      try {
        await processDispatch(studentIds, message, type, appInstance);
        Log("backend", "info", "controller", "In-memory asynchronous broadcast completed");
      } catch (err) {
        Log("backend", "error", "controller", "In-memory broadcast error: " + err.message);
      }
    });

    return { queued: true, inMemory: true };
  }
}

module.exports = {
  addBroadcastJob,
  initQueue
};
