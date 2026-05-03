const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#5BC8F5', // I - 물 (꼬부기)
  '#3B76DB', // J - 파랑 (라프라스)
  '#F5713B', // L - 불 (파이리)
  '#F5D130', // O - 전기 (피카츄)
  '#5EBF6A', // S - 풀 (이상해씨)
  '#9B5BF5', // T - 고스트 (팬텀)
  '#F54444', // Z - 불꽃 (리자몽)
];

// 각 블록 타입에 매핑된 포켓몬 (1~7)
// 꼬부기(7), 라프라스(131), 파이리(4), 피카츄(25), 이상해씨(1), 팬텀(94), 리자몽(6)
const POKEMON_IDS = [null, 7, 131, 4, 25, 1, 94, 6];
const sprites = new Array(8).fill(null);
POKEMON_IDS.forEach((id, i) => {
  if (!id) return;
  const img = new Image();
  img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
  sprites[i] = img;
});

const SHAPES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,0,0],[2,2,2],[0,0,0]],                  // J
  [[0,0,3],[3,3,3],[0,0,0]],                  // L
  [[4,4],[4,4]],                              // O
  [[0,5,5],[5,5,0],[0,0,0]],                  // S
  [[0,6,0],[6,6,6],[0,0,0]],                  // T
  [[7,7,0],[0,7,7],[0,0,0]],                  // Z
];

const POINTS = [0, 100, 300, 500, 800];
const LEVEL_LINES = 10;

const boardCanvas = document.getElementById('board');
const boardCtx = boardCanvas.getContext('2d');
const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');
const holdCanvas = document.getElementById('hold');
const holdCtx = holdCanvas.getContext('2d');

const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const linesEl = document.getElementById('lines');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayMsg = document.getElementById('overlayMsg');
const overlayBtn = document.getElementById('overlayBtn');

let board, piece, nextPiece, holdPiece, canHold;
let score, level, lines;
let gameRunning, gamePaused;
let dropInterval, lastTime, dropCounter;
let animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function createPiece(type) {
  return {
    type,
    shape: SHAPES[type].map(r => [...r]),
    x: Math.floor(COLS / 2) - Math.floor(SHAPES[type][0].length / 2),
    y: 0,
  };
}

function randomPiece() {
  return createPiece(Math.floor(Math.random() * 7) + 1);
}

function rotate(shape) {
  const n = shape.length;
  const m = shape[0].length;
  const result = Array.from({ length: m }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++)
    for (let c = 0; c < m; c++)
      result[c][n - 1 - r] = shape[r][c];
  return result;
}

function rotateCounterCW(shape) {
  const n = shape.length;
  const m = shape[0].length;
  const result = Array.from({ length: m }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++)
    for (let c = 0; c < m; c++)
      result[m - 1 - c][r] = shape[r][c];
  return result;
}

function collides(p, b) {
  for (let r = 0; r < p.shape.length; r++)
    for (let c = 0; c < p.shape[r].length; c++)
      if (p.shape[r][c]) {
        const nx = p.x + c, ny = p.y + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && b[ny][nx]) return true;
      }
  return false;
}

function merge(p, b) {
  for (let r = 0; r < p.shape.length; r++)
    for (let c = 0; c < p.shape[r].length; c++)
      if (p.shape[r][c] && p.y + r >= 0)
        b[p.y + r][p.x + c] = p.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += POINTS[cleared] * level;
    level = Math.floor(lines / LEVEL_LINES) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    scoreEl.textContent = score;
    levelEl.textContent = level;
    linesEl.textContent = lines;
  }
}

function ghostY() {
  let gy = piece.y;
  while (!collides({ ...piece, y: gy + 1 }, board)) gy++;
  return gy;
}

function drawBlock(ctx, x, y, color, alpha = 1, type = 0) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, BLOCK - 2);
  const sp = type > 0 ? sprites[type] : null;
  if (sp && sp.complete && sp.naturalWidth > 0) {
    ctx.drawImage(sp, x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, BLOCK - 2);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(x * BLOCK + 1, y * BLOCK + BLOCK - 5, BLOCK - 2, 4);
  }
  // 테두리
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, BLOCK - 2);
  ctx.globalAlpha = 1;
}

