const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    studentId: Number,
    type: {
      type: String,
      enum: ["Placement", "Result", "Event"],
    },
    message: String,
    isRead: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ studentId: 1, createdAt: -1 });
notificationSchema.index({ studentId: 1, type: 1, createdAt: -1 });
notificationSchema.index({ studentId: 1, isRead: 1, createdAt: -1 });


module.exports = mongoose.model(
  "Notification",
  notificationSchema
);