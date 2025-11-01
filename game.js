class InputHandler {
    constructor(canvas) {
        this.keys = { w: false, a: false, s: false, d: false };
        this.mouse = { x: canvas.width / 2, y: canvas.height / 2, down: false };
        this.canvas = canvas;
        this.shooting = false;

        window.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();
            if (key in this.keys) {
                this.keys[key] = true;
                e.preventDefault();
            }
            if (key === 'escape') {
                canvas.dispatchEvent(new CustomEvent('togglePause'));
            }
        });

        window.addEventListener('keyup', (e) => {
            const key = e.key.toLowerCase();
            if (key in this.keys) {
                this.keys[key] = false;
                e.preventDefault();
            }
        });

        canvas.addEventListener('mousemove', (e) => {
            const rect = canvas.getBoundingClientRect();
            this.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
            this.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
        });

        canvas.addEventListener('mousedown', (e) => {
            if (e.button === 0) {
                this.mouse.down = true;
                this.shooting = true;
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                this.mouse.down = false;
                this.shooting = false;
            }
        });
    }
}

class StarLayer {
    constructor(width, height, count, speed, color) {
        this.width = width;
        this.height = height;
        this.speed = speed;
        this.color = color;
        this.stars = [];
        for (let i = 0; i < count; i++) {
            this.stars.push({
                x: Math.random() * width,
                y: Math.random() * height,
                size: Math.random() * 2 + 0.5
            });
        }
        this.offsetX = 0;
        this.offsetY = 0;
    }

    update(dt, cameraOffset) {
        const scroll = this.speed * dt;
        this.offsetY += scroll;
        this.offsetX += cameraOffset.x * 0.05 * dt;
        this.offsetY += cameraOffset.y * 0.05 * dt;
        for (const star of this.stars) {
            star.y += scroll;
            if (star.y > this.height) {
                star.y = 0;
                star.x = Math.random() * this.width;
            }
        }
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        for (const star of this.stars) {
            ctx.fillRect(star.x, star.y, star.size, star.size);
        }
    }
}

