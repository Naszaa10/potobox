const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

// Store active rooms: roomId -> { host: socketId, guest: socketId | null }
const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

io.on('connection', (socket) => {
  socket.on('create-room', (callback) => {
    let roomId = generateRoomCode();
    while (rooms.has(roomId)) {
      roomId = generateRoomCode();
    }
    rooms.set(roomId, { host: socket.id, guest: null });
    socket.join(roomId);
    socket.data.roomId = roomId;
    socket.data.role = 'host';
    callback({ ok: true, roomId });
  });

  socket.on('join-room', (roomId, callback) => {
    const code = String(roomId || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      return callback({ ok: false, error: 'Room tidak ditemukan.' });
    }
    if (room.guest && room.guest !== socket.id) {
      return callback({ ok: false, error: 'Room sudah penuh (maksimal 2 orang).' });
    }
    room.guest = socket.id;
    socket.join(code);
    socket.data.roomId = code;
    socket.data.role = 'guest';
    callback({ ok: true, roomId: code });

    // Notify host that guest joined
    io.to(room.host).emit('peer-joined', { peerId: socket.id });
  });

  // WebRTC signaling
  socket.on('webrtc-offer', ({ roomId, offer }) => {
    socket.to(roomId).emit('webrtc-offer', { offer });
  });

  socket.on('webrtc-answer', ({ roomId, answer }) => {
    socket.to(roomId).emit('webrtc-answer', { answer });
  });

  socket.on('webrtc-ice-candidate', ({ roomId, candidate }) => {
    socket.to(roomId).emit('webrtc-ice-candidate', { candidate });
  });

  // Synchronized photobooth events
  socket.on('start-session', ({ roomId, settings }) => {
    io.to(roomId).emit('session-started', { settings });
  });

  socket.on('countdown-tick', ({ roomId, count, poseIndex }) => {
    socket.to(roomId).emit('countdown-tick', { count, poseIndex });
  });

  socket.on('capture-now', ({ roomId, poseIndex }) => {
    io.to(roomId).emit('capture-now', { poseIndex });
  });

  socket.on('share-captured-frame', ({ roomId, poseIndex, imageData }) => {
    socket.to(roomId).emit('peer-captured-frame', { poseIndex, imageData });
  });

  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    if (room.host === socket.id) {
      socket.to(roomId).emit('peer-left', { reason: 'Host meninggalkan room.' });
      rooms.delete(roomId);
    } else if (room.guest === socket.id) {
      room.guest = null;
      socket.to(roomId).emit('peer-left', { reason: 'Teman meninggalkan room.' });
    }
  });
});

server.listen(PORT, () => {
  console.log(`Photobox server running at http://localhost:${PORT}`);
});
