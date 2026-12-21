const socket = io();

// DOM Elements
const btnModeLocal = document.getElementById('btnModeLocal');
const btnModeOnline = document.getElementById('btnModeOnline');
const roomPanel = document.getElementById('roomPanel');
const roomStatusBadge = document.getElementById('roomStatusBadge');
const roomActions = document.getElementById('roomActions');
const roomInfo = document.getElementById('roomInfo');
const btnCreateRoom = document.getElementById('btnCreateRoom');
const btnJoinRoom = document.getElementById('btnJoinRoom');
const inputRoomCode = document.getElementById('inputRoomCode');
const displayRoomCode = document.getElementById('displayRoomCode');
const btnCopyCode = document.getElementById('btnCopyCode');
const peerStatusText = document.getElementById('peerStatusText');

const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const remoteVideoWrapper = document.getElementById('remoteVideoWrapper');
const countdownOverlay = document.getElementById('countdownOverlay');
const countdownNumber = document.getElementById('countdownNumber');
const poseIndicator = document.getElementById('poseIndicator');
const flashOverlay = document.getElementById('flashOverlay');

const selectPoses = document.getElementById('selectPoses');
const selectTimer = document.getElementById('selectTimer');
const btnMirror = document.getElementById('btnMirror');
const btnStartCapture = document.getElementById('btnStartCapture');
const btnRetake = document.getElementById('btnRetake');
const btnDownload = document.getElementById('btnDownload');

const stripCanvas = document.getElementById('stripCanvas');
const ctx = stripCanvas.getContext('2d');
const inputCaption = document.getElementById('inputCaption');

// State
let mode = 'local'; // 'local' | 'online'
let localStream = null;
let peerConnection = null;
let currentRoomId = null;
let isHost = false;
let peerConnected = false;
let mirrored = true;
let isCapturing = false;

let capturedPhotos = []; // Array of HTMLImageElement or Canvas
let peerFrames = {}; // poseIndex -> Image
let localFrames = {}; // poseIndex -> Canvas

let stripSettings = {
  frame: 'white',
  filter: 'none',
  caption: '',
  sticker: 'none',
  poses: 4,
};

const FRAME_COLORS = {
  white: { bg: '#ffffff', text: '#18181b', border: '#e5e7eb' },
  black: { bg: '#18181b', text: '#f4f4f6', border: '#27272a' },
  pink: { bg: '#ffd6e0', text: '#590d22', border: '#ffb3c6' },
  cream: { bg: '#f5ebe0', text: '#4a3f35', border: '#e3d5ca' },
  sky: { bg: '#d8e2dc', text: '#2b3a35', border: '#b8c9c0' },
};

const RTC_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

// Audio helper (synthesized beep & shutter)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playBeep(freq = 660, duration = 0.08) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playShutter() {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const bufferSize = audioCtx.sampleRate * 0.1;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.25;
  noise.connect(gain);
  gain.connect(audioCtx.destination);
  noise.start();
}

// Initialize Camera
async function initCamera() {
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' },
      audio: false,
    });
    localVideo.srcObject = localStream;
    localVideo.classList.toggle('mirrored', mirrored);
  } catch (err) {
    alert('Tidak dapat mengakses kamera. Pastikan izin kamera diberikan di browser.');
    console.error(err);
  }
}

// Mode Switching
function setMode(newMode) {
  mode = newMode;
  btnModeLocal.classList.toggle('active', mode === 'local');
  btnModeOnline.classList.toggle('active', mode === 'online');
  roomPanel.classList.toggle('hidden', mode === 'local');
  remoteVideoWrapper.classList.toggle('hidden', mode === 'local' || !peerConnected);
}

btnModeLocal.addEventListener('click', () => setMode('local'));
btnModeOnline.addEventListener('click', () => setMode('online'));

btnMirror.addEventListener('click', () => {
  mirrored = !mirrored;
  btnMirror.textContent = `Mirror: ${mirrored ? 'ON' : 'OFF'}`;
  btnMirror.classList.toggle('active', mirrored);
  localVideo.classList.toggle('mirrored', mirrored);
});

// Room & WebRTC Logic
btnCreateRoom.addEventListener('click', () => {
  socket.emit('create-room', (res) => {
    if (!res.ok) return alert(res.error);
    currentRoomId = res.roomId;
    isHost = true;
    showRoomJoined(res.roomId, 'Menunggu teman bergabung...');
  });
});

btnJoinRoom.addEventListener('click', () => {
  const code = inputRoomCode.value.trim().toUpperCase();
  if (!code) return alert('Masukkan kode room!');
  joinRoomByCode(code);
});

function joinRoomByCode(code) {
  socket.emit('join-room', code, async (res) => {
    if (!res.ok) return alert(res.error);
    currentRoomId = res.roomId;
    isHost = false;
    showRoomJoined(res.roomId, 'Terhubung ke room! Menyiapkan video...');
    await startWebRTC(false);
  });
}

