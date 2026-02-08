// Import React hooks for state management and side effects
// - useState: Manages component state (connection status, game state, etc.)
// - useEffect: Handles side effects (WebSocket connection, keyboard input, rendering)
// - useRef: Holds mutable references (canvas, WebSocket) that persist across renders
// - useCallback: Memoizes functions to prevent unnecessary re-renders
import React, { useState, useEffect, useRef, useCallback } from 'react';

// Game configuration constants
const GRID_SIZE = 30;  // Number of cells in the game grid (30x30)
const CELL_SIZE = 20;  // Size of each cell in pixels (results in 600x600 canvas)
const WS_URL = 'ws://localhost:8080';  // WebSocket server URL for multiplayer connection

const SnakeGame = () => {
  // ============================================================================
  // STATE MANAGEMENT
  // ============================================================================
  
  // WebSocket connection state - stores the active WebSocket instance
  const [ws, setWs] = useState(null);
  
  // Player identification - unique ID assigned by server upon connection
  const [playerId, setPlayerId] = useState(null);
  
  // Player number - either 1 or 2, determines starting position and color
  const [playerNumber, setPlayerNumber] = useState(null);
  
  // Complete game state received from server including:
  // - players: object with all player data (snake positions, scores, etc.)
  // - powerups: array of active powerups on the grid
  // - gameStarted: boolean indicating if game is in progress
  // - winner: player number who won, 'draw', or null
  const [gameState, setGameState] = useState(null);
  
  // Game mode: 'menu', 'local', or 'network'
  const [gameMode, setGameMode] = useState('menu');
  
  // Connection status tracking: 'disconnected', 'connected', or 'error'
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  
  // DEBUG: Log connection status changes
  console.log('🔍 Current connectionStatus:', connectionStatus);
  
  // Countdown timer before game starts (3, 2, 1, or null when not counting)
  const [countdown, setCountdown] = useState(null);
  
  // Track if window has focus for keyboard input
  const [hasFocus, setHasFocus] = useState(true);
  
  // Canvas reference for direct DOM manipulation during rendering
  const canvasRef = useRef(null);
  
  // WebSocket reference to access in cleanup functions and event handlers
  const wsRef = useRef(null);

  // ============================================================================
  // WEBSOCKET CONNECTION MANAGEMENT
  // ============================================================================
  
  // Establishes WebSocket connection to the game server
  // This function is wrapped in useCallback to prevent unnecessary recreations
  const connectToServer = useCallback(() => {
    console.log('🔘 Connect button clicked!');
    console.log('🌐 Attempting to connect to:', WS_URL);
    
    // Set to network mode
    setGameMode('network');
    
    // Create new WebSocket connection to the server
    const websocket = new WebSocket(WS_URL);
    
    // Handler called when connection is successfully established
    websocket.onopen = () => {
      console.log('Connected to server');
      setConnectionStatus('connected');
    };
    
    // Handler for all messages received from the server
    // Server sends JSON messages with a 'type' field to indicate message purpose
    websocket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      
      // Handle different message types from server
      switch (message.type) {
        case 'connected':
          // Server confirms connection and assigns player ID and number
          // Player number (1 or 2) determines starting position and color
          setPlayerId(message.playerId);
          setPlayerNumber(message.playerNumber);
          break;
          
        case 'gameState':
          // Server sends complete game state every 100ms (10 FPS)
          // This is the authoritative state - client just renders it
          setGameState(message.data);
          break;
          
        case 'playerJoined':
          // Notification when another player connects
          console.log(`Player ${message.playerNumber} joined`);
          break;
          
        case 'playerLeft':
          // Notification when other player disconnects
          // Reset countdown since we need 2 players to start
          console.log(`Player ${message.playerNumber} left`);
          setCountdown(null);
          break;
          
        case 'gameStarted':
          // Server signals that countdown is complete and game begins
          setCountdown(null);
          break;
          
        case 'gameReset':
          // Server signals game has been reset, start new countdown
          setCountdown(3);
          break;
          
        case 'error':
          // Server encountered an error (e.g., game is full)
          alert(message.message);
          setConnectionStatus('error');
          break;
      }
    };
    
    // Handler called when connection closes
    // Reset all state since we're no longer connected to a game
    websocket.onclose = () => {
      console.log('Disconnected from server');
      setConnectionStatus('disconnected');
      setPlayerId(null);
      setPlayerNumber(null);
      setGameState(null);
    };
    
    // Handler for connection errors
    websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
      setConnectionStatus('error');
    };
    
    // Store WebSocket in both state and ref
    // State for re-rendering, ref for access in other functions
    setWs(websocket);
    wsRef.current = websocket;
  }, []);

  // ============================================================================
  // LOCAL MULTIPLAYER MODE
  // ============================================================================
  
  // Initialize local multiplayer game
  const startLocalGame = useCallback(() => {
    console.log('🎮 Starting local multiplayer mode');
    setGameMode('local');
    
    // Initialize local game state
    const localState = {
      players: {
        'player1': {
          id: 'player1',
          number: 1,
          snake: [
            { x: 5, y: 15 },
            { x: 4, y: 15 },
            { x: 3, y: 15 }
          ],
          direction: 'right',
          nextDirection: 'right',
          alive: true,
          score: 0,
          frozen: false,
          freezeUntil: 0
        },
        'player2': {
          id: 'player2',
          number: 2,
          snake: [
            { x: 25, y: 15 },
            { x: 26, y: 15 },
            { x: 27, y: 15 }
          ],
          direction: 'left',
          nextDirection: 'left',
          alive: true,
          score: 0,
          frozen: false,
          freezeUntil: 0
        }
      },
      powerups: [],
      gameStarted: false,
      winner: null
    };
    
    // Spawn initial powerups
    for (let i = 0; i < 3; i++) {
      const POWERUP_TYPES = ['grow', 'shrink', 'freeze'];
      localState.powerups.push({
        id: Date.now() + Math.random(),
        x: Math.floor(Math.random() * 30),
        y: Math.floor(Math.random() * 30),
        type: POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)]
      });
    }
    
    setGameState(localState);
    setCountdown(3);
  }, []);

  // ============================================================================
  // KEYBOARD INPUT HANDLING
  // ============================================================================
  
  // Track window focus for keyboard input
  useEffect(() => {
    const handleFocus = () => {
      setHasFocus(true);
      console.log('🎮 Window focused - controls active');
    };
    
    const handleBlur = () => {
      setHasFocus(false);
      console.log('💤 Window unfocused - click window to control');
    };
    
    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);
  
  // Set up keyboard event listener for player controls
  // This effect runs when ws, playerId, or gameState changes
  useEffect(() => {
    const handleKeyPress = (e) => {
      // Network mode - send to server
      if (gameMode === 'network' && ws && playerId && gameState) {
        const keyMap = {
          'ArrowUp': 'up',
          'ArrowDown': 'down',
          'ArrowLeft': 'left',
          'ArrowRight': 'right',
          'w': 'up', 'W': 'up',
          's': 'down', 'S': 'down',
          'a': 'left', 'A': 'left',
          'd': 'right', 'D': 'right'
        };
        
        const direction = keyMap[e.key];
        if (direction) {
          e.preventDefault();
          ws.send(JSON.stringify({
            type: 'direction',
            direction
          }));
        }
      }
      
      // Local mode - update local state
      if (gameMode === 'local' && gameState && gameState.gameStarted) {
        // Player 1 controls (WASD)
        const player1KeyMap = {
          'w': 'up', 'W': 'up',
          's': 'down', 'S': 'down',
          'a': 'left', 'A': 'left',
          'd': 'right', 'D': 'right'
        };
        
        // Player 2 controls (Arrow keys)
        const player2KeyMap = {
          'ArrowUp': 'up',
          'ArrowDown': 'down',
          'ArrowLeft': 'left',
          'ArrowRight': 'right'
        };
        
        const p1Direction = player1KeyMap[e.key];
        const p2Direction = player2KeyMap[e.key];
        
        if (p1Direction || p2Direction) {
          e.preventDefault();
          
          setGameState(prevState => {
            const newState = { ...prevState };
            
            // Update Player 1 direction
            if (p1Direction && newState.players.player1) {
              const player = newState.players.player1;
              const opposites = { up: 'down', down: 'up', left: 'right', right: 'left' };
              if (opposites[player.direction] !== p1Direction) {
                player.nextDirection = p1Direction;
              }
            }
            
            // Update Player 2 direction
            if (p2Direction && newState.players.player2) {
              const player = newState.players.player2;
              const opposites = { up: 'down', down: 'up', left: 'right', right: 'left' };
              if (opposites[player.direction] !== p2Direction) {
                player.nextDirection = p2Direction;
              }
            }
            
            return newState;
          });
        }
      }
    };
    
    // Add event listener when component mounts or dependencies change
    window.addEventListener('keydown', handleKeyPress);
    
    // Cleanup: remove event listener when component unmounts or dependencies change
    // This prevents memory leaks and duplicate listeners
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [gameMode, ws, playerId, gameState]);

  // ============================================================================
  // COUNTDOWN TIMER MANAGEMENT
  // ============================================================================
  
  // Initialize countdown when both players are connected but game hasn't started
  useEffect(() => {
    if (gameState && Object.keys(gameState.players).length === 2 && !gameState.gameStarted && countdown === null) {
      setCountdown(3);
    }
  }, [gameState, countdown]);

  // Decrement countdown every second
  // This provides visual feedback before game starts (3, 2, 1...)
  useEffect(() => {
    if (countdown !== null && countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      // Cleanup timeout if countdown changes or component unmounts
      return () => clearTimeout(timer);
    } else if (countdown === 0) {
      // Auto-focus window when game starts
      window.focus();
      
      // Start game
      if (gameMode === 'local') {
        setGameState(prevState => ({
          ...prevState,
          gameStarted: true
        }));
      }
    }
  }, [countdown, gameMode]);

  // ============================================================================
  // LOCAL GAME LOOP
  // ============================================================================
  
  // Game loop for local multiplayer mode
  useEffect(() => {
    if (gameMode !== 'local' || !gameState || !gameState.gameStarted || gameState.winner) {
      return;
    }
    
    const gameLoop = setInterval(() => {
      setGameState(prevState => {
        const newState = JSON.parse(JSON.stringify(prevState)); // Deep clone
        const GRID_SIZE = 30;
        const now = Date.now();
        
        // Update each player
        Object.values(newState.players).forEach(player => {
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
            default: break;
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
          const otherPlayer = Object.values(newState.players).find(p => p.id !== player.id);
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
          newState.powerups = newState.powerups.filter(powerup => {
            if (powerup.x === head.x && powerup.y === head.y) {
              // Apply powerup effect
              if (powerup.type === 'grow') {
                for (let i = 0; i < 5; i++) {
                  player.snake.push({ ...player.snake[player.snake.length - 1] });
                }
                player.score += 50;
              } else if (powerup.type === 'shrink' && otherPlayer) {
                const removeCount = Math.min(5, otherPlayer.snake.length - 3);
                for (let i = 0; i < removeCount; i++) {
                  otherPlayer.snake.pop();
                }
                player.score += 30;
              } else if (powerup.type === 'freeze' && otherPlayer) {
                otherPlayer.frozen = true;
                otherPlayer.freezeUntil = now + 3000;
                player.score += 40;
              }
              
              ateFood = true;
              return false;
            }
            return true;
          });
          
          // Spawn new powerup if one was collected
          if (ateFood) {
            const POWERUP_TYPES = ['grow', 'shrink', 'freeze'];
            newState.powerups.push({
              id: Date.now() + Math.random(),
              x: Math.floor(Math.random() * GRID_SIZE),
              y: Math.floor(Math.random() * GRID_SIZE),
              type: POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)]
            });
          } else {
            // Remove tail if didn't eat
            player.snake.pop();
          }
        });
        
        // Check for winner
        const alivePlayers = Object.values(newState.players).filter(p => p.alive);
        if (alivePlayers.length === 1) {
          newState.winner = alivePlayers[0].number;
        } else if (alivePlayers.length === 0) {
          newState.winner = 'draw';
        }
        
        return newState;
      });
    }, 100); // 10 FPS
    
    return () => clearInterval(gameLoop);
  }, [gameMode, gameState]);

  // ============================================================================
  // GAME RENDERING ON CANVAS
  // ============================================================================
  
  // Render the game state on the canvas whenever it updates
  // This effect runs every time gameState changes (approximately 10 times per second)
  useEffect(() => {
    // Don't render if game state or canvas isn't ready
    if (!gameState || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    // ---------------------------------------------------------------------
    // BACKGROUND RENDERING
    // ---------------------------------------------------------------------
    
    // Clear canvas with dark background for retro arcade feel
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw subtle grid lines to show cell boundaries
    // This helps players judge distances and plan moves
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
      // Vertical lines
      ctx.beginPath();
      ctx.moveTo(i * CELL_SIZE, 0);
      ctx.lineTo(i * CELL_SIZE, GRID_SIZE * CELL_SIZE);
      ctx.stroke();
      
      // Horizontal lines
      ctx.beginPath();
      ctx.moveTo(0, i * CELL_SIZE);
      ctx.lineTo(GRID_SIZE * CELL_SIZE, i * CELL_SIZE);
      ctx.stroke();
    }
    
    // ---------------------------------------------------------------------
    // POWERUP RENDERING
    // ---------------------------------------------------------------------
    
    // Render all active powerups on the grid
    gameState.powerups.forEach(powerup => {
      // Convert grid coordinates to pixel coordinates
      const x = powerup.x * CELL_SIZE;
      const y = powerup.y * CELL_SIZE;
      
      // Apply glow effect for visual appeal and to make powerups stand out
      ctx.shadowBlur = 15;
      
      // Set color based on powerup type
      // Each type has a distinct color to quickly identify its effect
      if (powerup.type === 'grow') {
        ctx.fillStyle = '#00ff88';  // Green = positive effect for you
        ctx.shadowColor = '#00ff88';
      } else if (powerup.type === 'shrink') {
        ctx.fillStyle = '#ff3366';  // Red = negative effect for opponent
        ctx.shadowColor = '#ff3366';
      } else if (powerup.type === 'freeze') {
        ctx.fillStyle = '#33ccff';  // Blue = control effect
        ctx.shadowColor = '#33ccff';
      }
      
      // Draw powerup as a circle (more visually appealing than square)
      const radius = CELL_SIZE * 0.4;
      ctx.beginPath();
      ctx.arc(x + CELL_SIZE / 2, y + CELL_SIZE / 2, radius, 0, Math.PI * 2);
      ctx.fill();
      
      // Draw icon/symbol on the powerup to indicate its type
      ctx.shadowBlur = 0;  // Remove glow for text clarity
      ctx.fillStyle = '#0a0a0a';  // Dark text for contrast
      ctx.font = 'bold 12px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      
      // Different symbols for different powerup types
      if (powerup.type === 'grow') {
        ctx.fillText('+', x + CELL_SIZE / 2, y + CELL_SIZE / 2);
      } else if (powerup.type === 'shrink') {
        ctx.fillText('-', x + CELL_SIZE / 2, y + CELL_SIZE / 2);
      } else if (powerup.type === 'freeze') {
        ctx.fillText('❄', x + CELL_SIZE / 2, y + CELL_SIZE / 2);
      }
    });
    
    // Reset shadow blur for subsequent rendering
    ctx.shadowBlur = 0;
    
    // ---------------------------------------------------------------------
    // SNAKE RENDERING
    // ---------------------------------------------------------------------
    
    // Render both players' snakes
    Object.values(gameState.players).forEach(player => {
      // Skip rendering if player is dead
      if (!player.alive) return;
      
      // Determine player color scheme
      // Player 1 = orange/red, Player 2 = teal/cyan
      const isPlayer1 = player.number === 1;
      const baseColor = isPlayer1 ? '#ff6b35' : '#4ecdc4';
      const glowColor = isPlayer1 ? '#ff6b35' : '#4ecdc4';
      
      // Render each segment of the snake's body
      player.snake.forEach((segment, index) => {
        // Convert grid coordinates to pixel coordinates
        const x = segment.x * CELL_SIZE;
        const y = segment.y * CELL_SIZE;
        
        // Create fade effect: head is bright, tail gradually fades
        // This makes the snake look more dynamic and shows direction of movement
        const alpha = 1 - (index / player.snake.length) * 0.5;
        
        // Special rendering for the head (first segment)
        if (index === 0) {
          // Head has extra glow to make it stand out
          ctx.shadowBlur = player.frozen ? 20 : 10;
          // If frozen, change to blue glow to indicate status
          ctx.shadowColor = player.frozen ? '#33ccff' : glowColor;
          ctx.fillStyle = player.frozen ? '#33ccff' : baseColor;
        } else {
          // Body segments have less glow and fade toward the tail
          ctx.shadowBlur = 5;
          ctx.shadowColor = glowColor;
          ctx.fillStyle = baseColor;
          ctx.globalAlpha = alpha;  // Apply transparency for fade effect
        }
        
        // Draw segment with rounded corners for smoother appearance
        const padding = 2;  // Small gap between segments for visual clarity
        const cornerRadius = 4;  // Rounded corners for modern look
        ctx.beginPath();
        ctx.roundRect(
          x + padding,
          y + padding,
          CELL_SIZE - padding * 2,
          CELL_SIZE - padding * 2,
          cornerRadius
        );
        ctx.fill();
        
        // Reset alpha for next segment
        ctx.globalAlpha = 1;
        
        // Draw eyes on the head to show direction and add character
        if (index === 0) {
          ctx.shadowBlur = 0;  // Remove glow for precise eye rendering
          ctx.fillStyle = '#0a0a0a';  // Black eyes
          const eyeSize = 3;  // Small square eyes
          const eyeOffset = 5;  // Distance from edge of head
          
          // Position eyes based on snake's current direction
          // Eyes always face the direction of movement
          if (player.direction === 'right') {
            // Eyes on right side of head
            ctx.fillRect(x + CELL_SIZE - eyeOffset, y + 6, eyeSize, eyeSize);
            ctx.fillRect(x + CELL_SIZE - eyeOffset, y + CELL_SIZE - 9, eyeSize, eyeSize);
          } else if (player.direction === 'left') {
            // Eyes on left side of head
            ctx.fillRect(x + eyeOffset - eyeSize, y + 6, eyeSize, eyeSize);
            ctx.fillRect(x + eyeOffset - eyeSize, y + CELL_SIZE - 9, eyeSize, eyeSize);
          } else if (player.direction === 'up') {
            // Eyes on top of head
            ctx.fillRect(x + 6, y + eyeOffset - eyeSize, eyeSize, eyeSize);
            ctx.fillRect(x + CELL_SIZE - 9, y + eyeOffset - eyeSize, eyeSize, eyeSize);
          } else if (player.direction === 'down') {
            // Eyes on bottom of head
            ctx.fillRect(x + 6, y + CELL_SIZE - eyeOffset, eyeSize, eyeSize);
            ctx.fillRect(x + CELL_SIZE - 9, y + CELL_SIZE - eyeOffset, eyeSize, eyeSize);
          }
        }
      });
    });
    
    // Final cleanup: reset shadow blur to prevent affecting future renders
    ctx.shadowBlur = 0;
  }, [gameState]);

  // ============================================================================
  // GAME RESTART HANDLER
  // ============================================================================
  
  // Send restart request to server when player clicks "Play Again"
  // Server will reset game state for both players and start new countdown
  const handleRestart = () => {
    if (gameMode === 'network' && ws) {
      ws.send(JSON.stringify({ type: 'restart' }));
    } else if (gameMode === 'local') {
      startLocalGame();
    }
  };
  
  // Back to menu
  const backToMenu = () => {
    setGameMode('menu');
    setGameState(null);
    setCountdown(null);
    if (ws) {
      ws.close();
    }
    setWs(null);
    setPlayerId(null);
    setPlayerNumber(null);
    setConnectionStatus('disconnected');
  };

  // ============================================================================
  // UI RENDERING
  // ============================================================================
  
  return (
    // Main container - full viewport with gradient background
    <div style={{
      width: '100vw',
      height: '100vh',
      background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: '"Press Start 2P", monospace',  // Retro pixel font
      color: '#fff',
      overflow: 'hidden',
      position: 'relative',
      // Add border when window doesn't have focus
      outline: hasFocus ? 'none' : '5px solid rgba(255, 51, 102, 0.8)',
      outlineOffset: '-5px',
      transition: 'outline 0.3s ease'
    }}
    // Make the container focusable and auto-focus on mount
    tabIndex={0}
    onFocus={() => setHasFocus(true)}
    onBlur={() => setHasFocus(false)}
    >
      {/* Focus indicator overlay */}
      {!hasFocus && gameState && gameState.gameStarted && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'rgba(255, 51, 102, 0.9)',
          padding: '20px 40px',
          borderRadius: '10px',
          fontSize: '16px',
          fontWeight: 'bold',
          zIndex: 9998,
          animation: 'float 2s ease-in-out infinite',
          textAlign: 'center',
          border: '3px solid white',
          boxShadow: '0 0 30px rgba(255, 51, 102, 0.8)'
        }}>
          ⚠️ CLICK THIS WINDOW<br/>TO CONTROL YOUR SNAKE
        </div>
      )}
      
      {/* TEST BUTTON - Remove this after debugging */}
      <button 
        onClick={() => {
          console.log('✅ Test button works!');
          alert('Button is clickable!');
        }}
        style={{
          position: 'absolute',
          top: '10px',
          right: '10px',
          padding: '10px',
          background: 'red',
          color: 'white',
          border: 'none',
          cursor: 'pointer',
          zIndex: 9999
        }}
      >
        TEST CLICK
      </button>
      
      {/* Animated background layer for atmospheric effect */}
      <div style={{
        position: 'absolute',
        inset: 0,
        opacity: 0.1,
        background: 'radial-gradient(circle at 20% 50%, #ff6b35 0%, transparent 50%), radial-gradient(circle at 80% 50%, #4ecdc4 0%, transparent 50%)',
        animation: 'pulse 4s ease-in-out infinite'
      }} />
      
      {/* CSS Animations and Custom Styles */}
      {/* These are embedded styles for animations and interactive elements */}
      <style>{`
        /* Import retro pixel font from Google Fonts */
        @import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap');
        
        /* Pulsing animation for background atmospheric effect */
        @keyframes pulse {
          0%, 100% { opacity: 0.1; }
          50% { opacity: 0.15; }
        }
        
        /* Floating animation for status badges and waiting message */
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
        
        /* Glowing animation for title and countdown */
        @keyframes glow {
          0%, 100% { filter: drop-shadow(0 0 10px currentColor); }
          50% { filter: drop-shadow(0 0 20px currentColor); }
        }
        
        /* Neon text effect class (not currently used but available) */
        .neon-text {
          text-shadow: 0 0 10px currentColor, 0 0 20px currentColor, 0 0 30px currentColor;
        }
        
        /* Styled button with gradient and glow effects */
        .game-button {
          background: linear-gradient(135deg, #ff6b35, #f7931e);
          border: 3px solid #fff;
          color: #fff;
          padding: 15px 30px;
          font-family: 'Press Start 2P', monospace;
          font-size: 14px;
          cursor: pointer;
          transition: all 0.3s ease;
          box-shadow: 0 0 20px rgba(255, 107, 53, 0.5);
        }
        
        /* Button hover effect - lift and intensify glow */
        .game-button:hover {
          transform: translateY(-2px);
          box-shadow: 0 0 30px rgba(255, 107, 53, 0.8);
        }
        
        /* Button active/pressed effect */
        .game-button:active {
          transform: translateY(0px);
        }
        
        /* Status badge with floating animation */
        .status-badge {
          padding: 8px 16px;
          border-radius: 20px;
          font-size: 10px;
          animation: float 2s ease-in-out infinite;
        }
      `}</style>
      
      {/* ================================================================ */}
      {/* TITLE */}
      {/* ================================================================ */}
      <h1 style={{
        fontSize: '48px',
        marginBottom: '20px',
        // Gradient text effect - text has color gradient from orange to teal
        background: 'linear-gradient(135deg, #ff6b35, #4ecdc4)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        textShadow: 'none',
        animation: 'glow 2s ease-in-out infinite'
      }}>
        SNAKE BATTLE
      </h1>
      
      {/* ================================================================ */}
      {/* CONNECTION STATUS AND CONTROLS */}
      {/* ================================================================ */}
      <div style={{ marginBottom: '20px', zIndex: 10, position: 'relative' }}>
        {/* Show game mode selection menu */}
        {gameMode === 'menu' && (
          <div style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '20px',
            alignItems: 'center'
          }}>
            <div style={{ fontSize: '16px', marginBottom: '10px', color: '#4ecdc4' }}>
              SELECT GAME MODE
            </div>
            <button 
              onClick={startLocalGame}
              style={{
                background: 'linear-gradient(135deg, #4ecdc4, #3ab0a8)',
                border: '3px solid #fff',
                color: '#fff',
                padding: '15px 30px',
                fontFamily: '"Press Start 2P", monospace',
                fontSize: '14px',
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                boxShadow: '0 0 20px rgba(78, 205, 196, 0.5)',
                zIndex: 10,
                position: 'relative',
                width: '300px'
              }}
              onMouseEnter={(e) => {
                e.target.style.transform = 'translateY(-2px)';
                e.target.style.boxShadow = '0 0 30px rgba(78, 205, 196, 0.8)';
              }}
              onMouseLeave={(e) => {
                e.target.style.transform = 'translateY(0px)';
                e.target.style.boxShadow = '0 0 20px rgba(78, 205, 196, 0.5)';
              }}
            >
              LOCAL (SAME SCREEN)
            </button>
            <div style={{ fontSize: '10px', opacity: 0.7, maxWidth: '300px', textAlign: 'center' }}>
              Player 1: WASD<br />
              Player 2: Arrow Keys
            </div>
            
            <button 
              onClick={connectToServer}
              style={{
                background: 'linear-gradient(135deg, #ff6b35, #f7931e)',
                border: '3px solid #fff',
                color: '#fff',
                padding: '15px 30px',
                fontFamily: '"Press Start 2P", monospace',
                fontSize: '14px',
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                boxShadow: '0 0 20px rgba(255, 107, 53, 0.5)',
                zIndex: 10,
                position: 'relative',
                width: '300px'
              }}
              onMouseEnter={(e) => {
                e.target.style.transform = 'translateY(-2px)';
                e.target.style.boxShadow = '0 0 30px rgba(255, 107, 53, 0.8)';
              }}
              onMouseLeave={(e) => {
                e.target.style.transform = 'translateY(0px)';
                e.target.style.boxShadow = '0 0 20px rgba(255, 107, 53, 0.5)';
              }}
            >
              NETWORK (ONLINE)
            </button>
            <div style={{ fontSize: '10px', opacity: 0.7, maxWidth: '300px', textAlign: 'center' }}>
              Connect two players<br />
              over the network
            </div>
          </div>
        )}
        
        {/* DEBUG: Show current connection status */}
        {gameMode === 'network' && (
          <div style={{ fontSize: '8px', marginBottom: '5px', opacity: 0.5 }}>
            Status: {connectionStatus}
          </div>
        )}
        
        {/* Focus indicator when connected */}
        {gameMode === 'network' && connectionStatus === 'connected' && playerNumber && (
          <div style={{
            fontSize: '10px',
            marginBottom: '10px',
            padding: '5px 10px',
            background: hasFocus ? 'rgba(0, 255, 136, 0.3)' : 'rgba(255, 51, 102, 0.3)',
            border: `2px solid ${hasFocus ? '#00ff88' : '#ff3366'}`,
            borderRadius: '5px',
            animation: hasFocus ? 'none' : 'float 2s ease-in-out infinite'
          }}>
            {hasFocus ? '🎮 CONTROLS ACTIVE' : '⚠️ CLICK TO CONTROL'}
          </div>
        )}
        
        {/* Show "Connect" button when disconnected - removed since we have menu now */}
        
        {/* Show player number badge when connected */}
        {gameMode === 'network' && connectionStatus === 'connected' && playerNumber && (
          <div className="status-badge" style={{
            // Color matches player's snake color
            background: playerNumber === 1 ? '#ff6b35' : '#4ecdc4',
            color: '#fff'
          }}>
            PLAYER {playerNumber} - READY
          </div>
        )}
        
        {/* Show error message if connection fails */}
        {connectionStatus === 'error' && (
          <div className="status-badge" style={{ background: '#ff3366' }}>
            CONNECTION ERROR
          </div>
        )}
      </div>
      
      {/* ================================================================ */}
      {/* WAITING FOR SECOND PLAYER MESSAGE */}
      {/* ================================================================ */}
      {/* Only show when connected but don't have 2 players yet */}
      {gameMode === 'network' && gameState && Object.keys(gameState.players).length < 2 && (
        <div style={{
          fontSize: '16px',
          marginBottom: '20px',
          animation: 'float 2s ease-in-out infinite',
          color: '#4ecdc4'
        }}>
          Waiting for player {Object.keys(gameState.players).length === 1 ? '2' : '1'}...
        </div>
      )}
      
      {/* ================================================================ */}
      {/* COUNTDOWN DISPLAY (3, 2, 1) */}
      {/* ================================================================ */}
      {/* Large countdown number before game starts */}
      {countdown !== null && countdown > 0 && (
        <div style={{
          position: 'absolute',
          fontSize: '120px',
          color: '#fff',
          zIndex: 10,  // Display above canvas
          textShadow: '0 0 30px #ff6b35, 0 0 60px #ff6b35',
          animation: 'glow 0.5s ease-in-out infinite'
        }}>
          {countdown}
        </div>
      )}
      
      {/* ================================================================ */}
      {/* GAME CANVAS CONTAINER */}
      {/* ================================================================ */}
      <div style={{
        position: 'relative',
        border: '4px solid #fff',
        boxShadow: '0 0 30px rgba(255, 107, 53, 0.5), inset 0 0 30px rgba(0, 0, 0, 0.3)',
        marginBottom: '20px'
      }}>
        {/* Canvas element where the game is rendered */}
        {/* Size is GRID_SIZE * CELL_SIZE = 30 * 20 = 600x600 pixels */}
        <canvas
          ref={canvasRef}
          width={GRID_SIZE * CELL_SIZE}
          height={GRID_SIZE * CELL_SIZE}
          style={{
            display: 'block',
            background: '#0a0a0a'
          }}
        />
        
        {/* ============================================================== */}
        {/* GAME OVER OVERLAY */}
        {/* ============================================================== */}
        {/* Displayed when game ends - shows winner and restart button */}
        {gameState && gameState.winner && (
          <div style={{
            position: 'absolute',
            inset: 0,  // Cover entire canvas
            background: 'rgba(0, 0, 0, 0.8)',  // Semi-transparent dark overlay
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '20px'
          }}>
            {/* Winner announcement text */}
            <div style={{
              fontSize: '36px',
              // Color matches winner's snake color, or white for draw
              color: gameState.winner === 'draw' ? '#fff' : gameState.winner === 1 ? '#ff6b35' : '#4ecdc4',
              textShadow: '0 0 20px currentColor'
            }}>
              {gameState.winner === 'draw' ? 'DRAW!' : `PLAYER ${gameState.winner} WINS!`}
            </div>
            {/* Restart button */}
            <button onClick={handleRestart} className="game-button">
              PLAY AGAIN
            </button>
            {/* Back to menu button */}
            <button onClick={backToMenu} className="game-button" style={{
              background: 'linear-gradient(135deg, #666, #888)',
              fontSize: '12px',
              padding: '12px 24px'
            }}>
              BACK TO MENU
            </button>
          </div>
        )}
      </div>
      
      {/* ================================================================ */}
      {/* SCOREBOARD */}
      {/* ================================================================ */}
      {/* Display player stats when game state exists */}
      {gameState && (
        <div style={{
          display: 'flex',
          gap: '60px',
          fontSize: '12px'
        }}>
          {/* Map through both players and display their stats */}
          {Object.values(gameState.players).map(player => (
            <div key={player.id} style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
              opacity: player.alive ? 1 : 0.5  // Fade out dead players
            }}>
              {/* Player number with color-coded text */}
              <div style={{
                color: player.number === 1 ? '#ff6b35' : '#4ecdc4',
                fontWeight: 'bold',
                textShadow: '0 0 10px currentColor'
              }}>
                PLAYER {player.number}
              </div>
              {/* Score from collecting powerups */}
              <div>SCORE: {player.score}</div>
              {/* Current snake length */}
              <div>LENGTH: {player.snake.length}</div>
              {/* Frozen status indicator */}
              {player.frozen && (
                <div style={{ color: '#33ccff', fontSize: '10px' }}>
                  FROZEN ❄
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      
      {/* ================================================================ */}
      {/* CONTROLS AND POWERUP LEGEND */}
      {/* ================================================================ */}
      {/* Instructions for how to play */}
      <div style={{
        marginTop: '30px',
        fontSize: '10px',
        textAlign: 'center',
        opacity: 0.7,
        maxWidth: '600px'
      }}>
        {/* Keyboard controls */}
        <div style={{ marginBottom: '10px' }}>
          {gameMode === 'local' ? (
            <>PLAYER 1: WASD | PLAYER 2: ARROW KEYS</>
          ) : gameMode === 'network' ? (
            <>CONTROLS: ARROW KEYS or WASD</>
          ) : (
            <>CHOOSE A GAME MODE TO START</>
          )}
        </div>
        {/* Powerup legend with color-coded descriptions */}
        <div style={{ marginTop: '15px', lineHeight: '1.8' }}>
          <div style={{ color: '#00ff88' }}> GREEN (+) = GROW YOUR SNAKE</div>
          <div style={{ color: '#ff3366' }}> RED (-) = SHRINK OPPONENT</div>
          <div style={{ color: '#33ccff' }}> BLUE (❄) = FREEZE OPPONENT</div>
        </div>
      </div>
    </div>
  );
};

export default SnakeGame;