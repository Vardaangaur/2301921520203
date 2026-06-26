const express = require("express");
const cors = require("cors");

const logger = require("./middleware/logger");
const notificationRoutes = require("./routes/notification");

const app = express();

app.use(cors());
app.use(express.json());
app.use(logger);

app.use("/notifications", notificationRoutes);

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Campus Notification API"
    });
});

module.exports = app;