function drawBoard() {
  // 배틀 배경 - 하늘
  const skyGrad = boardCtx.createLinearGradient(0, 0, 0, boardCanvas.height * 0.62);
  skyGrad.addColorStop(0, '#06060f');
  skyGrad.addColorStop(0.5, '#0d1a3a');
  skyGrad.addColorStop(1, '#162b55');
  boardCtx.fillStyle = skyGrad;
  boardCtx.fillRect(0, 0, boardCanvas.width, boardCanvas.height * 0.62);

  // 배틀 배경 - 땅
  const groundGrad = boardCtx.createLinearGradient(0, boardCanvas.height * 0.62, 0, boardCanvas.height);
  groundGrad.addColorStop(0, '#1a4a20');
  groundGrad.addColorStop(1, '#0a2010');
  boardCtx.fillStyle = groundGrad;
  boardCtx.fillRect(0, boardCanvas.height * 0.62, boardCanvas.width, boardCanvas.height * 0.38);

  // 지평선 라인
  boardCtx.strokeStyle = 'rgba(255,203,5,0.15)';
  boardCtx.lineWidth = 2;
  boardCtx.beginPath();
  boardCtx.moveTo(0, boardCanvas.height * 0.62);
  boardCtx.lineTo(boardCanvas.width, boardCanvas.height * 0.62);
  boardCtx.stroke();

  // 그리드
  boardCtx.strokeStyle = 'rgba(255,255,255,0.04)';
  boardCtx.lineWidth = 1;
  for (let r = 0; r < ROWS; r++) {
    boardCtx.beginPath();
    boardCtx.moveTo(0, r * BLOCK);
    boardCtx.lineTo(COLS * BLOCK, r * BLOCK);
    boardCtx.stroke();
  }
  for (let c = 0; c < COLS; c++) {
    boardCtx.beginPath();
    boardCtx.moveTo(c * BLOCK, 0);
    boardCtx.lineTo(c * BLOCK, ROWS * BLOCK);
    boardCtx.stroke();
  }

  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (board[r][c])
        drawBlock(boardCtx, c, r, COLORS[board[r][c]], 1, board[r][c]);

  if (piece) {
    const gy = ghostY();
    for (let r = 0; r < piece.shape.length; r++)
      for (let c = 0; c < piece.shape[r].length; c++)
        if (piece.shape[r][c])
          drawBlock(boardCtx, piece.x + c, gy + r, COLORS[piece.type], 0.22);

    for (let r = 0; r < piece.shape.length; r++)
      for (let c = 0; c < piece.shape[r].length; c++)
        if (piece.shape[r][c])
          drawBlock(boardCtx, piece.x + c, piece.y + r, COLORS[piece.type], 1, piece.type);
  }
}

function drawNext() {
  nextCtx.fillStyle = '#0a1020';
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (!nextPiece) return;
  const shape = nextPiece.shape;
  const ox = Math.floor((4 - shape[0].length) / 2);
  const oy = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      if (shape[r][c])
        drawBlock(nextCtx, ox + c, oy + r, COLORS[nextPiece.type], 1, nextPiece.type);
}

function drawHold() {
  holdCtx.fillStyle = '#0a1020';
  holdCtx.fillRect(0, 0, holdCanvas.width, holdCanvas.height);
  if (!holdPiece) return;
  const shape = SHAPES[holdPiece.type];
  const ox = Math.floor((4 - shape[0].length) / 2);
  const oy = Math.floor((4 - shape.length) / 2);
  const alpha = canHold ? 1 : 0.4;
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      if (shape[r][c])
        drawBlock(holdCtx, ox + c, oy + r, COLORS[holdPiece.type], alpha, holdPiece.type);
}

function spawnPiece() {
  piece = nextPiece || randomPiece();
  nextPiece = randomPiece();
  canHold = true;
  drawNext();
  if (collides(piece, board)) {
    gameOver();
  }
}

