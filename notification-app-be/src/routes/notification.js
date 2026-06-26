const express = require("express");
const Notification = require("../models/Notification");
const { getCache, setCache, clearCache } = require("../services/redisService");
const { addBroadcastJob } = require("../services/queue");
const { getAccessToken, Log } = require("../utils/logger");

const router = express.Router();

// Mock in-memory database fallback to ensure frontend has seed data even if MongoDB connection is offline
const mockSeeds = [
  {
    _id: "mock_seed_1",
    studentId: 101,
    type: "Placement",
    message: "Amazon Hiring Drive Tomorrow",
    isRead: false,
    createdAt: new Date(Date.now() - 3600000),
    updatedAt: new Date(Date.now() - 3600000)
  },
  {
    _id: "mock_seed_2",
    studentId: 101,
    type: "Result",
    message: "Semester 4 Results Published",
    isRead: false,
    createdAt: new Date(Date.now() - 7200000),
    updatedAt: new Date(Date.now() - 7200000)
  },
  {
    _id: "mock_seed_3",
    studentId: 101,
    type: "Event",
    message: "Hackathon Registration Open",
    isRead: true,
    createdAt: new Date(Date.now() - 86400000),
    updatedAt: new Date(Date.now() - 86400000)
  }
];

if (!global.mockNotifications) {
  global.mockNotifications = [...mockSeeds];
}
if (!global.readExternalIds) {
  global.readExternalIds = [];
}

// 1. Fetch Student Notifications (supports pagination, filtering, and caching)
router.get("/", async (req, res) => {
  const studentId = Number(req.query.studentId) || 101;
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const type = req.query.notification_type; // 'All', 'Placement', 'Result', 'Event'

  const cacheKey = `student:notifications:${studentId}:${type || "All"}:${page}:${limit}`;

  // Try Redis cache first
  try {
    const cachedData = await getCache(cacheKey);
    if (cachedData) {
      Log("backend", "info", "controller", `Served student ${studentId} notifications from cache`);
      return res.json(cachedData);
    }
  } catch (err) {
    console.error("Cache retrieval failed:", err.message);
  }

  let result = null;

  if (global.dbConnected) {
    try {
      const query = { studentId };
      if (type && type !== "All") {
        query.type = type;
      }
      
      const data = await Notification.find(query)
        .skip((page - 1) * limit)
        .limit(limit)
        .sort({ createdAt: -1 });

      const total = await Notification.countDocuments(query);
      result = { total, page, limit, data };
      
      Log("backend", "info", "controller", `Queried database for student ${studentId} notifications`);
      // Save to cache
      await setCache(cacheKey, result, 60);
    } catch (err) {
      Log("backend", "error", "controller", "DB query error: " + err.message);
      return res.status(500).json({ error: "Database error" });
    }
  } else {
    // In-memory mock fallback
    let filtered = global.mockNotifications.filter(n => n.studentId === studentId);
    if (type && type !== "All") {
      filtered = filtered.filter(n => n.type === type);
    }
    
    // Sort descending by createdAt
    filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    const startIdx = (page - 1) * limit;
    const paginated = filtered.slice(startIdx, startIdx + limit);
    result = {
      total: filtered.length,
      page,
      limit,
      data: paginated
    };
    Log("backend", "info", "controller", `Served student ${studentId} notifications from in-memory fallback`);
  }

  return res.json(result);
});

// 2. Mark Notification as Read
router.patch("/:id/read", async (req, res) => {
  const { id } = req.params;

  // If it's a UUID, it belongs to the external priority feed
  const isExternalUUID = id.match(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/);
  
  if (isExternalUUID) {
    if (!global.readExternalIds.includes(id)) {
      global.readExternalIds.push(id);
    }
    Log("backend", "info", "controller", `Marked external notification ${id} as read`);
    return res.json({ id, isRead: true });
  }

  // Handle local notifications
  if (global.dbConnected && !id.startsWith("mock_")) {
    try {
      const updated = await Notification.findByIdAndUpdate(
        id,
        { isRead: true },
        { new: true }
      );
      if (!updated) {
        return res.status(404).json({ error: "Notification not found" });
      }
      // Invalidate cache
      await clearCache(updated.studentId);
      Log("backend", "info", "controller", `Marked notification ${id} as read in DB`);
      return res.json(updated);
    } catch (err) {
      Log("backend", "error", "controller", "Failed to mark as read in DB: " + err.message);
      return res.status(500).json({ error: "Database error" });
    }
  } else {
    // In-memory fallback
    const item = global.mockNotifications.find(n => n._id === id);
    if (!item) {
      return res.status(404).json({ error: "Notification not found in-memory" });
    }
    item.isRead = true;
    Log("backend", "info", "controller", `Marked notification ${id} as read in-memory`);
    return res.json(item);
  }
});