class Bullet {
    constructor(game, x, y, velocityX, velocityY, friendly = false, size = 6, color = friendly ? '#5df' : '#ff5252', damage = 10) {
        this.game = game;
        this.x = x;
        this.y = y;
        this.vx = velocityX;
        this.vy = velocityY;
        this.friendly = friendly;
        this.size = size;
        this.color = color;
        this.damage = damage;
        this.alive = true;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.x < -50 || this.x > this.game.canvas.width + 50 || this.y < -50 || this.y > this.game.canvas.height + 50) {
            this.alive = false;
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

class Explosion {
    constructor(x, y, color = '#ffad4d') {
        this.x = x;
        this.y = y;
        this.radius = 12;
        this.life = 0.4;
        this.color = color;
    }

    update(dt) {
        this.radius += 70 * dt;
        this.life -= dt;
    }

    draw(ctx) {
        const alpha = Math.max(this.life / 0.4, 0);
        ctx.save();
        ctx.globalAlpha = alpha;
        const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
        gradient.addColorStop(0, 'rgba(255,255,255,1)');
        gradient.addColorStop(0.3, this.color);
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    get dead() {
        return this.life <= 0;
    }
}

const SHIP_CONFIGS = [
    { id: 'starling', name: 'Starling', cost: 0, speed: 260, fireRate: 0.22, bulletSpeed: 420, color: '#7fffd4' },
    { id: 'nova', name: 'Nova Striker', cost: 500, speed: 300, fireRate: 0.18, bulletSpeed: 500, color: '#6cb6ff' },
    { id: 'titan', name: 'Titan Hammer', cost: 1000, speed: 220, fireRate: 0.12, bulletSpeed: 560, color: '#f9a63a' },
    { id: 'void', name: 'Void Phantom', cost: 2000, speed: 340, fireRate: 0.09, bulletSpeed: 620, color: '#b07cff' }
];

class Player {
    constructor(game, ship) {
        this.game = game;
        this.ship = ship;
        this.x = game.canvas.width / 2;
        this.y = game.canvas.height - 100;
        this.radius = 20;
        this.hp = 100;
        this.maxHp = 100;
        this.speed = ship.speed;
        this.fireRate = ship.fireRate;
        this.bulletSpeed = ship.bulletSpeed;
        this.fireTimer = 0;
    }

    reset(ship) {
        this.ship = ship;
        this.speed = ship.speed;
        this.fireRate = ship.fireRate;
        this.bulletSpeed = ship.bulletSpeed;
        this.hp = this.maxHp;
        this.x = this.game.canvas.width / 2;
        this.y = this.game.canvas.height - 100;
        this.fireTimer = 0;
    }

    update(dt) {
        const input = this.game.input;
        let velocityX = 0;
        let velocityY = 0;
        const accel = this.speed;

        if (input.keys.w) velocityY -= accel;
        if (input.keys.s) velocityY += accel;
        if (input.keys.a) velocityX -= accel;
        if (input.keys.d) velocityX += accel;

        const isBoosting = input.keys.w && !input.keys.s;
        if (isBoosting) {
            const dirX = input.mouse.x - this.x;
            const dirY = input.mouse.y - this.y;
            const dist = Math.hypot(dirX, dirY) || 1;
            velocityX += (dirX / dist) * accel * 1.2;
            velocityY += (dirY / dist) * accel * 1.2;
            this.game.setCameraTarget(dirX * 0.3, dirY * 0.3);
        } else {
            this.game.setCameraTarget(0, 0);
        }

        this.x += velocityX * dt;
        this.y += velocityY * dt;

        this.x = Math.max(this.radius, Math.min(this.game.canvas.width - this.radius, this.x));
        this.y = Math.max(this.radius, Math.min(this.game.canvas.height - this.radius, this.y));

        this.fireTimer -= dt;
        if (input.shooting && this.fireTimer <= 0) {
            this.shoot();
            this.fireTimer = this.fireRate;
        }
    }

    shoot() {
        const bullet = new Bullet(
            this.game,
            this.x,
            this.y - this.radius,
            0,
            -this.bulletSpeed,
            true,
            5,
            this.ship.color,
            12
        );
        this.game.playerBullets.push(bullet);
        this.game.playSound('shoot');
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.fillStyle = this.ship.color;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(18, 16);
        ctx.lineTo(0, 8);
        ctx.lineTo(-18, 16);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(-4, 4, 8, 10);
        ctx.restore();
    }
}

class Enemy {
    constructor(game, level) {
        this.game = game;
        this.radius = 18 + Math.random() * 6;
        this.x = Math.random() * (game.canvas.width - this.radius * 2) + this.radius;
        this.y = -Math.random() * 200 - this.radius;
        this.baseSpeed = 60 + level * 4 + Math.random() * 20;
        this.hp = 40 + level * 8;
        this.fireCooldown = 1.6 - Math.min(level * 0.02, 1);
        this.timer = Math.random() * this.fireCooldown;
        this.pattern = Math.random() > 0.5 ? 'sine' : 'zigzag';
        this.angle = Math.random() * Math.PI * 2;
        this.coinReward = Math.floor(50 + Math.random() * 20);
    }

    update(dt) {
        this.angle += dt * 2;
        const speed = this.baseSpeed;
        this.y += speed * dt;
        if (this.pattern === 'sine') {
            this.x += Math.sin(this.angle) * 60 * dt;
        } else {
            this.x += Math.sign(Math.sin(this.angle)) * 80 * dt;
        }

        this.timer -= dt;
        if (this.timer <= 0) {
            this.shootAtPlayer();
            this.timer = this.fireCooldown + Math.random() * 0.4;
        }

        if (this.y - this.radius > this.game.canvas.height + 40) {
            this.y = -this.radius;
        }
    }

    shootAtPlayer() {
        const player = this.game.player;
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const dist = Math.hypot(dx, dy) || 1;
        const speed = 200 + this.game.level * 4;
        const bullet = new Bullet(this.game, this.x, this.y, (dx / dist) * speed, (dy / dist) * speed, false, 5, '#ff5d5d', 8 + Math.random() * 5);
        this.game.enemyBullets.push(bullet);
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.fillStyle = '#f05';
        ctx.beginPath();
        ctx.moveTo(0, -this.radius);
        ctx.lineTo(this.radius, this.radius);
        ctx.lineTo(0, this.radius / 2);
        ctx.lineTo(-this.radius, this.radius);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
}

class Boss {
    constructor(game, level) {
        this.game = game;
        this.level = level;
        this.width = 160;
        this.height = 120;
        this.x = game.canvas.width / 2;
        this.y = 120;
        this.hp = 800 + level * 120;
        this.maxHp = this.hp;
        this.shootTimer = 1.5;
        this.spreadTimer = 0;
        this.spawnTimer = 6;
        this.color = '#b423f4';
        this.coinReward = Math.floor(300 + Math.random() * 50);
    }

    update(dt) {
        this.x += Math.sin(performance.now() * 0.001) * 60 * dt;
        this.y += Math.sin(performance.now() * 0.0006) * 20 * dt;

        this.shootTimer -= dt;
        if (this.shootTimer <= 0) {
            this.fireSpread();
            this.shootTimer = 2.5 - Math.min(this.level * 0.05, 1.2);
        }

        this.spreadTimer -= dt;
        if (this.spreadTimer <= 0) {
            this.fireBurst();
            this.spreadTimer = 4.5 - Math.min(this.level * 0.05, 2);
        }

        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
            this.spawnMinions();
            this.spawnTimer = 8;
        }
    }

    fireSpread() {
        const angles = [-0.4, -0.2, 0, 0.2, 0.4];
        const speed = 240 + this.level * 8;
        for (const angle of angles) {
            const vx = Math.sin(angle) * speed;
            const vy = Math.cos(angle) * speed;
            const bullet = new Bullet(this.game, this.x, this.y + this.height / 2, vx, vy, false, 7, '#ff8a5c', 12 + Math.random() * 5);
            this.game.enemyBullets.push(bullet);
        }
    }

    fireBurst() {
        const player = this.game.player;
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const baseAngle = Math.atan2(dy, dx);
        const speed = 280;
        for (let i = -2; i <= 2; i++) {
            const angle = baseAngle + i * 0.15;
            const bullet = new Bullet(
                this.game,
                this.x,
                this.y + this.height / 2,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                false,
                6,
                '#ff5d82',
                15
            );
            this.game.enemyBullets.push(bullet);
        }
    }

    spawnMinions() {
        for (let i = 0; i < 3; i++) {
            const minion = new Enemy(this.game, Math.max(1, Math.floor(this.level * 0.6)));
            minion.y = this.y + this.height / 2;
            minion.x = this.x - 80 + i * 80;
            this.game.enemies.push(minion);
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.moveTo(0, -this.height / 2);
        ctx.lineTo(this.width / 2, 0);
        ctx.lineTo(this.width / 4, this.height / 2);
        ctx.lineTo(-this.width / 4, this.height / 2);
        ctx.lineTo(-this.width / 2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // HP bar
        const barWidth = 200;
        const hpRatio = Math.max(this.hp / this.maxHp, 0);
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(this.game.canvas.width / 2 - barWidth / 2, 24, barWidth, 14);
        ctx.fillStyle = '#ff5f9d';
        ctx.fillRect(this.game.canvas.width / 2 - barWidth / 2, 24, barWidth * hpRatio, 14);
        ctx.strokeStyle = '#fff';
        ctx.strokeRect(this.game.canvas.width / 2 - barWidth / 2, 24, barWidth, 14);
        ctx.restore();
    }
}

class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.input = new InputHandler(this.canvas);
        this.lastTime = 0;
        this.deltaTime = 0;
        this.running = false;
        this.state = 'menu';
        this.level = 1;
        this.maxLevels = 100;
        this.coins = 0;
        this.levelCoins = 0;
        this.enemies = [];
        this.playerBullets = [];
        this.enemyBullets = [];
        this.explosions = [];
        this.boss = null;
        this.cameraOffset = { x: 0, y: 0 };
        this.cameraTarget = { x: 0, y: 0 };
        this.musicPlaying = false;

        this.starLayers = [
            new StarLayer(this.canvas.width, this.canvas.height, 50, 15, 'rgba(255,255,255,0.25)'),
            new StarLayer(this.canvas.width, this.canvas.height, 80, 35, 'rgba(120,168,255,0.45)'),
            new StarLayer(this.canvas.width, this.canvas.height, 120, 60, 'rgba(255,255,255,0.7)')
        ];

        this.ui = this.cacheUiElements();
        this.setupUi();
        this.saveData = this.loadSaveData();
        this.coins = this.saveData.coins;

        const selectedShip = SHIP_CONFIGS.find((ship) => ship.id === this.saveData.selectedShip) || SHIP_CONFIGS[0];
        this.player = new Player(this, selectedShip);

        this.updateHud();
        requestAnimationFrame((time) => this.loop(time));

        this.canvas.addEventListener('togglePause', () => {
            if (this.state === 'playing') {
                this.pauseGame();
            } else if (this.state === 'paused') {
                this.resumeGame();
            }
        });
    }

    cacheUiElements() {
        return {
            mainMenu: document.getElementById('mainMenu'),
            howTo: document.getElementById('howTo'),
            garage: document.getElementById('garage'),
            pauseMenu: document.getElementById('pauseMenu'),
            levelComplete: document.getElementById('levelComplete'),
            gameOver: document.getElementById('gameOver'),
            hud: document.getElementById('hud'),
            hpFill: document.getElementById('hpFill'),
            hudShip: document.getElementById('hudShip'),
            hudLevel: document.getElementById('hudLevel'),
            hudCoins: document.getElementById('hudCoins'),
            levelSummary: document.getElementById('levelSummary'),
            garageCoins: document.getElementById('garageCoins'),
            shipsList: document.getElementById('shipsList'),
            gameOverSummary: document.getElementById('gameOverSummary')
        };
    }

    setupUi() {
        document.getElementById('btnStart').addEventListener('click', () => {
            this.startGame();
        });
        document.getElementById('btnGarage').addEventListener('click', () => {
            this.openGarage();
        });
        document.getElementById('btnHowTo').addEventListener('click', () => {
            this.showScreen('howTo');
        });
        document.getElementById('btnHowToBack').addEventListener('click', () => {
            this.showScreen('mainMenu');
        });
        document.getElementById('btnGarageBack').addEventListener('click', () => {
            if (this.state === 'menu') {
                this.showScreen('mainMenu');
            } else {
                this.resumeGameFromGarage();
            }
        });
        document.getElementById('btnResume').addEventListener('click', () => {
            this.resumeGame();
        });
        document.getElementById('btnQuit').addEventListener('click', () => {
            this.quitToMenu();
        });
        document.getElementById('btnNextLevel').addEventListener('click', () => {
            this.nextLevel();
        });
        document.getElementById('btnRestart').addEventListener('click', () => {
            this.restartGame();
        });
        document.getElementById('btnGameOverMenu').addEventListener('click', () => {
            this.quitToMenu();
        });
    }

    loadSaveData() {
        try {
            const raw = localStorage.getItem('galaxy_assault_save');
            if (raw) {
                const parsed = JSON.parse(raw);
                return {
                    coins: parsed.coins || 0,
                    ownedShips: parsed.ownedShips || ['starling'],
                    selectedShip: parsed.selectedShip || 'starling',
                    highestLevel: parsed.highestLevel || 1
                };
            }
        } catch (error) {
            console.warn('Failed to parse save data:', error);
        }
        const defaultData = {
            coins: 0,
            ownedShips: ['starling'],
            selectedShip: 'starling',
            highestLevel: 1
        };
        localStorage.setItem('galaxy_assault_save', JSON.stringify(defaultData));
        return defaultData;
    }

    saveGame() {
        const payload = {
            coins: this.coins,
            ownedShips: this.saveData.ownedShips,
            selectedShip: this.player.ship.id,
            highestLevel: this.saveData.highestLevel
        };
        localStorage.setItem('galaxy_assault_save', JSON.stringify(payload));
    }

    showScreen(screen) {
        for (const key of ['mainMenu', 'howTo', 'garage', 'pauseMenu', 'levelComplete', 'gameOver']) {
            this.ui[key].classList.add('hidden');
        }
        if (screen && this.ui[screen]) {
            this.ui[screen].classList.remove('hidden');
        }
        if (screen === 'mainMenu' || screen === 'howTo' || screen === 'garage') {
            this.ui.hud.classList.add('hidden');
        }
    }

    startGame() {
        this.level = this.saveData.highestLevel || 1;
        this.level = Math.min(this.level, this.maxLevels);
        this.levelCoins = 0;
        this.state = 'playing';
        this.ui.hud.classList.remove('hidden');
        this.showScreen(null);
        this.player.reset(SHIP_CONFIGS.find((ship) => ship.id === this.player.ship.id) || SHIP_CONFIGS[0]);
        this.startLevel();
        this.playMusic();
    }

    restartGame() {
        this.level = 1;
        this.levelCoins = 0;
        this.player.reset(SHIP_CONFIGS.find((ship) => ship.id === this.player.ship.id) || SHIP_CONFIGS[0]);
        this.state = 'playing';
        this.showScreen(null);
        this.ui.hud.classList.remove('hidden');
        this.startLevel();
        this.playMusic();
    }

    quitToMenu() {
        this.state = 'menu';
        this.showScreen('mainMenu');
        this.ui.hud.classList.add('hidden');
        this.stopMusic();
    }

    openGarage() {
        this.state = 'menu';
        this.populateGarage();
        this.showScreen('garage');
    }

    resumeGameFromGarage() {
        if (this.state === 'playing') return;
        this.showScreen(null);
        if (this.state !== 'paused') {
            this.state = 'playing';
        }
    }

    populateGarage() {
        this.ui.garageCoins.textContent = `Coins: ${this.coins}`;
        this.ui.shipsList.innerHTML = '';
        SHIP_CONFIGS.forEach((ship) => {
            const card = document.createElement('div');
            card.className = 'ship-card';
            card.innerHTML = `
                <h3>${ship.name}</h3>
                <div class="ship-stats">
                    <div>Speed: ${ship.speed}</div>
                    <div>Fire Rate: ${ship.fireRate.toFixed(2)}s</div>
                    <div>Bullet Speed: ${ship.bulletSpeed}</div>
                    <div>Cost: ${ship.cost}</div>
                </div>
            `;

            const owned = this.saveData.ownedShips.includes(ship.id);
            const button = document.createElement('button');
            button.textContent = owned ? (this.player.ship.id === ship.id ? 'Selected' : 'Select') : `Buy for ${ship.cost}`;
            if (owned && this.player.ship.id === ship.id) {
                button.disabled = true;
            }
            button.addEventListener('click', () => {
                if (owned) {
                    this.selectShip(ship.id);
                } else {
                    this.purchaseShip(ship.id);
                }
            });
            card.appendChild(button);
            this.ui.shipsList.appendChild(card);
        });
    }

    selectShip(shipId) {
        const ship = SHIP_CONFIGS.find((s) => s.id === shipId);
        if (!ship) return;
        if (!this.saveData.ownedShips.includes(shipId)) return;
        this.player.reset(ship);
        this.saveData.selectedShip = shipId;
        this.saveGame();
        this.populateGarage();
        this.updateHud();
    }

    purchaseShip(shipId) {
        const ship = SHIP_CONFIGS.find((s) => s.id === shipId);
        if (!ship) return;
        if (this.saveData.ownedShips.includes(shipId)) return;
        if (this.coins < ship.cost) return;
        this.coins -= ship.cost;
        this.saveData.ownedShips.push(shipId);
        this.selectShip(shipId);
        this.playSound('coin');
    }

    pauseGame() {
        if (this.state !== 'playing') return;
        this.state = 'paused';
        this.ui.pauseMenu.classList.remove('hidden');
        this.ui.hud.classList.add('hidden');
    }

    resumeGame() {
        if (this.state !== 'paused') return;
        this.state = 'playing';
        this.ui.pauseMenu.classList.add('hidden');
        this.ui.hud.classList.remove('hidden');
    }

    setCameraTarget(x, y) {
        this.cameraTarget.x = x;
        this.cameraTarget.y = y;
    }

    startLevel() {
        this.enemies = [];
        this.playerBullets = [];
        this.enemyBullets = [];
        this.explosions = [];
        this.boss = null;
        this.levelCoins = 0;
        if (this.level > this.maxLevels) {
            this.level = this.maxLevels;
        }
        if (this.level % 10 === 0) {
            this.boss = new Boss(this, this.level);
        } else {
            const enemyCount = Math.min(6 + Math.floor(this.level * 1.2), 18);
            for (let i = 0; i < enemyCount; i++) {
                this.enemies.push(new Enemy(this, this.level));
            }
        }
        this.updateHud();
    }

    nextLevel() {
        this.level = Math.min(this.level + 1, this.maxLevels);
        if (this.level > this.saveData.highestLevel) {
            this.saveData.highestLevel = this.level;
        }
        this.state = 'playing';
        this.ui.levelComplete.classList.add('hidden');
        this.ui.hud.classList.remove('hidden');
        this.startLevel();
        this.saveGame();
    }

    updateHud() {
        const hpRatio = this.player.hp / this.player.maxHp;
        this.ui.hpFill.style.width = `${Math.max(0, Math.min(1, hpRatio)) * 100}%`;
        this.ui.hudShip.textContent = this.player.ship.name;
        this.ui.hudLevel.textContent = `${this.level}/${this.maxLevels}`;
        const pendingCoins = this.state === 'playing' ? this.levelCoins : 0;
        this.ui.hudCoins.textContent = this.coins + pendingCoins;
    }

    updateCamera(dt) {
        this.cameraOffset.x += (this.cameraTarget.x - this.cameraOffset.x) * dt * 3;
        this.cameraOffset.y += (this.cameraTarget.y - this.cameraOffset.y) * dt * 3;
    }

    update(dt) {
        if (this.state !== 'playing') return;

        this.updateCamera(dt);
        for (const layer of this.starLayers) {
            layer.update(dt, this.cameraOffset);
        }

        this.player.update(dt);

        this.playerBullets.forEach((bullet) => bullet.update(dt));
        this.enemyBullets.forEach((bullet) => bullet.update(dt));
        this.playerBullets = this.playerBullets.filter((bullet) => bullet.alive);
        this.enemyBullets = this.enemyBullets.filter((bullet) => bullet.alive);

        for (const enemy of this.enemies) {
            enemy.update(dt);
        }

        if (this.boss) {
            this.boss.update(dt);
        }

        this.checkCollisions();

        this.explosions.forEach((explosion) => explosion.update(dt));
        this.explosions = this.explosions.filter((ex) => !ex.dead);

        const allEnemiesDefeated = this.enemies.length === 0 && (!this.boss || this.boss.hp <= 0);
        if (allEnemiesDefeated) {
            this.handleLevelComplete();
        }
    }

    handleLevelComplete() {
        this.state = 'levelComplete';
        this.ui.hud.classList.add('hidden');
        this.ui.levelComplete.classList.remove('hidden');
        this.ui.levelSummary.textContent = `Level ${this.level} cleared! Coins earned: ${this.levelCoins}`;
        this.coins += this.levelCoins;
        if (this.level >= this.saveData.highestLevel) {
            this.saveData.highestLevel = Math.min(this.level + 1, this.maxLevels);
        }
        this.saveGame();
        this.updateHud();
    }

    checkCollisions() {
        const damagePlayer = (amount) => {
            this.player.hp -= amount;
            this.updateHud();
            if (this.player.hp <= 0) {
                this.triggerGameOver();
            }
        };

        for (const bullet of this.enemyBullets) {
            if (!bullet.alive) continue;
            const dist = Math.hypot(bullet.x - this.player.x, bullet.y - this.player.y);
            if (dist < this.player.radius + bullet.size) {
                bullet.alive = false;
                const damage = Math.floor(5 + Math.random() * 10);
                damagePlayer(damage);
                this.playSound('explosion');
            }
        }

        this.enemies = this.enemies.filter((enemy) => {
            if (this.circleCollision(this.player, enemy)) {
                damagePlayer(15);
                this.explosions.push(new Explosion(enemy.x, enemy.y));
                this.playSound('explosion');
                return false;
            }
            for (const bullet of this.playerBullets) {
                if (!bullet.alive) continue;
                if (this.pointCircleCollision(bullet.x, bullet.y, enemy)) {
                    enemy.hp -= bullet.damage;
                    bullet.alive = false;
                    if (enemy.hp <= 0) {
                        this.explosions.push(new Explosion(enemy.x, enemy.y));
                        this.playSound('explosion');
                        const reward = enemy.coinReward;
                        this.levelCoins += reward;
                        this.playSound('coin');
                        this.updateHud();
                        return false;
                    }
                }
            }
            return true;
        });

        if (this.boss) {
            if (this.player.y - this.player.radius < this.boss.y + this.boss.height / 2 &&
                this.player.x > this.boss.x - this.boss.width / 2 &&
                this.player.x < this.boss.x + this.boss.width / 2) {
                damagePlayer(20);
            }
            for (const bullet of this.playerBullets) {
                if (!bullet.alive) continue;
                if (bullet.x > this.boss.x - this.boss.width / 2 &&
                    bullet.x < this.boss.x + this.boss.width / 2 &&
                    bullet.y > this.boss.y - this.boss.height / 2 &&
                    bullet.y < this.boss.y + this.boss.height / 2) {
                    this.boss.hp -= bullet.damage;
                    bullet.alive = false;
                    if (this.boss.hp <= 0) {
                        this.explosions.push(new Explosion(this.boss.x, this.boss.y, '#ff89f6'));
                        this.playSound('explosion');
                        const reward = this.boss.coinReward;
                        this.levelCoins += reward;
                        this.playSound('coin');
                        this.updateHud();
                    }
                }
            }
            if (this.boss.hp <= 0) {
                this.boss = null;
            }
        }
    }

    triggerGameOver() {
        this.state = 'gameOver';
        this.stopMusic();
        this.ui.hud.classList.add('hidden');
        this.ui.gameOver.classList.remove('hidden');
        this.ui.gameOverSummary.textContent = `You reached level ${this.level}. Coins collected: ${this.levelCoins}`;
        this.coins += this.levelCoins;
        this.saveGame();
        this.updateHud();
    }

    pointCircleCollision(px, py, circle) {
        const dist = Math.hypot(px - circle.x, py - circle.y);
        return dist < circle.radius + 4;
    }

    circleCollision(a, b) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        return dist < (a.radius || 0) + (b.radius || 0);
    }

    draw() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        ctx.save();
        ctx.translate(this.cameraOffset.x * 0.2, this.cameraOffset.y * 0.2);
        for (const layer of this.starLayers) {
            layer.draw(ctx);
        }
        ctx.restore();

        ctx.save();
        ctx.translate(this.cameraOffset.x * 0.05, this.cameraOffset.y * 0.05);
        this.player.draw(ctx);
        ctx.restore();

        this.playerBullets.forEach((bullet) => bullet.draw(ctx));
        this.enemyBullets.forEach((bullet) => bullet.draw(ctx));

        for (const enemy of this.enemies) {
            enemy.draw(ctx);
        }

        if (this.boss) {
            this.boss.draw(ctx);
        }

        this.explosions.forEach((explosion) => explosion.draw(ctx));
    }

    loop(timestamp) {
        const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
        this.lastTime = timestamp;

        this.update(dt);
        this.draw();

        requestAnimationFrame((time) => this.loop(time));
    }

    handleAudioElement(id, action) {
        const element = document.getElementById(`audio${id}`);
        if (!element) return;
        if (action === 'play') {
            element.currentTime = 0;
            element.play().catch(() => {});
        } else if (action === 'resume') {
            element.play().catch(() => {});
        } else if (action === 'pause') {
            element.pause();
        }
    }

    playSound(type) {
        if (type === 'shoot') this.handleAudioElement('Shoot', 'play');
        if (type === 'explosion') this.handleAudioElement('Explosion', 'play');
        if (type === 'coin') this.handleAudioElement('Coin', 'play');
    }

    playMusic() {
        if (this.musicPlaying) return;
        this.musicPlaying = true;
        this.handleAudioElement('Music', 'resume');
    }

    stopMusic() {
        this.musicPlaying = false;
        this.handleAudioElement('Music', 'pause');
    }
}

window.addEventListener('load', () => {
    const game = new Game();
    window._galaxyAssault = game;
});
