const mongoose = require("mongoose");
const Notification = require("./models/Notification");

mongoose.connect("mongodb://127.0.0.1:27017/notificationDB");

async function seed() {
  await Notification.deleteMany();

  await Notification.insertMany([
    {
      studentId: 101,
      type: "Placement",
      message: "Amazon Hiring Drive Tomorrow",
      isRead: false,
    },
    {
      studentId: 101,
      type: "Result",
      message: "Semester 4 Results Published",
      isRead: false,
    },
    {
      studentId: 101,
      type: "Event",
      message: "Hackathon Registration Open",
      isRead: true,
    },
  ]);

  console.log("Data Inserted");
  process.exit();
}

seed();