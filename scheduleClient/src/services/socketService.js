import { io } from "socket.io-client";

let socket = null;

export function connectSocket() {
  const token = localStorage.getItem("authToken");

  if (!token) {
    return null;
  }

  if (socket) {
    return socket;
  }

  socket = io(import.meta.env.VITE_API_URL, {
    auth: {
      token,
    },
  });

  socket.on("connect", () => {
    console.log("✅ Socket connected:", socket.id);
  });
  socket.onAny((event, ...args) => {
    console.log("SOCKET EVENT:", event, args);
  });

  socket.on("connect_error", (err) => {
    console.error("❌ Socket error:", err.message);
  });

  socket.on("disconnect", () => {
    console.log("🔌 Socket disconnected");
  });

  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