function showRoomJoined(roomId, statusMsg) {
  roomActions.classList.add('hidden');
  roomInfo.classList.remove('hidden');
  displayRoomCode.textContent = roomId;
  peerStatusText.textContent = statusMsg;
  roomStatusBadge.textContent = `Room: ${roomId}`;
}

btnCopyCode.addEventListener('click', () => {
  const url = `${window.location.origin}/?room=${currentRoomId}`;
  navigator.clipboard.writeText(url);
  btnCopyCode.textContent = 'Tersalin!';
  setTimeout(() => (btnCopyCode.textContent = 'Salin Link'), 2000);
});

async function startWebRTC(initiator) {
  peerConnection = new RTCPeerConnection(RTC_CONFIG);

  if (localStream) {
    localStream.getTracks().forEach((track) => peerConnection.addTrack(track, localStream));
  }

  peerConnection.ontrack = (event) => {
    remoteVideo.srcObject = event.streams[0];
    peerConnected = true;
    remoteVideoWrapper.classList.remove('hidden');
    roomStatusBadge.textContent = 'Terhubung Berdua';
    roomStatusBadge.classList.add('connected');
    peerStatusText.textContent = 'Teman sudah bergabung! Siap foto bareng.';
  };

  peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('webrtc-ice-candidate', {
        roomId: currentRoomId,
        candidate: event.candidate,
      });
    }
  };

  if (initiator) {
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    socket.emit('webrtc-offer', { roomId: currentRoomId, offer });
  }
}

socket.on('peer-joined', async () => {
  peerStatusText.textContent = 'Teman bergabung! Menghubungkan video...';
  await startWebRTC(true);
});

socket.on('webrtc-offer', async ({ offer }) => {
  if (!peerConnection) await startWebRTC(false);
  await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  socket.emit('webrtc-answer', { roomId: currentRoomId, answer });
});

socket.on('webrtc-answer', async ({ answer }) => {
  if (peerConnection) {
    await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  }
});

socket.on('webrtc-ice-candidate', async ({ candidate }) => {
  if (peerConnection && candidate) {
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {
      console.error(e);
    }
  }
});

socket.on('peer-left', ({ reason }) => {
  peerConnected = false;
  remoteVideoWrapper.classList.add('hidden');
  roomStatusBadge.textContent = 'Teman Keluar';
  roomStatusBadge.classList.remove('connected');
  peerStatusText.textContent = reason;
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
});

// Capture Flow
btnStartCapture.addEventListener('click', () => {
  if (isCapturing) return;
  const poses = parseInt(selectPoses.value, 10);
  const timer = parseInt(selectTimer.value, 10);
  stripSettings.poses = poses;

  if (mode === 'online' && currentRoomId) {
    socket.emit('start-session', {
      roomId: currentRoomId,
      settings: { poses, timer },
    });
  } else {
    runCaptureSession(poses, timer, false);
  }
});

btnRetake.addEventListener('click', () => {
  capturedPhotos = [];
  localFrames = {};
  peerFrames = {};
  btnDownload.disabled = true;
  btnRetake.classList.add('hidden');
  renderStrip();
});

socket.on('session-started', ({ settings }) => {
  if (!isHost) {
    selectPoses.value = settings.poses;
    selectTimer.value = settings.timer;
    stripSettings.poses = settings.poses;
  }
  runCaptureSession(settings.poses, settings.timer, true);
});

async function runCaptureSession(poses, timerSec, isOnlineSync) {
  isCapturing = true;
  btnStartCapture.disabled = true;
  capturedPhotos = [];
  localFrames = {};
  peerFrames = {};

  for (let i = 0; i < poses; i++) {
    poseIndicator.textContent = `Pose ${i + 1} / ${poses}`;
    countdownOverlay.classList.remove('hidden');

    for (let c = timerSec; c >= 1; c--) {
      countdownNumber.textContent = c;
      playBeep(660, 0.08);
      await sleep(1000);
    }

    countdownOverlay.classList.add('hidden');
    triggerFlash();
    playShutter();

    const frameCanvas = captureVideoFrame(localVideo, mirrored);
    if (isOnlineSync && peerConnected) {
      localFrames[i] = frameCanvas;
      const dataUrl = frameCanvas.toDataURL('image/jpeg', 0.85);
      socket.emit('share-captured-frame', {
        roomId: currentRoomId,
        poseIndex: i,
        imageData: dataUrl,
      });
      await waitForPeerOrCompose(i);
    } else {
      capturedPhotos.push(frameCanvas);
      renderStrip();
    }

    if (i < poses - 1) {
      await sleep(800);
    }
  }

  isCapturing = false;
  btnStartCapture.disabled = false;
  btnRetake.classList.remove('hidden');
  btnDownload.disabled = false;
}

socket.on('peer-captured-frame', ({ poseIndex, imageData }) => {
  const img = new Image();
  img.onload = () => {
    peerFrames[poseIndex] = img;
    tryComposeOnlinePose(poseIndex);
  };
  img.src = imageData;
});