function holdCurrentPiece() {
  if (!canHold) return;
  canHold = false;
  if (!holdPiece) {
    holdPiece = { type: piece.type };
    piece = nextPiece;
    nextPiece = randomPiece();
    drawNext();
  } else {
    const prevType = holdPiece.type;
    holdPiece = { type: piece.type };
    piece = createPiece(prevType);
  }
  drawHold();
  if (collides(piece, board)) gameOver();
}

function drop() {
  piece.y++;
  if (collides(piece, board)) {
    piece.y--;
    merge(piece, board);
    clearLines();
    spawnPiece();
  }
}

function hardDrop() {
  piece.y = ghostY();
  merge(piece, board);
  clearLines();
  spawnPiece();
  drawBoard();
}

function moveLeft() {
  piece.x--;
  if (collides(piece, board)) piece.x++;
}

function moveRight() {
  piece.x++;
  if (collides(piece, board)) piece.x--;
}

function applyRotation(newShape) {
  const prev = piece.shape;
  piece.shape = newShape;
  if (collides(piece, board)) {
    piece.x--;
    if (collides(piece, board)) {
      piece.x += 2;
      if (collides(piece, board)) {
        piece.x--;
        piece.shape = prev;
      }
    }
  }
}

function rotateRight() { applyRotation(rotate(piece.shape)); }
function rotateLeft()  { applyRotation(rotateCounterCW(piece.shape)); }

function gameLoop(time = 0) {
  const delta = time - lastTime;
  lastTime = time;
  dropCounter += delta;
  if (dropCounter >= dropInterval) {
    drop();
    dropCounter = 0;
  }
  drawBoard();
  animId = requestAnimationFrame(gameLoop);
}

function startGame() {
  board = createBoard();
  score = 0; level = 1; lines = 0;
  holdPiece = null; canHold = true;
  dropInterval = 1000; dropCounter = 0; lastTime = 0;
  gameRunning = true; gamePaused = false;
  scoreEl.textContent = 0;
  levelEl.textContent = 1;
  linesEl.textContent = 0;
  pauseBtn.disabled = false;
  pauseBtn.textContent = '일시정지';
  overlay.classList.add('hidden');
  nextPiece = randomPiece();
  spawnPiece();
  drawHold();
  if (animId) cancelAnimationFrame(animId);
  animId = requestAnimationFrame(gameLoop);
}

function gameOver() {
  gameRunning = false;
  cancelAnimationFrame(animId);
  pauseBtn.disabled = true;
  overlayTitle.textContent = '게임 오버';
  overlayMsg.textContent = `점수: ${score}`;
  overlayBtn.textContent = '다시 시작';
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (!gameRunning) return;
  gamePaused = !gamePaused;
  if (gamePaused) {
    cancelAnimationFrame(animId);
    pauseBtn.textContent = '계속하기';
  } else {
    lastTime = 0;
    dropCounter = 0;
    pauseBtn.textContent = '일시정지';
    animId = requestAnimationFrame(gameLoop);
  }
}

document.addEventListener('keydown', e => {
  if (!gameRunning || gamePaused) return;
  switch (e.code) {
    case 'ArrowLeft':  e.preventDefault(); moveLeft(); break;
    case 'ArrowRight': e.preventDefault(); moveRight(); break;
    case 'ArrowDown':  e.preventDefault(); drop(); break;
    case 'ArrowUp':    e.preventDefault(); rotateRight(); break;
    case 'KeyX':       e.preventDefault(); rotateRight(); break;
    case 'KeyZ':       e.preventDefault(); rotateLeft(); break;
    case 'KeyC':       e.preventDefault(); holdCurrentPiece(); break;
    case 'Space':      e.preventDefault(); hardDrop(); break;
    case 'KeyP':       togglePause(); break;
  }
});

startBtn.addEventListener('click', startGame);
pauseBtn.addEventListener('click', togglePause);
overlayBtn.addEventListener('click', startGame);

drawBoard();
drawNext();
drawHold();
