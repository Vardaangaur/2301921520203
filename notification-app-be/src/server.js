const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const app = require("./app");
const connectDB = require("./db");

const http = require("http");
const { Server } = require("socket.io");
const { Log } = require("./utils/logger");

const PORT = process.env.PORT || 5000;

async function start() {
    await connectDB();

    const server = http.createServer(app);
    const io = new Server(server, {
        cors: {
            origin: "*",
            methods: ["GET", "POST", "PATCH"]
        }
    });

    io.on("connection", (socket) => {
        console.log("Client connected:", socket.id);
        
        socket.on("join", (studentId) => {
            if (studentId) {
                const room = `student:${studentId}`;
                socket.join(room);
                console.log(`Socket ${socket.id} joined room: ${room}`);
                Log("backend", "info", "middleware", `Socket ${socket.id} joined room: ${room}`);
            }
        });

        socket.on("disconnect", () => {
            console.log("Client disconnected:", socket.id);
        });
    });

    app.set("io", io);

    server.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
        Log("backend", "info", "config", `Server started on port ${PORT}`);
    });
}

start();