async function waitForPeerOrCompose(poseIndex) {
  for (let t = 0; t < 30; t++) {
    if (peerFrames[poseIndex]) {
      tryComposeOnlinePose(poseIndex);
      return;
    }
    await sleep(150);
  }
  // Fallback if peer frame didn't arrive in time
  if (localFrames[poseIndex] && !capturedPhotos[poseIndex]) {
    capturedPhotos[poseIndex] = localFrames[poseIndex];
    renderStrip();
  }
}

function tryComposeOnlinePose(poseIndex) {
  const localC = localFrames[poseIndex];
  const peerImg = peerFrames[poseIndex];
  if (!localC || !peerImg) return;

  const combined = document.createElement('canvas');
  combined.width = 640;
  combined.height = 480;
  const cCtx = combined.getContext('2d');

  // Side-by-side split
  cCtx.drawImage(localC, 0, 0, localC.width, localC.height, 0, 0, 320, 480);
  cCtx.drawImage(peerImg, 0, 0, peerImg.width, peerImg.height, 320, 0, 320, 480);

  // Subtle divider line
  cCtx.fillStyle = 'rgba(255,255,255,0.4)';
  cCtx.fillRect(319, 0, 2, 480);

  capturedPhotos[poseIndex] = combined;
  renderStrip();
}

function captureVideoFrame(videoEl, isMirrored) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const cCtx = canvas.getContext('2d');

  if (isMirrored) {
    cCtx.translate(canvas.width, 0);
    cCtx.scale(-1, 1);
  }
  cCtx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function triggerFlash() {
  flashOverlay.classList.add('active');
  setTimeout(() => flashOverlay.classList.remove('active'), 160);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Photostrip Renderer
function renderStrip() {
  const poses = stripSettings.poses;
  const padding = 24;
  const photoW = 372;
  const photoH = 248;
  const gap = 16;
  const footerH = 84;

  const totalH = padding * 2 + poses * photoH + (poses - 1) * gap + footerH;
  stripCanvas.width = 420;
  stripCanvas.height = totalH;

  const theme = FRAME_COLORS[stripSettings.frame] || FRAME_COLORS.white;

  // Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, stripCanvas.width, stripCanvas.height);

  // Draw each photo slot
  for (let i = 0; i < poses; i++) {
    const y = padding + i * (photoH + gap);
    const photo = capturedPhotos[i];

    ctx.save();
    if (photo) {
      ctx.filter = stripSettings.filter;
      ctx.drawImage(photo, padding, y, photoW, photoH);
    } else {
      ctx.fillStyle = theme.border;
      ctx.fillRect(padding, y, photoW, photoH);
      ctx.fillStyle = theme.text;
      ctx.globalAlpha = 0.35;
      ctx.font = '600 18px Outfit, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Pose ${i + 1}`, stripCanvas.width / 2, y + photoH / 2 + 6);
    }
    ctx.restore();

    // Sticker overlay per slot
    if (stripSettings.sticker !== 'none') {
      drawStickers(padding, y, photoW, photoH, stripSettings.sticker);
    }
  }

  // Footer Caption
  const captionText =
    stripSettings.caption.trim() ||
    `PotoBox • ${new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`;

  ctx.fillStyle = theme.text;
  ctx.font = '700 20px "Space Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(captionText, stripCanvas.width / 2, totalH - 36);
}

function drawStickers(x, y, w, h, type) {
  ctx.save();
  ctx.font = '24px sans-serif';
  if (type === 'hearts') {
    ctx.fillText('💖', x + 10, y + 30);
    ctx.fillText('💕', x + w - 36, y + h - 12);
  } else if (type === 'stars') {
    ctx.fillText('✨', x + 10, y + 30);
    ctx.fillText('⭐', x + w - 36, y + h - 12);
  } else if (type === 'film') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y, w, 14);
    ctx.fillRect(x, y + h - 14, w, 14);
  }
  ctx.restore();
}

// Editor Controls
document.querySelectorAll('#frameSwatches .swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#frameSwatches .swatch').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    stripSettings.frame = btn.dataset.frame;
    renderStrip();
  });
});

document.querySelectorAll('#filterButtons .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#filterButtons .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    stripSettings.filter = btn.dataset.filter;
    renderStrip();
  });
});

document.querySelectorAll('#stickerButtons .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#stickerButtons .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    stripSettings.sticker = btn.dataset.sticker;
    renderStrip();
  });
});

inputCaption.addEventListener('input', (e) => {
  stripSettings.caption = e.target.value;
  renderStrip();
});

selectPoses.addEventListener('change', (e) => {
  stripSettings.poses = parseInt(e.target.value, 10);
  renderStrip();
});

btnDownload.addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `potobox-${Date.now()}.png`;
  link.href = stripCanvas.toDataURL('image/png');
  link.click();
});

// Auto-join if ?room=CODE is in URL
window.addEventListener('DOMContentLoaded', () => {
  initCamera();
  renderStrip();
  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get('room');
  if (roomParam) {
    setMode('online');
    inputRoomCode.value = roomParam.toUpperCase();
    joinRoomByCode(roomParam);
  }
});