// 3. Priority Inbox Route (handles external API sorting in-memory)
router.get("/priority", async (req, res) => {
  try {
    const token = await getAccessToken();
    if (!token) {
      throw new Error("Unable to obtain access token");
    }

    const response = await fetch("http://4.224.186.213/evaluation-service/notifications", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!response.ok) {
      throw new Error(`External API returned status ${response.status}`);
    }

    const data = await response.json();
    const rawList = data.notifications || [];

    // Filter for unread items only (filtering out IDs in global.readExternalIds)
    const unreadList = rawList.filter(item => !global.readExternalIds.includes(item.ID));

    // Type Weights sorting: Placement (3) > Result (2) > Event (1)
    const typeWeights = {
      Placement: 3,
      Result: 2,
      Event: 1
    };

    unreadList.sort((a, b) => {
      const weightA = typeWeights[a.Type] || 0;
      const weightB = typeWeights[b.Type] || 0;
      
      // If weights differ, sort descending by weight
      if (weightB !== weightA) {
        return weightB - weightA;
      }
      
      // If weights are equal, sort descending by recency (Timestamp)
      return new Date(b.Timestamp) - new Date(a.Timestamp);
    });

    // Return the top 10 items
    const top10 = unreadList.slice(0, 10);
    Log("backend", "info", "service", `Fetched and sorted priority inbox, returning ${top10.length} items`);
    return res.json({
      total: unreadList.length,
      data: top10
    });
  } catch (error) {
    Log("backend", "error", "service", "Priority inbox error: " + error.message);
    return res.status(500).json({ error: "Failed to fetch priority inbox: " + error.message });
  }
});

// 4. Broad-Broadcast Dispatch Endpoint
router.post("/broadcast", async (req, res) => {
  const { studentIds, message, type } = req.body;

  if (!message || !type) {
    return res.status(400).json({ error: "Missing message or type" });
  }

  // Generate 50,000 student IDs if none provided (for scale test)
  const ids = studentIds || Array.from({ length: 50000 }, (_, i) => i + 1);

  try {
    const queueRes = await addBroadcastJob(ids, message, type, req.app);
    Log("backend", "info", "controller", `Enqueued broadcast message for ${ids.length} students`);
    return res.json({
      success: true,
      message: `Asynchronous broadcast queued successfully for ${ids.length} students.`,
      queueRes
    });
  } catch (error) {
    Log("backend", "error", "controller", "Broadcast queueing failed: " + error.message);
    return res.status(500).json({ error: "Failed to initiate broadcast queue" });
  }
});

// 5. Single Notification Trigger (useful for testing real-time socket connections)
router.post("/", async (req, res) => {
  const { studentId, message, type } = req.body;

  if (!studentId || !message || !type) {
    return res.status(400).json({ error: "Missing fields: studentId, message, or type" });
  }

  let newDoc = null;

  if (global.dbConnected) {
    try {
      newDoc = new Notification({ studentId, message, type, isRead: false });
      await newDoc.save();
      await clearCache(studentId);
    } catch (err) {
      Log("backend", "error", "controller", "Single creation db failed: " + err.message);
      return res.status(500).json({ error: "Database error" });
    }
  } else {
    // In-memory fallback
    newDoc = {
      _id: "mock_" + Math.random().toString(36).substr(2, 9),
      studentId: Number(studentId),
      type,
      message,
      isRead: false,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    global.mockNotifications.unshift(newDoc);
  }

  // Emit WebSocket push event
  const io = req.app.get("io");
  if (io) {
    io.to(`student:${studentId}`).emit("new_notification", newDoc);
    console.log(`WebSocket event emitted to student:${studentId}`);
  }

  Log("backend", "info", "controller", `Created single notification for student ${studentId}`);
  return res.status(201).json(newDoc);
});

module.exports = router;