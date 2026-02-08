const WebSocket = require('ws');

const PORT = 8080;

console.log('==================================================================');
console.log('Snake Battle - Websocket Server');
console.log('==================================================================');
console.log('Requirement #1: Server listening for connections');
console.log(`Server is listening on ws://localhost:${PORT}`);
console.log(`IP Address: localhost`);
console.log(`Port Number ${PORT}`);
console.log('==================================================================');

const wss = new WebSocket.Server({ port: PORT });

let gameState = {
  players: {},
  powerups: [],
  gameStarted: false,
  winner: null
};

const GRID_SIZE = 30;
const CELL_SIZE = 20;
const POWERUP_TYPES = ['grow', 'shrink', 'freeze'];

// Initialize powerups
function spawnPowerup() {
  const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
  return {
    id: Date.now() + Math.random(),
    x: Math.floor(Math.random() * GRID_SIZE),
    y: Math.floor(Math.random() * GRID_SIZE),
    type
  };
}

// Initialize game state
function initializeGame() {
  gameState.powerups = [spawnPowerup(), spawnPowerup(), spawnPowerup()];
  gameState.winner = null;
  gameState.gameStarted = false;
}

// Reset player
function resetPlayer(playerId, playerNumber) {
  const startPositions = [
    { x: 5, y: 15, direction: 'right' },
    { x: 25, y: 15, direction: 'left' }
  ];
  
  const pos = startPositions[playerNumber - 1];
  
  return {
    id: playerId,
    number: playerNumber,
    snake: [
      { x: pos.x, y: pos.y },
      { x: pos.x - (pos.direction === 'right' ? 1 : -1), y: pos.y },
      { x: pos.x - (pos.direction === 'right' ? 2 : -2), y: pos.y }
    ],
    direction: pos.direction,
    nextDirection: pos.direction,
    alive: true,
    score: 0,
    frozen: false,
    freezeUntil: 0
  };
}

// Broadcast to all connected clients
function broadcast(message) {
  const data = JSON.stringify(message);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

// Game loop
setInterval(() => {
  if (!gameState.gameStarted || gameState.winner) return;
  
  const playerIds = Object.keys(gameState.players);
  if (playerIds.length !== 2) return;
  
  const now = Date.now();
  
  // Update each player
  playerIds.forEach(playerId => {
    const player = gameState.players[playerId];
    if (!player.alive) return;
    
    // Check if frozen
    if (player.frozen && now < player.freezeUntil) {
      return;
    } else if (player.frozen && now >= player.freezeUntil) {
      player.frozen = false;
    }
    
    // Update direction
    player.direction = player.nextDirection;
    
    // Calculate new head position
    const head = { ...player.snake[0] };
    switch (player.direction) {
      case 'up': head.y--; break;
      case 'down': head.y++; break;
      case 'left': head.x--; break;
      case 'right': head.x++; break;
    }
    
    // Check wall collision
    if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
      player.alive = false;
      return;
    }
    
    // Check self collision
    if (player.snake.some(segment => segment.x === head.x && segment.y === head.y)) {
      player.alive = false;
      return;
    }
    
    // Check collision with other player
    const otherPlayer = gameState.players[playerIds.find(id => id !== playerId)];
    if (otherPlayer && otherPlayer.alive) {
      if (otherPlayer.snake.some(segment => segment.x === head.x && segment.y === head.y)) {
        player.alive = false;
        return;
      }
    }
    
    // Add new head
    player.snake.unshift(head);
    
    // Check powerup collision
    let ateFood = false;
    gameState.powerups = gameState.powerups.filter(powerup => {
      if (powerup.x === head.x && powerup.y === head.y) {
        // Apply powerup effect
        if (powerup.type === 'grow') {
          // Grow significantly (add 5 segments)
          for (let i = 0; i < 5; i++) {
            player.snake.push({ ...player.snake[player.snake.length - 1] });
          }
          player.score += 50;
        } else if (powerup.type === 'shrink' && otherPlayer) {
          // Shrink other player
          const removeCount = Math.min(5, otherPlayer.snake.length - 3);
          for (let i = 0; i < removeCount; i++) {
            otherPlayer.snake.pop();
          }
          player.score += 30;
        } else if (powerup.type === 'freeze' && otherPlayer) {
          // Freeze other player for 3 seconds
          otherPlayer.frozen = true;
          otherPlayer.freezeUntil = now + 3000;
          player.score += 40;
        }
        
        ateFood = true;
        return false; // Remove powerup
      }
      return true;
    });
    
    // If ate food, spawn new powerup
    if (ateFood) {
      gameState.powerups.push(spawnPowerup());
    } else {
      // Remove tail if didn't eat
      player.snake.pop();
    }
  });
  
  // Check for winner
  const alivePlayers = playerIds.filter(id => gameState.players[id].alive);
  if (alivePlayers.length === 1) {
    gameState.winner = gameState.players[alivePlayers[0]].number;
  } else if (alivePlayers.length === 0) {
    gameState.winner = 'draw';
  }
  
  // Broadcast updated game state
  broadcast({
    type: 'gameState',
    data: gameState
  });
}, 100); // 10 FPS

