# Snake Battle - Local Multiplayer Game

A retro-styled 2-player competitive Snake game with powerups, built with React and WebSockets.

## Features

- **Local Multiplayer**: Real-time 2-player gameplay over WebSocket
- **Powerups**: 
  - 🟢 **Grow** (Green): Instantly add 5 segments to your snake
  - 🔴 **Shrink** (Red): Remove 5 segments from opponent's snake
  - 🔵 **Freeze** (Blue): Freeze opponent for 3 seconds
- **Retro Arcade Aesthetic**: Neon colors, pixel font, glowing effects
- **Collision Detection**: Wall, self, and opponent collision
- **Real-time Synchronization**: Game state managed by server

## Network Architecture

This implementation satisfies all networking requirements:

### 1. **Server Listening**
- The WebSocket server (`server.js`) listens on `localhost:8080`
- You can change the port by modifying the `PORT` constant in `server.js`

### 2. **Client Connection**
- Clients connect to the server using WebSocket protocol
- Connection URL: `ws://localhost:8080`
- Each client receives a unique `playerId` upon connection

### 3. **Request Messages**
Clients send the following request types to the server:
- **Direction Change**: `{ type: 'direction', direction: 'up'|'down'|'left'|'right' }`
- **Restart Game**: `{ type: 'restart' }`

### 4. **Server Response**
The server processes requests and sends responses:
- **Connection Confirmation**: `{ type: 'connected', playerId, playerNumber }`
- **Game State Updates**: `{ type: 'gameState', data: {...} }` (sent every 100ms)
- **Game Events**: `{ type: 'playerJoined'|'playerLeft'|'gameStarted'|'gameReset' }`
- **Errors**: `{ type: 'error', message: '...' }`

### 5. **Client Disconnect Handling**
- When a client disconnects, the server:
  - Removes the player from the game state
  - Notifies the remaining client
  - Resets the game
  - Allows a new client to connect and take the slot

## Installation & Setup

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn

### Server Setup

1. **Install server dependencies:**
```bash
npm install
```

2. **Start the WebSocket server:**
```bash
node server.js
```

You should see: `WebSocket server running on ws://localhost:8080`

### Client Setup (Option 1: With Create React App)

1. **Create a new React app:**
```bash
npx create-react-app snake-client (if snake-client already in files, no need to create new react app client)
cd snake-client
```

2. **Copy the game component:**
- Copy `SnakeGame.jsx` to `src/SnakeGame.jsx`

3. **Update `src/App.js`:**
```javascript
import SnakeGame from './SnakeGame';

function App() {
  return <SnakeGame />;
}

export default App;
```

4. **Start the React app:**
```bash
npm start
```

### Client Setup (Option 2: Standalone HTML File)

You can also create a standalone HTML file with React loaded via CDN:

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Snake Battle</title>
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
</head>
<body>
  <div id="root"></div>
  <script type="text/babel" src="SnakeGame.jsx"></script>
  <script type="text/babel">
    ReactDOM.render(<SnakeGame />, document.getElementById('root'));
  </script>
</body>
</html>
```

## How to Play

### Starting the Game

1. Start the server first: `node server.js`
2. Open the client on **two different browser windows** (or two different computers on the same network)
3. Click "CONNECT TO SERVER" on both windows
4. Game starts automatically after a 3-second countdown

### Controls

**Player 1 & 2 (online and local):**
- Arrow Keys: ↑ ↓ ← →
- Alternative: W A S D

### Objective

- Collect powerups to gain advantages
- Force your opponent to crash into your snake's body
- Avoid walls and self-collision
- Last snake alive wins!

### Powerup Strategy

- **Green (+)**: Best for getting a size advantage early
- **Red (-)**: Great for weakening a longer opponent
- **Blue (❄)**: Perfect for setting up a trap while opponent is frozen

## Network Configuration

### Changing Server IP/Port

In `server.js`:
```javascript
const PORT = 8080; // Change this to your desired port
```

In `SnakeGame.jsx`:
```javascript
const WS_URL = 'ws://localhost:8080'; // Change to your server IP
```

### Playing Over LAN

1. Find your server computer's local IP address:
   - Windows: `ipconfig`
   - Mac/Linux: `ifconfig` or `ip addr`

2. Update `WS_URL` in clients:
   ```javascript
   const WS_URL = 'ws://192.168.1.100:8080'; // Use your server's IP
   ```

3. Ensure firewall allows connections on the WebSocket port

## Game Mechanics

### Movement
- Snakes move continuously in their current direction
- 10 updates per second (100ms tick rate)
- Can't reverse direction (no 180° turns)

### Powerups
- 3 powerups spawn at game start
- New powerup spawns when one is collected
- Random placement on the grid
- Each type has different effects

### Collision Rules
- **Wall**: Instant death
- **Self**: Instant death
- **Opponent**: Instant death
- **Both die simultaneously**: Draw

### Frozen Mechanic
- Frozen snakes can't move for 3 seconds
- Visual indicator (blue glow)
- Still vulnerable to collision

## Technical Details

### Server Architecture
- Node.js with `ws` library
- Authoritative game server (all logic server-side)
- Client sends input, server validates and updates state
- Broadcasts game state to all clients 10 times/second

### Client Architecture
- React with hooks (useState, useEffect, useRef, useCallback)
- Canvas-based rendering
- WebSocket for real-time communication
- Keyboard event handling

### Game State Structure
```javascript
{
  players: {
    [playerId]: {
      id, number, snake, direction, alive, score, frozen, freezeUntil
    }
  },
  powerups: [{ id, x, y, type }],
  gameStarted: boolean,
  winner: number | 'draw' | null
}
```

## Troubleshooting

**"Connection Error"**
- Make sure the server is running
- Check the WebSocket URL matches server address
- Verify firewall isn't blocking the port

**"Game is full"**
- Only 2 players can connect simultaneously
- Wait for a player to disconnect or restart the server

**Lag/Desync**
- Game runs at 10 FPS (100ms updates)
- Check network latency if playing over internet
- Server is authoritative, so state is always correct

**Frozen state not clearing**
- Based on server timestamp
- Should automatically clear after 3000ms
- Restart game if issue persists

## Customization

### Adjusting Grid Size
In both `server.js` and `SnakeGame.jsx`:
```javascript
const GRID_SIZE = 30; // Number of cells
const CELL_SIZE = 20; // Pixels per cell
```

### Changing Game Speed
In `server.js`:
```javascript
setInterval(() => {
  // Game logic
}, 100); // Milliseconds (100 = 10 FPS)
```

### Modifying Powerup Effects
In `server.js`, in the powerup collision check:
```javascript
if (powerup.type === 'grow') {
  for (let i = 0; i < 5; i++) { // Change segment count
    player.snake.push({ ...player.snake[player.snake.length - 1] });
  }
}
```

### Changing Colors
In `SnakeGame.jsx`, modify the color constants:
```javascript
const baseColor = isPlayer1 ? '#ff6b35' : '#4ecdc4'; // Player colors
```

## License

MIT License - Feel free to modify and distribute!

## Credits

Built with ❤️ using React and WebSockets
