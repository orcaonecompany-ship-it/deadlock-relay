const { WebSocketServer } = require("ws");
const PORT = process.env.PORT || 3001;
const wss  = new WebSocketServer({ port: PORT });
const rooms = new Map();
const queue = [];
let nextRoom = 1;

function send(ws, obj) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(obj));
}

wss.on("connection", (ws) => {
  ws.player = null;
  ws.on("message", (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === "JOIN") {
      ws.player = { id: msg.userId || "p_" + Math.random().toString(36).slice(2,8), name: msg.userName || "DEV", roomId: null, side: null, taps: 0 };
      if (queue.length > 0) {
        const other  = queue.shift();
        const roomId = "room_" + nextRoom++;
        ws.player.roomId = roomId; ws.player.side = "RIGHT";
        other.player.roomId = roomId; other.player.side = "LEFT";
        rooms.set(roomId, { left: other, right: ws });
        send(other, { type: "MATCHED", roomId, side: "LEFT",  opponent: { name: ws.player.name, id: ws.player.id } });
        send(ws,    { type: "MATCHED", roomId, side: "RIGHT", opponent: { name: other.player.name, id: other.player.id } });
        console.log("MATCH: " + other.player.name + " vs " + ws.player.name);
      } else {
        queue.push(ws);
        send(ws, { type: "WAITING" });
        console.log("QUEUE: " + ws.player.name);
      }
    }
    if (msg.type === "TAP" && ws.player && ws.player.roomId) {
      ws.player.taps++;
      const room  = rooms.get(ws.player.roomId);
      const other = ws.player.side === "LEFT" ? room.right : room.left;
      send(other, { type: "OPPONENT_TAP", taps: ws.player.taps });
    }
    if (msg.type === "DONE" && ws.player && ws.player.roomId) {
      const room  = rooms.get(ws.player.roomId);
      const other = ws.player.side === "LEFT" ? room.right : room.left;
      send(ws,    { type: "WIN"  });
      send(other, { type: "LOSE" });
      rooms.delete(ws.player.roomId);
    }
  });
  ws.on("close", () => {
    const qi = queue.indexOf(ws);
    if (qi !== -1) { queue.splice(qi, 1); return; }
    if (ws.player && ws.player.roomId) {
      const room  = rooms.get(ws.player.roomId);
      const other = ws.player.side === "LEFT" ? room.right : room.left;
      send(other, { type: "OPPONENT_LEFT" });
      rooms.delete(ws.player.roomId);
    }
  });
});
console.log("Deadlock relay running on port " + PORT);