// WebSocket connection handling
wss.on('connection', (ws) => {
  console.log('\n=======================================');
  console.log('Requirement 2: client connects to waiting server');
  console.log('New client connected');
  console.log(`Current active connections: ${wss.clients.size}`);
  console.log('========================================\n');
  
  const playerId = Date.now().toString();
  const playerCount = Object.keys(gameState.players).length;
  
  // Only allow 2 players
  if (playerCount >= 2) {
    ws.send(JSON.stringify({ type: 'error', message: 'Game is full' }));
    ws.close();
    return;
  }
  
  const playerNumber = playerCount + 1;
  gameState.players[playerId] = resetPlayer(playerId, playerNumber);
  
  // Send connection confirmation
  ws.send(JSON.stringify({
    type: 'connected',
    playerId,
    playerNumber
  }));
  
  // Send initial game state
  ws.send(JSON.stringify({
    type: 'gameState',
    data: gameState
  }));
  
  // Notify all clients
  broadcast({
    type: 'playerJoined',
    playerNumber
  });
  
  // If 2 players, start game after countdown
  if (Object.keys(gameState.players).length === 2) {
    setTimeout(() => {
      gameState.gameStarted = true;
      broadcast({ type: 'gameStarted' });
    }, 3000);
  }
  
  // Handle messages from client
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);

        console.log('\n=======================================');
        console.log('Requirement 3: client sends request to server');
        console.log(`Received request from client (Player ${gameState.players[playerId]?.number || '?'})`);
        console.log(`Request type: "${data.type}"`);
        console.log(`Request data:`, data);
        console.log('========================================\n');

        console.log('Requirement 4: Server processes request and sends response');
      
      if (data.type === 'direction' && gameState.players[playerId]) {
        const player = gameState.players[playerId];
        const newDirection = data.direction;

        console.log(`Processing: Direction change request`);
        console.log(`   -Player: ${player.number}`);
        console.log(`   -Current direction:: ${player.direction}`);
        console.log(`   -Requested direction: ${newDirection}`);
        
        // Prevent 180-degree turns
        const opposites = {
          up: 'down',
          down: 'up',
          left: 'right',
          right: 'left'
        };
        
        if (opposites[player.direction] !== newDirection) {
          player.nextDirection = newDirection;
          console.log(`Request accepted: Direction will change to ${newDirection}`);
          console.log(`Response: Broadcasting updated game state to all clients`);
        } else{
          console.log(`Request denied: Cannot reverse direction`);
          console.log(`Response: No state change (client will receive next game state update)`);
        }
      } else if (data.type === 'restart') {
        console.log(`Processing: Game restart request`);
        // Reset game
        initializeGame();
        Object.keys(gameState.players).forEach((id, index) => {
          gameState.players[id] = resetPlayer(id, index + 1);
        });

        console.log(`Response: Broadcasting game reset to all clients`);
        
        broadcast({
          type: 'gameReset'
        });
        
        // Start game after countdown
        setTimeout(() => {
          gameState.gameStarted = true;
          console.log(`Response: Broadcasting game started to all clients`)
          broadcast({ type: 'gameStarted' });
        }, 3000);
      }
      console.log('===============================================\n');
    } catch (error) {
      console.error('Error parsing message:', error);
    }
  });
  
  // Handle client disconnect
  ws.on('close', () => {
    console.log('\n================================================');
    console.log('Requirement 5: Server handles client disconnect');
    const disconnectedPlayer = gameState.players[playerId];
    
    if (disconnectedPlayer) {
      console.log(`Client disconnected (Player ${disconnectedPlayer.number})`);
      console.log(` Removing player from game state`);

      delete gameState.players[playerId];

      console.log(`Current active connections: ${wss.clients.size}`);
      console.log(`Player slots available: ${2 - Object.keys(gameState.players).length/2}`);
      console.log(`Server ready to accept new connections`);
      
      broadcast({
        type: 'playerLeft',
        playerNumber: disconnectedPlayer.number
      });

      console.log(`Notified remaining clients of disconnect`);
      
      // Reset game state
      initializeGame();

      console.log(`Game state reset - ready for new players`);
    } else {
      console.log(`Client disconnected (before player assignment)`);
    }
    console.log('=================================================\n');
  });
});

console.log('Waiting for client connections...');
console.log('Open your browser to http://localhost:3000 and select "NETWORK (ONLINE)"\n');

console.log(`WebSocket server running on ws://localhost:${PORT}`);
initializeGame();
