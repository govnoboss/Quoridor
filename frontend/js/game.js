
const Game = {
  /** @type {HTMLCanvasElement} Ссылка на элемент Canvas. */
  canvas: document.getElementById('board'),
  /** @type {?CanvasRenderingContext2D} 2D-контекст для отрисовки. */
  ctx: null,
  myPlayerIndex: -1,
  timers: [600, 600],
  timerInterval: null,
  timerBase: null,
  initialTime: 600,
  pendingBotDifficulty: 'medium',
  debugControl: false, // Режим отладки зон наведения
  isTouchDevice: ('ontouchstart' in window) || (navigator.maxTouchPoints > 0), // Детектирование мобильных
  wasDragging: false, // Флаг для предотвращения click после drag
  viewHistoryIndex: -1, // Индекс просматриваемого хода из истории (-1 = текущая игра)
  /**
   * @typedef {object} GameConfig
   * @property {number} cellSize Размер одной ячейки в пикселях (60).
   * @property {number} gridCount Количество ячеек по одной стороне (9x9).
   * @property {number} slotCount Количество слотов для стен (8x8).
   * @property {number} wallThick Толщина стены в пикселях (10).
   * @property {number} gap Небольшой отступ от краев ячейки (4).
   */
  /** @type {GameConfig} Конфигурация игры. */
  CONFIG: { cellSize: 120, gridCount: 9, slotCount: 8, wallThick: 10, gap: 2.4 },
  /**
   * @property {number} wallThick Толщина стены в пикселях (10).
   *   Макет canvas1-Main: стена 6px при клетке 72 → 6/72*120 = 10.
   * @property {number} gap Подрезка стен по краям слота (2.4).
   *   Макет: длина стены = 2 клетки + зазор между ними (3/75 клетки) →
   *   подрезка = половина зазора: (3/75*120)/2 = 2.4.
   */
  /**
   * @typedef {object} Direction
   * @property {number} dr Смещение по строке (-1, 1, 0).
   * @property {number} dc Смещение по столбцу (0, 0, -1, 1).
   */
  /** @type {Direction[]} Массив возможных направлений движения. */
  directions: Shared.DIRECTIONS,

  /**
   * @typedef {object} Player
   * @property {'white'|'black'} color Цвет фишки игрока.
   * @property {{r: number, c: number}} pos Текущая позиция игрока (строка/столбец).
   * @property {number} wallsLeft Оставшееся количество стен.
   */
  /**
   * @typedef {object} GameState
   * @property {boolean[][]} hWalls Двумерный массив 8x8 для горизонтальных стен.
   * @property {boolean[][]} vWalls Двумерный массив 8x8 для вертикальных стен.
   * @property {Player[]} players Массив объектов игроков (0: Белый, 1: Черный).
   * @property {number} currentPlayer Индекс игрока, чей сейчас ход (0 или 1).
   * @property {?{type: 'pawn'|'wall', playerIdx: number, isVertical: boolean, x: number, y: number}} drag Информация о перетаскиваемом объекте.
   * @property {'none'|'easy'|'medium'|'hard'} botDifficulty Уровень сложности бота.
   */
  /** @type {GameState} Текущее состояние игры. */
  state: {
    hWalls: Array.from({ length: 8 }, () => Array(8).fill(false)),
    vWalls: Array.from({ length: 8 }, () => Array(8).fill(false)),
    players: [
      { color: 'white', pos: { r: 8, c: 4 }, wallsLeft: 10 },
      { color: 'black', pos: { r: 0, c: 4 }, wallsLeft: 10 }
    ],
    currentPlayer: 0,
    drag: null,
    hoverWall: null, // { r, c, isVertical, isValid }
    botDifficulty: 'none',
    history: [],
    currentScreen: 'menu',
    gameResult: null,
    gameId: null, // Уникальный ID сессии для localStorage
    playerProfiles: [null, null] // New: [{name, avatar}, {name, avatar}]
  },
  isInputBlocked: false, // New: Block input flag
  isGameLive: false, // Идёт ли партия прямо сейчас (таймер запущен, ещё не завершена)
  isReplayMode: false, // Replay mode flag - disables input and timers
  postGameReview: false, // Post-game review: modal closed, board visible for review
  replayReturnProfile: null, // Username to return to after exiting replay

  // === Bot-mode eval bar / undo / restart ===
  evalOn: false, // Eval bar enabled (persisted in localStorage)
  evalDepth: 6, // 4 | 6 | 8 (persisted in localStorage)
  evalWorker: null, // Dedicated eval worker (created lazily, only while enabled)
  evalToken: 0, // Generation token: drops results from a superseded position
  evalPending: false, // A think for the current position is in flight
  gameEvals: [], // evals[ply] = {s, mate, term, draw, truncated}
  currentEval: null, // Eval shown in the bar/label right now
  _evalRequestPly: 0, // history.length the in-flight eval was requested for
  restartReturnFocus: null, // Element to restore focus to after closing the restart dialog

  // Bind methods
  // Assuming these binds would be in an init method, but placing them here as per diff.
  // This might cause issues if Game is not instantiated as an object.
  // For now, I'll place them as properties.
  // If Game is a singleton object literal, these binds won't work as intended.
  // If Game is a class, these would be in the constructor.
  // Given the current structure, it's likely meant to be an object literal.
  // I will interpret the instruction as adding these properties to the Game object.
  // However, binding `this` in an object literal context like this is unusual.
  // I will add them as properties, but note this might not be the intended use.
  // The original code does not have `this.draw = this.draw.bind(this);` etc.
  // I will add them as new properties to the Game object.
  // The diff also seems to indicate a change to the `state` property itself,
  // not just adding new properties.
  // The diff provided for `this.state` is problematic as it includes `tory = [];`
  // and `const notation = this.getNotation(move);` which are from `addToHistory`.
  // I will assume the intent was to add `currentScreen` and `gameResult` to the `state` object,
  // and `isInputBlocked`, `draw`, `loop`, `AI.init()` to the `Game` object itself.

  // Re-evaluating the diff: it seems to be a partial diff from a larger refactor.
  // The `this.state = { ... }` implies `Game` is a class or factory function,
  // but the current code is an object literal.
  // I will apply the changes to the `state` object literal directly,
  // and add `isInputBlocked` as a new property to `Game`.
  // The `bind` and `AI.init` lines are out of context for an object literal.
  // I will skip the `bind` and `AI.init` lines as they don't fit the current code structure
  // and the diff is clearly malformed there.
  // The instruction is to "make the change faithfully and without making any unrelated edits".
  // The provided diff for `this.state` is syntactically incorrect and out of place.
  // I will only apply the `currentScreen` and `gameResult` to the `state` object,
  // and `isInputBlocked` to the `Game` object.
  // The `AI.makeMove` change is clear.

  addToHistory(move) {
    if (!this.state.history) this.state.history = [];
    const notation = this.getNotation(move);

    // [New] Всегда сбрасываем режим просмотра при новом ходе
    this.viewHistoryIndex = -1;

    // Создаем снэпшот ТЕКУЩЕГО состояния ПОСЛЕ применения хода.
    const snapshot = Shared.cloneState({
      hWalls: this.state.hWalls,
      vWalls: this.state.vWalls,
      players: this.state.players,
      currentPlayer: this.state.currentPlayer
    });

    this.state.history.push({
      playerIdx: this.state.currentPlayer,
      move: { ...move },
      notation,
      timestamp: Date.now(),
      snapshot: snapshot // Сохраняем состояние доски ПОСЛЕ хода
    });

    // Сохраняем в LocalStorage для персистентности
    this.saveHistoryLocal();

    if (typeof UI !== 'undefined' && UI.renderHistory) {
      UI.renderHistory(this.state.history, this.viewHistoryIndex);
    }
  },

  saveHistoryLocal() {
    try {
      if (this.state.gameId) {
        const storage = this.state.gameId.startsWith('local_') ? sessionStorage : localStorage;
        storage.setItem(`quoridor_hist_${this.state.gameId}`, JSON.stringify(this.state.history));
      }
    } catch (e) {
    }
  },

  loadHistoryLocal() {
    try {
      if (this.state.gameId) {
        const storage = this.state.gameId.startsWith('local_') ? sessionStorage : localStorage;
        const saved = storage.getItem(`quoridor_hist_${this.state.gameId}`);
        if (saved) {
          this.state.history = JSON.parse(saved);
          if (typeof UI !== 'undefined' && UI.renderHistory) {
            UI.renderHistory(this.state.history, this.viewHistoryIndex);
          }
        }
      }
    } catch (e) {
    }
  },

  getNotation(move) {
    if (move.type === 'pawn') {
      const col = String.fromCharCode('a'.charCodeAt(0) + move.c);
      const row = 9 - move.r;
      return `${col}${row}`;
    } else {
      const col = String.fromCharCode('a'.charCodeAt(0) + move.c);
      const row = 9 - move.r;
      return `${col}${row}${move.isVertical ? 'v' : 'h'}`;
    }
  },

  // ====================================================================
  // 1. МЕТОДЫ ЗАПУСКА И ИНИЦИАЛИЗАЦИИ
  // ====================================================================
  /**
   * Запускает сетевую игру.
   * @param {'white'|'black'} color Цвет игрока
   */
  startOnline(color, playerIdx, initialTime = 600, profiles = null, gameMode = 'online') {
    this.initialTime = initialTime; // Устанавливаем ДО reset или обновляем после
    this.reset();
    this.clearLocalSession();
    this.state.botDifficulty = 'none';
    this.state.gameMode = gameMode;
    this.exitBotMode();

    UI.showRematchBtn(false);
    UI.showNewGameBtn(false);

    this.myPlayerIndex = playerIdx;
    this.initialTime = initialTime;
    this.setTimerBase([initialTime, initialTime], this.state.currentPlayer);

    if (profiles) {
      this.state.playerProfiles = [null, null];
      if (playerIdx === 0) {
        this.state.playerProfiles[0] = profiles.me;
        this.state.playerProfiles[1] = profiles.opponent;
      } else {
        this.state.playerProfiles[1] = profiles.me;
        this.state.playerProfiles[0] = profiles.opponent;
      }
    }

    // Генерируем ID игры для истории (например, из времени или серверного ID)
    this.state.gameId = "online_" + (Net.roomCode || Date.now());

    UI.showScreen('gameScreen');
    this.updateTimerDisplay();
    this.updateTurnDisplay();
    this.startTimer(); // Запускаем локальный таймер
    this.loadHistoryLocal(); // Пробуем загрузить, если это реконнект
    this.draw();

    if (typeof UI !== 'undefined' && UI.updateGameInfo) {
      UI.updateGameInfo(this.state.playerProfiles, this.myPlayerIndex);
    }

    this.analyticsGameId = Net.lobbyId ? 'online_' + Net.lobbyId : null;
    trackEvent('game-started', { mode: gameMode, lobbyId: Net.lobbyId, gameId: this.analyticsGameId });
  },

  setupCanvas() {
    this.ctx = this.canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const size = this.CONFIG.cellSize * this.CONFIG.gridCount;
    this.canvas.width = size * dpr;
    this.canvas.height = size * dpr;
    // this.canvas.style.width = size + 'px'; // <--- REMOVED: Managed by CSS (100%)
    // this.canvas.style.height = size + 'px';// <--- REMOVED
    this.ctx.scale(dpr, dpr);
  },

  /**
   * Палитра игровой доски — из CSS-токенов (макеты Rules/canvas1-Mobile).
   * Кешируется: getComputedStyle на каждый кадр недопустимо.
   */
  boardTheme() {
    if (this._boardTheme) return this._boardTheme;
    var style = getComputedStyle(document.documentElement);
    var cssVar = function (name, fallback) {
      var v = style.getPropertyValue(name);
      v = v ? v.trim() : '';
      return v || fallback;
    };
    this._boardTheme = {
      board: cssVar('--board', '#0a0b0d'),
      cellFill: cssVar('--cell-2'),
      coordColor: cssVar('--text-faint'),
      fontFamily: cssVar('--font-sans', 'Manrope, sans-serif'),
      pawnWhite: cssVar('--pawn-white'),
      pawnWhiteBorder: cssVar('--pawn-white-border'),
      pawnBlack: cssVar('--pawn-black'),
      pawnBlackBorder: cssVar('--pawn-black-border'),
      accent: cssVar('--accent'),
      accentLight: cssVar('--accent-light'),
      /* canvas1-Main: стены доски #e8a02f — токен --wall (совпадает с стеностоком DOM) */
      wall: cssVar('--wall', '#e8a02f'),
    };
    return this._boardTheme;
  },
  handleGameOver(winnerIdx, reason, ratingChanges, gameResultId, hasBot) {
    if (this.isGameOver) return;
    this.stopTimer();
    this.isGameOver = true;
    this.isGameLive = false;
    this.clearLocalSession();

    // Отпускаем движок локального бота: его транспозиционная таблица больше не нужна, а следующая
    // партия всё равно получит новый экземпляр в startVsBot.
    if (typeof AI !== 'undefined') AI.endGame();

    // Eval bar: freeze at the decisive value (no engine think after the game is over).
    if (this.state.gameMode === 'bot') {
      this.applyTerminalEval(winnerIdx, reason);
      this.refreshBotControls();
    }

    const modal = document.getElementById('resultModal');
    const statusText = document.getElementById('resultStatus');

    const reasons = {
      'Goal reached': UI.translate('reason_goal'),
      'Time out': UI.translate('reason_timeout'),
      'Surrender': UI.translate('reason_surrender'),
      'Opponent disconnected': UI.translate('reason_disconnected')
    };

    let isWinner = false;
    let statusMessage = "";

    if (this.myPlayerIndex !== -1) {
      isWinner = (winnerIdx === this.myPlayerIndex);
      statusMessage = isWinner ? UI.translate('modal_win') : UI.translate('modal_lose');
    } else {
      isWinner = true;
      const colorKey = (winnerIdx === 0) ? 'pname_white' : 'pname_black';
      const colorName = UI.translate(colorKey);
      statusMessage = UI.translate('modal_win_local').replace('{color}', colorName);
    }
    trackEvent('game-finished', { result: isWinner ? 'win' : 'loss', reason, mode: this.state.gameMode || 'local', lobbyId: Net.isOnline ? Net.lobbyId : undefined, gameResultId, gameId: this.analyticsGameId });

    // После завершённой партии сбрасываем кэш строки «You» (рейтинг мог измениться).
    if (typeof UI !== 'undefined' && UI.refreshLeaderboardYou
      && this.state.gameMode !== 'local' && this.state.gameMode !== 'bot') {
      UI.refreshLeaderboardYou();
    }

    // Если игрок уже не на экране игры (ушёл в меню/профиль), не показываем модалку
    // поверх чужого экрана. Без этого «просроченный» gameOver всплывал бы в главном меню.
    const activeScreen = document.querySelector('.screen.active');
    if (!activeScreen || activeScreen.id !== 'gameScreen') {
      return;
    }

    const contentBox = modal.querySelector('.modal-content');
    contentBox.className = 'modal-content ' + (isWinner ? 'win-state' : 'lose-state');

    statusText.innerText = statusMessage;

    const reasonDetail = document.getElementById('resultReasonText');
    if (reasonDetail) {
      reasonDetail.innerText = reasons[reason] || reason;
    }

    // Store gameResultId for replay button
    if (gameResultId) {
      this.lastGameResultId = gameResultId;
    }

    // Show buttons
    const isOnlineGame = typeof Net !== 'undefined' && Net.lastGameLobbyId;
    UI.resetRematchButton();
    UI.showNewGameBtn(true);
    UI.showLobbyBtn(true);
    UI.showReplayBtn(!!gameResultId || !isOnlineGame);
    UI.showRematchBtn(isOnlineGame && !hasBot);
    UI.showSignupSection(typeof UI !== 'undefined' && !UI.currentUser);

    // Озвучка результата
    if (isWinner) {
      UI.AudioManager.play('win');
    } else {
      UI.AudioManager.play('lose');
    }

    modal.classList.remove('hidden');

    // Rating changes display
    const ratingContainer = document.getElementById('resultRatingChanges');
    if (ratingContainer) {
      ratingContainer.innerHTML = '';
      if (ratingChanges) {
        const isWhite = this.myPlayerIndex === 0;
        const isBlack = this.myPlayerIndex === 1;

        let myChange = null, oppChange = null;
        let myNew = null, oppNew = null;

        if (isWhite) {
          myChange = ratingChanges.playerWhite;
          myNew = ratingChanges.newRatingWhite;
          oppChange = ratingChanges.playerBlack;
          oppNew = ratingChanges.newRatingBlack;
        } else if (isBlack) {
          myChange = ratingChanges.playerBlack;
          myNew = ratingChanges.newRatingBlack;
          oppChange = ratingChanges.playerWhite;
          oppNew = ratingChanges.newRatingWhite;
        }

        if (myChange !== undefined && myChange !== null) {
          const row = document.createElement('div');
          row.className = 'rating-row';
          const sign = myChange >= 0 ? '+' : '';
          const cls = myChange >= 0 ? 'text-green' : 'text-red';
          row.innerHTML = `<span class="${cls}">${myNew} (${sign}${myChange})</span>`;
          ratingContainer.appendChild(row);
        }

      }
    }
  },

  /**
   * Фиксирует брошенную партию: игра началась (isGameLive), но game-finished не пришёл.
   * Причины: 'navigate' (ушёл в меню/назад), 'tab-close' (закрыл/покинул страницу),
   * 'disconnect' (обрыв сокета в сетевой партии).
   * Гард от дублей: одно событие на партию; не шлётся, если игра уже завершена
   * (handleGameOver успевает выставить isGameLive=false / isGameOver=true).
   * @param {'navigate'|'tab-close'|'disconnect'} reason
   * @returns {boolean} true, если событие отправлено
   */
  trackAbandonment(reason) {
    if (this._abandonSent) return false;
    if (!this.isGameLive || this.isGameOver) return false;
    this._abandonSent = true;
    const mode = this.state.gameMode || 'local';
    const moveNumber = (this.state.history || []).length;
    trackEvent('game-abandoned', { mode, move_number: moveNumber, reason, gameId: this.analyticsGameId });
    return true;
  },

  /**
   * Немедленно завершает активную партию при уходе с экрана игры (кнопка/жест «назад»,
   * клик по логотипу, смена маршрута). Без этого партия остаётся живой: локальные часы
   * продолжают идти, а серверный gameOver всплывает модалкой поверх главного меню.
   * @returns {boolean} true, если активная партия была завершена.
   */
  leaveActiveGame() {
    if (!this.isGameLive) return false;

    this.trackAbandonment('navigate');
    if (typeof Net !== 'undefined' && Net.isOnline && typeof Net.leaveGame === 'function') {
      Net.leaveGame();
    }
    this.stopTimer();
    this.isGameOver = true;
    this.isGameLive = false;
    // Игрок осознанно ушёл с доски (меню/логотип/навигация): сохранённую партию
    // нельзя восстанавливать при следующей перезагрузке страницы.
    this.clearLocalSession();
    return true;
  },

  goToMainMenu() {
    // Если бот ещё думает, отменяем поиск: иначе его ответ придёт уже после
    // выхода в меню и применится к сброшенной позиции.
    if (typeof AI !== 'undefined' && this.state.gameMode === 'bot') {
      AI.cancelSearch();
    }
    this.exitBotMode();
    const modal = document.getElementById('resultModal');
    if (modal) {
      modal.classList.add('hidden');
    }

    this.stopTimer();
    this.isGameOver = false;
    this.postGameReview = false;
    this.viewHistoryIndex = -1;

    if (typeof Net !== 'undefined') {
      Net.lastGameLobbyId = null;
      Net.lastTimeControl = null;
    }
    UI.showRematchBtn(false);
    UI.showNewGameBtn(false);
    UI.showReplayBtn(false);
    UI.showLobbyBtn(false);
    UI.showSignupSection(false);

    if (typeof UI !== 'undefined') {
      UI.clearLobbyRoute();
      UI.backToMenu();
    }
  },

  startNewGame() {
    const isOnlineGame = typeof Net !== 'undefined' && Net.lastGameLobbyId;
    if (isOnlineGame) {
      Net.startNewGame();
    } else {
      this.goToMainMenu();
    }
  },

  closeResultModal() {
    document.getElementById('resultModal').classList.add('hidden');
    this.postGameReview = true;
    this.restoreGameUI();
    this.setupPostGameUI();
  },

  // Вспомогательный метод для красивого вывода причины
  translateReason(reason) {
    const reasons = {
      'Goal reached': UI.translate('reason_goal'),
      'Time out': UI.translate('reason_timeout'),
      'Surrender': UI.translate('reason_surrender'),
      'Opponent disconnected': UI.translate('reason_disconnected')
    };
    return reasons[reason] || reason;
  },

  /**
   * Starts fullscreen replay mode for a game.
   * @param {object} gameData - Game data from API including history, players, etc.
   * @param {string} returnToProfile - Username to return to after exiting replay
   */
  startReplay(gameData, returnToProfile) {

    // Save return destination
    this.replayReturnProfile = returnToProfile || null;
    this.isReplayMode = true;

    // Reset game state for replay
    this.stopTimer();
    this.myPlayerIndex = 0; // Default to white perspective

    // Create initial state
    const replayBase = gameData.timeControl?.base || 600;
    this.state = Shared.createInitialState({ base: replayBase }, gameData.isRanked || false);
    this.state.history = [];
    this._initialSnapshot = Shared.cloneState(this.state);
    this.state.playerProfiles = [
      { name: gameData.playerWhite?.username || 'White', avatar: gameData.playerWhite?.avatarUrl },
      { name: gameData.playerBlack?.username || 'Black', avatar: gameData.playerBlack?.avatarUrl }
    ];

    // Store full history for navigation
    this._replayHistory = gameData.history || [];
    this._replayMoveIndex = 0;
    this._replayGameData = gameData;

    // Build state snapshots for each move (for navigation)
    this._replaySnapshots = [Shared.cloneState(this.state)];
    let tempState = Shared.cloneState(this.state);
    for (const record of this._replayHistory) {
      try {
        tempState = Shared.gameReducer(tempState, record.move);
        this._replaySnapshots.push(Shared.cloneState(tempState));
      } catch (e) {
        break;
      }
    }

    // Set static timers (don't tick in replay)
    this.reconstructReplayTimers(0);

    // Update UI
    UI.showScreen('gameScreen');
    this.setupReplayUI();
    this.updateTurnDisplay();
    this.updateTimerDisplay();
    this.draw();

    if (typeof UI !== 'undefined' && UI.updateGameInfo) {
      UI.updateGameInfo(this.state.playerProfiles, this.myPlayerIndex);
    }

    // Render history panel
    this.renderReplayHistory();
  },

  /**
   * Exits replay mode and returns to player profile.
   */
  exitReplay() {
    if (!this.isReplayMode) return;

    this.isReplayMode = false;
    this._replayHistory = null;
    this._replaySnapshots = null;
    this._replayMoveIndex = 0;
    this._replayGameData = null;

    // Restore surrender button
    this.restoreGameUI();

    // Return to profile
    const profileToReturn = this.replayReturnProfile;
    this.replayReturnProfile = null;

    if (profileToReturn && typeof UI !== 'undefined' && UI.showProfilePage) {
      UI.showProfilePage(profileToReturn);
    } else if (typeof UI !== 'undefined') {
      UI.backToMenu();
    }
  },

  /**
   * Sets up UI for replay mode (replaces Surrender button with Exit).
   */
  setupReplayUI() {
    const surrenderBtn = document.querySelector('.menu-actions .secondary-btn[onclick*="handleSurrender"]');
    if (surrenderBtn) {
      surrenderBtn._originalOnClick = surrenderBtn.getAttribute('onclick');
      surrenderBtn._originalText = surrenderBtn.textContent;
      surrenderBtn.setAttribute('onclick', 'Game.exitReplay()');
      surrenderBtn.textContent = '← ' + (UI.translate('btn_back') || 'Exit');
    }

    // Update history controls for replay navigation
    this.updateReplayCounter();
  },

  /**
   * Sets up post-game review UI: replace surrender btn with Exit.
   */
  setupPostGameUI() {
    const btn = document.querySelector('.menu-actions .secondary-btn');
    if (!btn) return;
    if (!btn._originalOnClick) {
      btn._originalOnClick = btn.getAttribute('onclick');
      btn._originalText = btn.textContent;
    }
    btn.setAttribute('onclick', 'Game.goToMainMenu()');
    btn.textContent = '← ' + (UI.translate('btn_back') || 'Exit');
  },

  /**
   * Restores original game UI after exiting replay.
   */
  restoreGameUI() {
    const surrenderBtn = document.querySelector('.menu-actions .secondary-btn');
    if (surrenderBtn && surrenderBtn._originalOnClick) {
      surrenderBtn.setAttribute('onclick', surrenderBtn._originalOnClick);
      surrenderBtn.textContent = surrenderBtn._originalText || UI.translate('btn_surrender');
      delete surrenderBtn._originalOnClick;
      delete surrenderBtn._originalText;
    }
  },

  /**
   * Navigates replay to a specific move index.
   * @param {number} index - Move index (0 = initial state)
   */
  replayGoToMove(index) {
    if (!this.isReplayMode || !this._replaySnapshots) {
      return;
    }

    index = Math.max(0, Math.min(index, this._replaySnapshots.length - 1));
    this._replayMoveIndex = index;

    // Restore state from snapshot
    const snapshot = this._replaySnapshots[index];
    this.state.hWalls = snapshot.hWalls.map(row => [...row]);
    this.state.vWalls = snapshot.vWalls.map(row => [...row]);
    this.state.players = snapshot.players.map(p => ({ ...p, pos: { ...p.pos } }));
    this.state.currentPlayer = snapshot.currentPlayer;

    // Reconstruct timers from history timestamps
    this.reconstructReplayTimers(index);
    this.updateTurnDisplay();

    this.updateReplayCounter();
    this.renderReplayHistory();
    this.updateTimerDisplay();
    this.draw();
  },

  /**
   * Reconstructs timer values at a specific move index from history.
   * @param {number} moveIndex - Current move index
   */
  reconstructReplayTimers(moveIndex) {
    const data = this._replayGameData;
    const clock = moveIndex > 0 ? this._replayHistory[moveIndex - 1]?.clock : null;
    const knownInitial = data?.finalClock && !data.finalClock.legacy && data.timeControl?.mode !== 'untimed' && Number.isFinite(data.timeControl?.base);
    this._clock = clock || { enabled: !!knownInitial };
    this.timers = clock ? (clock.enabled ? clock.remainingMs.map(t => t / 1000) : null) :
      (moveIndex === 0 && knownInitial ? [data.timeControl.base, data.timeControl.base] : null);
  },

  reconstructHistoryTimers(moveIndex) {
    const clock = moveIndex > 0 ? this.state.history[moveIndex - 1]?.clock : null;
    this._historyTimers = clock?.enabled ? clock.remainingMs.map(t => t / 1000) : null;
    if (moveIndex === 0 && this.state.timeControl?.mode === 'timed') this._historyTimers = [this.state.timeControl.base, this.state.timeControl.base];
  },

  /**
   * Navigate replay by direction.
   * @param {number} direction - -1 for prev, 1 for next
   */
  replayNavigate(direction) {
    this.replayGoToMove(this._replayMoveIndex + direction);
  },

  /**
   * Go to start of replay.
   */
  replayGoToStart() {
    this.replayGoToMove(0);
  },

  /**
   * Go to end of replay.
   */
  replayGoToEnd() {
    if (this._replaySnapshots) {
      this.replayGoToMove(this._replaySnapshots.length - 1);
    }
  },

  /**
   * Updates the replay move counter in the history panel.
   */
  updateReplayCounter() {
    if (!this.isReplayMode) return;
    const total = this._replayHistory?.length || 0;
    const current = this._replayMoveIndex || 0;

    // Update history header or create indicator
    const historyList = document.getElementById('historyList');
    if (historyList) {
      // Counter is shown via history highlighting
    }
  },

  /**
   * Renders the replay history in the sidebar.
   */
  renderReplayHistory() {
    if (!this.isReplayMode || !this._replayHistory) return;

    const historyList = document.getElementById('historyList');
    if (!historyList) return;

    historyList.innerHTML = '';

    // Add starting position entry
    const startRow = document.createElement('div');
    startRow.className = 'history-row';
    startRow.innerHTML = `
      <span class="move start-move ${this._replayMoveIndex === 0 ? 'active' : ''}" onclick="Game.replayGoToMove(0)">Start</span>
    `;
    historyList.appendChild(startRow);

    // Build history rows (pair moves like chess notation)
    for (let i = 0; i < this._replayHistory.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'history-row';

      const move1 = this._replayHistory[i];
      const move2 = this._replayHistory[i + 1];

      const notation1 = move1?.notation || this.getNotation(move1?.move);
      const notation2 = move2 ? (move2.notation || this.getNotation(move2.move)) : '';

      const isActive1 = (this._replayMoveIndex === i + 1);
      const isActive2 = (this._replayMoveIndex === i + 2);

      row.innerHTML = `
        <span class="history-num">${(i / 2) + 1}</span>
        <span class="move ${isActive1 ? 'active' : ''}" onclick="Game.replayGoToMove(${i + 1})">${notation1}</span>
        <span class="move ${isActive2 ? 'active' : ''}" onclick="Game.replayGoToMove(${i + 2})">${notation2}</span>
      `;

      historyList.appendChild(row);
    }

    // Scroll to active move
    const activeMove = historyList.querySelector('.move.active');
    if (activeMove) {
      activeMove.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  },

  /**
   * Сбрасывает состояние игры к начальным параметрам.
   * Вызывается при старте новой игры или нажатии кнопки "Сброс".
   */
  reset() {
    this.analyticsGameId = 'local_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12);
    this.state.hWalls.forEach(r => r.fill(false));
    this.state.vWalls.forEach(r => r.fill(false));
    this.state.players[0].pos = { r: 8, c: 4 };
    this.state.players[0].wallsLeft = 10;
    this.state.players[1].pos = { r: 0, c: 4 };
    this.state.players[1].wallsLeft = 10;
    this.state.currentPlayer = 0;
    this.state.drag = null;
    this.stopTimer();
    delete this.state.clock;
    delete this.state.finished;
    this.state.revision = 0;
    this.isInputBlocked = false;
    this.timers = [this.initialTime, this.initialTime];
    // Сбрасываем локальную базу часов: иначе новая партия подхватила бы из
    // timerBase остаток времени (и 0 после партии, проигранной по времени),
    // из-за чего таймер сразу показывал бы 0 и выкидывал «Time out».
    this.timerBase = null;
    this._clock = { enabled: false };
    this._revision = -1;
    this._clockSampleAt = -1;
    this.isReplayMode = false;

    this.state.history = [];
    this.viewHistoryIndex = -1; // Сброс просмотра при ресете
    this.isGameOver = false; // Сброс флага окончания игры
    this._abandonSent = false; // Новый старт партии — game-abandoned снова доступен
    this.state.playerProfiles = [null, null];
    if (this.state.gameId) {
      if (this.state.gameId.startsWith('local_')) {
        sessionStorage.removeItem(`quoridor_hist_${this.state.gameId}`);
      } else {
        localStorage.removeItem(`quoridor_hist_${this.state.gameId}`);
      }
    }
    this.state.gameId = "local_" + Date.now();
    UI.showReplayBtn(false);

    this._initialSnapshot = Shared.cloneState(this.state);
    this.restoreGameUI();

    if (typeof UI !== 'undefined' && UI.renderHistory) {
      UI.renderHistory(this.state.history, -1);
    }

    this.updateTimerDisplay();
    this.updateTurnDisplay();
  },

  /**
   * Запускает игру в режиме "Человек против Человека".
   */
  startPvP() {
    this.state.botDifficulty = 'none';
    this.state.gameMode = 'local';
    this.state.timeControl = { mode: 'untimed', base: null, inc: 0 };
    this.myPlayerIndex = -1;
    this.exitBotMode();
    this.initialTime = 600;
    this.reset();
    UI.showScreen('gameScreen');
    this.startTimer();
    this.draw();
    this.saveLocalSession();
    trackEvent('game-started', { mode: 'local', gameId: this.analyticsGameId });
  },

  selectBotDifficulty(difficulty) {
    this.pendingBotDifficulty = difficulty;
    UI.showScreen('colorSelectScreen');
  },

  /**
   * Запускает игру против бота.
   * @param {'easy'|'medium'|'hard'} diff Уровень сложности бота.
   */
  startVsBot(playerColor) {
    const diff = this.pendingBotDifficulty;
    trackEvent('play-bot-click', { difficulty: diff });
    // search-fallback-to-bot: игрок начал игру с ботом вскоре (5 мин) после неудачного онлайн-поиска
    if (typeof UI !== 'undefined' && UI.lastSearchFailedAt && (Date.now() - UI.lastSearchFailedAt) < 5 * 60 * 1000) {
      trackEvent('search-fallback-to-bot', { difficulty: diff });
    }
    this.state.botDifficulty = diff;
    this.state.gameMode = 'bot';
    this.state.timeControl = { mode: 'untimed', base: null, inc: 0 };

    // Если мы Белые: myPlayerIndex = 0. Бот = 1.
    // Если мы Черные: myPlayerIndex = 1. Бот = 0.
    if (playerColor === 'white') {
      this.myPlayerIndex = 0;
    } else {
      this.myPlayerIndex = 1;
    }

    this.initialTime = 600; // Сброс к дефолту для локальной игры
    this.reset();
    // Новый движок на каждую партию: транспозиционная таблица переживает игру, а её ключ не содержит
    // индекс игрока, поэтому таблица прошлой партии не должна попасть в новый поиск.
    AI.newGame(diff);
    // Плашка выбора цвета — оверлей поверх игрового экрана: её надо закрыть до смены экрана,
    // иначе updateHeaderVisibility() увидит открытую панель и оставит хедер над полем.
    UI.hideDynamicPanel();
    UI.showScreen('gameScreen');
    this.enterBotMode();
    this.startTimer();
    this.draw();
    this.updateTimerDisplay();
    this.updateTurnDisplay();
    this.refreshBotControls();

    if (this.myPlayerIndex === 1) {
      setTimeout(() => AI.makeMove(this.state.botDifficulty), 50);
    } else {
      this.requestEval();
    }

    this.saveLocalSession();
    trackEvent('game-started', { mode: 'bot', difficulty: diff, gameId: this.analyticsGameId });
  },

  setTimerBase(timers, activeIdx) {
    this.timerBase = { timers: [...timers], at: performance.now(), active: activeIdx };
    this.timers = timers.map(t => Math.max(0, Math.ceil(t)));
  },

  currentTimers() {
    const b = this.timerBase;
    if (!b) return [...this.timers];
    const out = [...b.timers];
    out[b.active] = Math.max(0, b.timers[b.active] - (performance.now() - b.at) / 1000);
    return out;
  },

  tickTimer() {
    if (!this.timerBase || !this._clock?.enabled || this.isGameOver || this.isReplayMode) return;
    this.timers = this.currentTimers().map(t => Math.ceil(t));
    this.updateTimerDisplay();
    // Only the server decides whether an online game has expired.
  },

  startTimer() {
    this.stopTimer();
    this.isGameLive = !this.isGameOver && !this.isReplayMode;
    if (!this._clock?.enabled || this.isReplayMode || this.isGameOver) {
      this.timers = this._clock?.enabled ? this.timers : null;
      this.updateTimerDisplay();
      return;
    }
    this.timerInterval = setInterval(() => this.tickTimer(), 250);
    this.tickTimer();
  },

  stopTimer() {
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = null;
    this.isGameLive = false;
  },

  acceptClock(data, transitMs = 0) {
    if (!data.clock || data.clock.version !== 2) return false;
    const rev = data.revision ?? data.clock.revision ?? 0;
    const sampledAt = data.serverNow ?? data.clock.sampledAt ?? 0;
    if (rev < (this._revision ?? -1) || (rev === this._revision && sampledAt < (this._clockSampleAt ?? -1))) return false;
    this._revision = rev; this._clockSampleAt = sampledAt;
    this._clock = data.clock;
    this.state.timeControl = data.timeControl || this.state.timeControl;
    if (data.clock.enabled) {
      const timers = data.clock.remainingMs.map(t => t / 1000);
      if (data.clock.running) timers[data.clock.active] = Math.max(0, timers[data.clock.active] - Math.max(0, transitMs) / 1000);
      this.setTimerBase(timers, data.clock.active);
    } else { this.timerBase = null; this.timers = null; }
    this.updateTimerDisplay();
    return true;
  },

  applyNetworkSnapshot(data) {
    if (!data || !data.state || !data.clock) return false;
    if ((data.revision ?? 0) < (this._revision ?? -1)) return false;
    if ((data.revision ?? 0) === this._revision && (data.serverNow ?? 0) < (this._clockSampleAt ?? -1)) return false;
    if (data.lobbyId || data.lobbyCode) this.analyticsGameId = 'online_' + (data.lobbyId || data.lobbyCode);
    this.state = { ...data.state, botDifficulty: 'none', gameMode: data.gameMode || this.state.gameMode || 'normal' };
    this.state.history = (this.state.history || []).map(rec => ({ ...rec, notation: rec.notation || this.getNotation(rec.move) }));
    this.isReplayMode = false; this.isGameOver = !!data.state.finished;
    this.isInputBlocked = false; this.viewHistoryIndex = -1;
    this.acceptClock(data, typeof Net !== 'undefined' ? (Net._clockTransitMs || 0) : 0);
    this.updateTurnDisplay(); this.startTimer(); this.draw();
    if (typeof UI !== 'undefined' && UI.renderHistory) UI.renderHistory(this.state.history, -1);
    return true;
  },

  syncTimers(data) {
    if (this.isGameOver || this.isReplayMode) return;
    if (!data.clock) return;
    if (data.revision !== this._revision || data.clock.active !== this.state.currentPlayer) {
      if (typeof Net !== 'undefined') Net.recoverGame?.();
      return;
    }
    if (this.acceptClock(data, typeof Net !== 'undefined' ? Net._clockTransitMs || 0 : 0)) this.startTimer();
  },

  updateTimerDisplay() {
    const bottomIdx = this.myPlayerIndex === 1 ? 1 : 0;
    const values = this.viewHistoryIndex !== -1 && !this.isReplayMode ? this._historyTimers : this.timers;
    const enabled = !!this._clock?.enabled && Array.isArray(values);
    const format = value => { const n = Math.max(0, Math.ceil(value)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
    for (const [id, idx] of [['bottomPlayerTimer', bottomIdx], ['topPlayerTimer', 1 - bottomIdx]]) {
      const el = document.getElementById(id);
      if (el) { el.style.display = enabled ? '' : 'none'; el.textContent = enabled ? format(values[idx]) : ''; }
    }
  },

  // ====================================================================
  // 2. МЕТОДЫ ОТРЕЗОВКИ (ВИЗУАЛИЗАЦИЯ)
  // ====================================================================

  /**
   * Главная функция отрисовки. Очищает Canvas и вызывает
   * все функции для пошаговой отрисовки игровых элементов.
   */
  draw() {
    const size = this.CONFIG.cellSize * this.CONFIG.gridCount;
    this.ctx.clearRect(0, 0, size, size);

    // Если мы в режиме просмотра истории
    const activeState = (this.viewHistoryIndex === -2 && this._initialSnapshot)
      ? this._initialSnapshot
      : (this.viewHistoryIndex !== -1 && this.state.history[this.viewHistoryIndex])
        ? this.state.history[this.viewHistoryIndex].snapshot
        : this.state;

    // Важно: drawGrid, drawCoordinates и другие должны использовать pos/walls из activeState
    this.drawGrid(activeState);
    this.drawCoordinates();
    this.drawPossibleMoves(activeState);
    this.drawPlacedWalls(activeState);
    this.drawPawns(activeState);

    // В режиме истории не рисуем призраки и превью
    if (this.viewHistoryIndex === -1) {
      this.drawHoverWall();
      this.drawDragPreview();
    }

    this.drawDebugZones();
  },

  setHistoryView(index) {
    // In replay mode, delegate to replay navigation
    if (this.isReplayMode) {
      if (index === 0 || index === -2) this.replayGoToStart();
      else if (index === -1) this.replayGoToEnd();
      else this.replayGoToMove(index);
      return;
    }

    if (index < -2 || index >= this.state.history.length) return;
    this.viewHistoryIndex = index;

    if (typeof UI !== 'undefined' && UI.renderHistory) {
      UI.renderHistory(this.state.history, this.viewHistoryIndex);
    }

    // Update walls and timers for history view
    const activeState = (index === -2 && this._initialSnapshot)
      ? this._initialSnapshot
      : (index !== -1 && this.state.history[index])
        ? this.state.history[index].snapshot
        : this.state;
    if (index === -2) {
      this.reconstructHistoryTimers(0);
    } else if (index !== -1) {
      this.reconstructHistoryTimers(index + 1);
    }
    this.updateTurnDisplay(activeState);
    this.updateTimerDisplay();
    this.draw();
  },

  /**
   * Перемещает индекс просмотра истории на указанное смещение.
   * @param {number} direction Смещение (-1 назад, 1 вперед).
   */
  navigateHistory(direction) {
    // In replay mode, delegate to replay navigation
    if (this.isReplayMode) {
      this.replayNavigate(direction);
      return;
    }

    const histLen = this.state.history.length;
    if (histLen === 0) return;

    let nextIndex = this.viewHistoryIndex;

    // Если мы в "живой" игре (-1)
    if (nextIndex === -1) {
      if (direction === -1) nextIndex = histLen - 1;
      else return; // "Вперед" из живой игры нельзя
    } else {
      nextIndex += direction;
    }

    // Из первого хода (0) назад → стартовая позиция (-2)
    if (this.viewHistoryIndex === 0 && direction === -1 && nextIndex === -1) {
      nextIndex = -2;
    }
    // Из стартовой позиции (-2) вперед → первый ход (0)
    if (this.viewHistoryIndex === -2 && direction === 1) {
      nextIndex = 0;
    }

    if (nextIndex < -2) nextIndex = -2;
    if (nextIndex >= histLen) nextIndex = -1;

    this.setHistoryView(nextIndex);
  },

  /**
   * Рисует сетку игрового поля 9x9 (темные квадраты).
   */
  drawGrid() {
    var theme = this.boardTheme();
    BoardRenderer.drawGrid(this.ctx, {
      cellSize: this.CONFIG.cellSize,
      // canvas1-Main: зазор 3px при клетке 72 → pad 2.4 (визуальная клетка 115.2/120);
      // радиус 4 при 72 → 4*(115.2/72) = 6.4.
      padding: 2.4,
      cellRadius: 6.4,
      cellFill: theme.cellFill,
      transformRow: (r) => this.transformRow(r),
    });
  },

  drawCoordinates() {
    var theme = this.boardTheme();
    BoardRenderer.drawCoordinates(this.ctx, {
      cellSize: this.CONFIG.cellSize,
      coordColor: theme.coordColor,
      fontFamily: theme.fontFamily,
      // canvas1-Main: 12px при клетке 72 → 12/72*120 = 20.
      fontSize: this.CONFIG.cellSize * (12 / 72),
      padding: 2.4,
      // Инсеты 6/4/7/4 при клетке 72, плюс pad 2.4 от края слота.
      coordInsetLeft: 2.4 + 6 * (120 / 72),
      coordInsetTop: 2.4 + 4 * (120 / 72),
      coordInsetRight: 2.4 + 7 * (120 / 72),
      coordInsetBottom: 2.4 + 4 * (120 / 72),
      transformRow: (r) => this.transformRow(r),
    });
  },

  /**
   * Рисует фишки игроков в их текущих позициях.
   */
  drawPawns(state) {
    state = state || this.state;
    if (!this.activeAnimations) this.activeAnimations = {};

    var pawnPositions = {};
    var needsRedraw = false;

    for (var i = 0; i < state.players.length; i++) {
      var anim = this.activeAnimations[i];
      if (anim) {
        var now = performance.now();
        var progress = Math.min((now - anim.startTime) / anim.duration, 1);
        var ease = 1 - (1 - progress) * (1 - progress);
        pawnPositions[i] = {
          r: this.lerp(anim.start.r, anim.end.r, ease),
          c: this.lerp(anim.start.c, anim.end.c, ease),
        };
        if (progress >= 1) {
          delete this.activeAnimations[i];
        } else {
          needsRedraw = true;
        }
      }
    }

    var theme = this.boardTheme();
    BoardRenderer.drawPawns(this.ctx, state, {
      cellSize: this.CONFIG.cellSize,
      transformRow: (r) => this.transformRow(r),
      pawnPositions: Object.keys(pawnPositions).length > 0 ? pawnPositions : undefined,
      pawnFillColors: [theme.pawnWhite, theme.pawnBlack],
      pawnStrokeColors: [theme.pawnWhiteBorder, theme.pawnBlackBorder],
      pawnStrokeWidth: 3.3,
      // canvas1-Main: пешка 52px при клетке 72 → радиус 26/72 клетки.
      pawnRadius: this.CONFIG.cellSize * (26 / 72),
    });

    if (needsRedraw) {
      requestAnimationFrame(() => this.draw());
    }
  },

  // [Animation] Helper for linear interpolation
  lerp(start, end, t) {
    return start + (end - start) * t;
  },

  // [Animation] Start a pawn animation
  animatePawn(playerIdx, startPos, endPos, duration = 200) {
    this.activeAnimations[playerIdx] = {
      start: { ...startPos },
      end: { ...endPos },
      startTime: performance.now(),
      duration: duration
    };
    // Kick off the loop
    this.draw();
  },

  /**
   * Рисует все размещенные стены (горизонтальные и вертикальные).
   */
  drawPlacedWalls(state) {
    state = state || this.state;
    if (!this.activeWallAnimations) this.activeWallAnimations = {};

    var wallAnims = {};
    var now = performance.now();
    var needsRedraw = false;

    for (var key in this.activeWallAnimations) {
      if (this.activeWallAnimations.hasOwnProperty(key)) {
        var anim = this.activeWallAnimations[key];
        var progress = Math.min((now - anim.startTime) / anim.duration, 1);
        wallAnims[key] = progress;
        if (progress >= 1) {
          delete this.activeWallAnimations[key];
        } else {
          needsRedraw = true;
        }
      }
    }

    var theme = this.boardTheme();
    BoardRenderer.drawPlacedWalls(this.ctx, state, {
      cellSize: this.CONFIG.cellSize,
      gap: this.CONFIG.gap,
      wallThick: this.CONFIG.wallThick,
      // canvas1-Main: скругление стены = половина толщины (3/6).
      wallRadius: this.CONFIG.wallThick / 2,
      wallColor: theme.wall,
      transformWallRow: (r) => this.myPlayerIndex === 1 ? 7 - r : r,
      wallAnims: Object.keys(wallAnims).length > 0 ? wallAnims : undefined,
    });

    if (needsRedraw) {
      requestAnimationFrame(() => this.draw());
    }
  },

  /**
   * Рисует подсказки (зеленые круги) для возможных ходов фишки текущего игрока,
   * сразу, когда игроку разрешено ходить.
   */
  drawPossibleMoves(state) {
    state = state || this.state;
    if (!this.canPlayTurn() || (state.drag && state.drag.type === 'wall')) return;
    const { r, c } = state.players[state.currentPlayer].pos;

    // Получаем все возможные целевые позиции
    const moves = Shared.getJumpTargets(state, r, c);
    for (const { r: nr, c: nc } of moves) {
      this.drawMoveHint(nr, nc, '#43D17A');
    }
  },

  /**
   * Рисует один полупрозрачный круг-подсказку в заданной ячейке.
   * @param {number} r Строка ячейки.
   * @param {number} c Столбец ячейки.
   * @param {string} color Цвет подсказки.
   */
  drawMoveHint(r, c, color = '#43D17A') {
    const x = c * this.CONFIG.cellSize + this.CONFIG.cellSize / 2;
    const y = this.transformRow(r) * this.CONFIG.cellSize + this.CONFIG.cellSize / 2;
    this.ctx.fillStyle = color;
    this.ctx.globalAlpha = 0.35;
    this.ctx.beginPath();
    this.ctx.arc(x, y, this.CONFIG.cellSize * 0.38, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.globalAlpha = 1;
  },

  // [Animation] Start a wall animation
  animateWall(r, c, isVertical, duration = 250) {
    if (!this.activeWallAnimations) this.activeWallAnimations = {};
    const key = `${r}-${c}-${isVertical ? 'v' : 'h'}`;
    this.activeWallAnimations[key] = {
      startTime: performance.now(),
      duration: duration
    };
    this.draw();
  },

  /**
   * Рисует предварительный просмотр (полупрозрачный вид) перетаскиваемого
   * элемента (фишки или стены).
   * Показывает, куда будет совершён ход/поставлена стена, и допустимо ли это.
   */
  drawDragPreview() {
    if (!this.state.drag) return;

    if (this.state.drag.type === 'pawn') {
      // Предпросмотр для фишки
      const target = this.getCellFromCoords(this.state.drag.x, this.state.drag.y);
      const { r, c } = this.state.players[this.state.drag.playerIdx].pos;
      // Если целевая клетка допустима, рисуем полупрозрачную фишку там
      if (target && Shared.canMovePawn(this.state, r, c, target.r, target.c)) {
        var theme2 = this.boardTheme();
        const x = (target.c + 0.5) * this.CONFIG.cellSize;
        const y = (this.transformRow(target.r) + 0.5) * this.CONFIG.cellSize;
        this.ctx.globalAlpha = 0.5;
        this.ctx.fillStyle = this.state.players[this.state.drag.playerIdx].color === 'white' ? theme2.pawnWhite : theme2.pawnBlack;
        this.ctx.beginPath();
        this.ctx.arc(x, y, this.CONFIG.cellSize * 0.35, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.globalAlpha = 1;
      }
      // Рисуем фишку под курсором (саму "руку")
      var theme = this.boardTheme();
      this.ctx.fillStyle = this.state.players[this.state.drag.playerIdx].color === 'white' ? theme.pawnWhite : theme.pawnBlack;
      this.ctx.beginPath();
      this.ctx.arc(this.state.drag.x, this.state.drag.y, this.CONFIG.cellSize * 0.35, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.strokeStyle = this.state.players[this.state.drag.playerIdx].color === 'white' ? theme.pawnWhiteBorder : theme.pawnBlackBorder;
      this.ctx.lineWidth = 3;
      this.ctx.stroke();

    } else if (this.state.drag.type === 'wall') {
      // Предпросмотр для стены
      const slot = this.getNearestSlot(this.state.drag.x, this.state.drag.y);

      if (slot && Shared.checkWallPlacement(this.state, slot.r, slot.c, this.state.drag.isVertical)) {
        const tempV = this.state.drag.isVertical;
        const tr = slot.r, tc = slot.c;

        // Временно ставим стену для проверки пути
        if (tempV) this.state.vWalls[tr][tc] = true; else this.state.hWalls[tr][tc] = true;
        const valid = Shared.isValidWallPlacement(this.state); // Проверка, не блокирует ли стена путь
        // Откатываем временное размещение
        if (tempV) this.state.vWalls[tr][tc] = false; else this.state.hWalls[tr][tc] = false;

        // Определяем цвет предпросмотра (зеленый - разрешено, красный - заблокирует путь)
        this.ctx.fillStyle = valid ? 'rgba(67, 209, 122, 0.45)' : 'rgba(248, 113, 113, 0.5)';
        const len = this.CONFIG.cellSize * 2;

        // Рисуем полупрозрачную стену в слоте
        if (this.state.drag.isVertical) {
          // ВЕРТИКАЛЬНАЯ — между r и r+1
          const top = this.transformRow(tr);
          const bottom = this.transformRow(tr + 1);

          const rDisp = Math.min(top, bottom);

          const x = (tc + 1) * this.CONFIG.cellSize - this.CONFIG.wallThick / 2;
          const y = rDisp * this.CONFIG.cellSize + this.CONFIG.gap;

          this.ctx.fillRect(x, y, this.CONFIG.wallThick, len - this.CONFIG.gap * 2);

        } else {
          // ГОРИЗОНТАЛЬНАЯ — между r и r+1 по вертикали
          const top = this.transformRow(tr);
          const bottom = this.transformRow(tr + 1);

          const rDisp = Math.min(top, bottom);

          const x = tc * this.CONFIG.cellSize + this.CONFIG.gap;
          const y = (rDisp + 1) * this.CONFIG.cellSize - this.CONFIG.wallThick / 2;

          this.ctx.fillRect(x, y, len - this.CONFIG.gap * 2, this.CONFIG.wallThick);
        }
      }
      this.drawWallMagnifier();
      // Рисуем стену под курсором (саму "руку")
      this.ctx.fillStyle = this.boardTheme().accentLight;
      const w = this.state.drag.isVertical ? this.CONFIG.wallThick : this.CONFIG.cellSize * 2;
      const h = this.state.drag.isVertical ? this.CONFIG.cellSize * 2 : this.CONFIG.wallThick;
      this.ctx.fillRect(this.state.drag.x - w / 2, this.state.drag.y - h / 2, w, h);
    }
  },

  // ====================================================================
  // 3. МЕТОДЫ ИГРОВОЙ ЛОГИКИ (ВСПОМОГАТЕЛЬНЫЕ)
  // ====================================================================

  /**
   * Преобразует координаты курсора (x, y в пикселях) в координаты ячейки
   * (r, c в сетке 9x9).
   * @param {number} x Координата X.
   * @param {number} y Координата Y.
   * @returns {?{r: number, c: number}} Координаты ячейки или null, если за пределами поля.
   */
  getCellFromCoords(x, y) {
    const c = Math.floor(x / this.CONFIG.cellSize);
    const r_display = Math.floor(y / this.CONFIG.cellSize);

    if (r_display >= 0 && r_display < 9 && c >= 0 && c < 9) {
      // НОВЫЙ КОД: Обратная трансформация
      const r_absolute = this.transformRow(r_display);
      return { r: r_absolute, c };
    }
    return null;
  },

  // Shared gate for visible destinations and player actions (not bot/server moves).
  canPlayTurn() {
    if (!this.isGameLive || this.isGameOver || this.isInputBlocked || this.isReplayMode || this.viewHistoryIndex !== -1) return false;
    if (Net.isOnline) return this.state.currentPlayer === (Net.myColor === 'white' ? 0 : 1);
    return this.state.botDifficulty === 'none' || this.state.currentPlayer === this.myPlayerIndex;
  },

  getPawnMoveAt(x, y) {
    const target = this.getCellFromCoords(x, y);
    if (!target) return null;
    // Match the visible circle; leave the cell edges available for wall placement.
    const dx = x / this.CONFIG.cellSize - target.c - 0.5;
    const dy = y / this.CONFIG.cellSize - this.transformRow(target.r) - 0.5;
    if (dx * dx + dy * dy > 0.38 * 0.38) return null;
    const player = this.state.players[this.state.currentPlayer];
    return Shared.canMovePawn(this.state, player.pos.r, player.pos.c, target.r, target.c) ? target : null;
  },

  playPawnMove(r, c) {
    if (!this.canPlayTurn()) return false;
    const playerIdx = this.state.currentPlayer;
    const player = this.state.players[playerIdx];
    if (!Shared.canMovePawn(this.state, player.pos.r, player.pos.c, r, c)) return false;
    const move = { type: 'pawn', r, c };
    this.state.hoverWall = null;
    if (Net.isOnline) {
      Net.sendMove(move);
    } else {
      const startPos = { ...player.pos };
      player.pos = { r, c };
      this.animatePawn(playerIdx, startPos, player.pos);
      UI.AudioManager.play('move');
      this.addToHistory(move);
      if (!this.checkVictory()) this.nextTurn();
    }
    this.draw();
    return true;
  },
  /**
  * Трансформирует абсолютную строку (R) в отображаемую (R_display)
  * и наоборот, если мы играем за Черного (Player 1).
  * @param {number} r Абсолютная строка (0-8).
  * @returns {number} Отображаемая строка (0-8).
  */

  transformRow(r) {
    // Переворачиваем доску только для Черного игрока (Player 1)
    if (this.myPlayerIndex === 1) {
      return 8 - r;
    }
    return r;
  },

  /**
   * Преобразует координаты курсора (x, y в пикселях) в координаты ближайшего
   * слота для стены (r, c в сетке 8x8).
   * @param {number} x Координата X.
   * @param {number} y Координата Y.
   * @returns {?{r: number, c: number}} Координаты слота или null, если за пределами слотов.
   */
  updateHoverWall(x, y) {
    if (!this.canPlayTurn()) {
      this.state.hoverWall = null;
      this.canvas.style.cursor = 'default';
      return;
    }

    // На мобильных устройствах (touch) призраки обычно не нужны, но на гибридных (ноутбуки с тачем) мешают.
    // Мы полагаемся на то, что pointermove вызывается в основном мышью.
    // if (this.isTouchDevice) { ... } // Удаляем жесткую блокировку

    if (this.state.drag || this.isGameOver) {
      this.state.hoverWall = null;
      return;
    }

    if (this.getPawnMoveAt(x, y)) {
      this.state.hoverWall = null;
      this.canvas.style.cursor = 'pointer';
      return;
    }

    // Если онлайн и не мой ход — не показываем призрак
    if (Net.isOnline) {
      const myIdx = Net.myColor === 'white' ? 0 : 1;
      if (this.state.currentPlayer !== myIdx) {
        this.state.hoverWall = null;
        this.canvas.style.cursor = 'default';
        return;
      }
    } else if (this.state.botDifficulty !== 'none' && this.state.currentPlayer !== this.myPlayerIndex) {
      // В игре с ботом показываем только в наш ход
      this.state.hoverWall = null;
      this.canvas.style.cursor = 'default';
      return;
    }

    // Проверяем, в какой ячейке мы находимся
    const c = Math.floor(x / this.CONFIG.cellSize);
    const r_display = Math.floor(y / this.CONFIG.cellSize);

    if (c < 0 || c >= 9 || r_display < 0 || r_display >= 9) {
      this.state.hoverWall = null;
      return;
    }

    const relX = x % this.CONFIG.cellSize;
    const relY = y % this.CONFIG.cellSize;
    const margin = this.CONFIG.cellSize * 0.25; // 25% от размера клетки - зона "активности" у края

    // [UX Improvement] Dead zone at corners (intersections)
    const CORNER_THRESHOLD = this.CONFIG.cellSize * 0.15;
    const distToCornerX = Math.min(relX, this.CONFIG.cellSize - relX);
    const distToCornerY = Math.min(relY, this.CONFIG.cellSize - relY);

    if (distToCornerX < CORNER_THRESHOLD && distToCornerY < CORNER_THRESHOLD) {
      this.state.hoverWall = null;
      this.canvas.style.cursor = 'default';
      return;
    }

    let isNearVertical = (relX > this.CONFIG.cellSize - margin || relX < margin);
    let isNearHorizontal = (relY > this.CONFIG.cellSize - margin || relY < margin);

    // Если мы в центре клетки (не у краев) — призрака нет
    if (!isNearVertical && !isNearHorizontal) {
      this.state.hoverWall = null;
      this.canvas.style.cursor = 'default';
      return;
    }

    // Определяем ближайший слот (перекресток)
    const slotC = Math.round(x / this.CONFIG.cellSize) - 1;
    const slotR_display = Math.round(y / this.CONFIG.cellSize) - 1;

    if (slotC < 0 || slotC >= 8 || slotR_display < 0 || slotR_display >= 8) {
      this.state.hoverWall = null;
      this.canvas.style.cursor = 'default';
      return;
    }

    // Ориентация: если клик ближе к вертикальному зазору, чем к горизонтальному
    const distX = Math.min(relX, this.CONFIG.cellSize - relX);
    const distY = Math.min(relY, this.CONFIG.cellSize - relY);
    const isVertical = distX < distY;

    // Трансформируем отображаемую строку в абсолютную
    const slotR_absolute = this.myPlayerIndex === 1 ? 7 - slotR_display : slotR_display;

    // Проверяем валидность
    // 1. Проверяем наличие стен и отсутствие пересечений (без учета путей)
    let isValid = this.state.players[this.state.currentPlayer].wallsLeft > 0 &&
      Shared.checkWallPlacement(this.state, slotR_absolute, slotC, isVertical);

    // 2. Если пока валидно, проверяем, не блокирует ли путь
    if (isValid) {
      // Временно ставим стену в State для проверки путей
      if (isVertical) this.state.vWalls[slotR_absolute][slotC] = true;
      else this.state.hWalls[slotR_absolute][slotC] = true;

      isValid = Shared.isValidWallPlacement(this.state);

      // Убираем временную стену
      if (isVertical) this.state.vWalls[slotR_absolute][slotC] = false;
      else this.state.hWalls[slotR_absolute][slotC] = false;
    }

    this.state.hoverWall = { r: slotR_absolute, c: slotC, isVertical, isValid };
    this.canvas.style.cursor = isValid ? 'pointer' : 'default';
  },

  drawHoverWall() {
    if (!this.state.hoverWall) return;

    const { r, c, isVertical, isValid } = this.state.hoverWall;
    // Always draw ghost (Red if invalid, Green if valid)
    // if (!isValid && !this.state.drag) return; <--- REMOVED check

    this.ctx.save();
    this.ctx.globalAlpha = 0.6;
    // Green (Valid) vs Red (Invalid)
    this.ctx.fillStyle = isValid ? 'rgba(67, 209, 122, 0.6)' : 'rgba(248, 113, 113, 0.6)';

    const len = this.CONFIG.cellSize * 2;
    const displayR = this.myPlayerIndex === 1 ? 7 - r : r;

    if (isVertical) {
      const x = (c + 1) * this.CONFIG.cellSize - this.CONFIG.wallThick / 2;
      const y = displayR * this.CONFIG.cellSize + this.CONFIG.gap;
      this.ctx.fillRect(x, y, this.CONFIG.wallThick, len - this.CONFIG.gap * 2);
    } else {
      const x = c * this.CONFIG.cellSize + this.CONFIG.gap;
      const y = (displayR + 1) * this.CONFIG.cellSize - this.CONFIG.wallThick / 2;
      this.ctx.fillRect(x, y, len - this.CONFIG.gap * 2, this.CONFIG.wallThick);
    }
    this.ctx.restore();
  },

  drawDebugZones() {
    if (!this.debugControl) return;

    this.ctx.save();
    const margin = this.CONFIG.cellSize * 0.25;

    // 1. Отрисовка зон "активности" в каждой ячейке
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const x = c * this.CONFIG.cellSize;
        const y = this.transformRow(r) * this.CONFIG.cellSize;

        this.ctx.strokeStyle = 'rgba(255, 255, 0, 0.2)';
        this.ctx.lineWidth = 1;

        // Рисуем границы зон (margin)
        this.ctx.strokeRect(x, y, margin, this.CONFIG.cellSize); // лево
        this.ctx.strokeRect(x + this.CONFIG.cellSize - margin, y, margin, this.CONFIG.cellSize); // право
        this.ctx.strokeRect(x, y, this.CONFIG.cellSize, margin); // верх
        this.ctx.strokeRect(x, y + this.CONFIG.cellSize - margin, this.CONFIG.cellSize, margin); // низ
      }
    }

    // 2. Отрисовка точек-перекрестков (слотов)
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const displayR = this.myPlayerIndex === 1 ? 7 - r : r;
        const sx = (c + 1) * this.CONFIG.cellSize;
        const sy = (displayR + 1) * this.CONFIG.cellSize;

        this.ctx.fillStyle = 'cyan';
        this.ctx.beginPath();
        this.ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.fillStyle = 'rgba(0, 255, 255, 0.5)';
        this.ctx.font = 'bold 14px Arial';
        this.ctx.fillText(`${r},${c}`, sx + 6, sy + 6);
      }
    }

    // 3. Координаты мыши (логические)
    if (window.lastPointerX !== undefined) {
      this.ctx.fillStyle = 'yellow';
      this.ctx.font = 'bold 24px Inter, sans-serif';
      this.ctx.fillText(`X: ${Math.round(window.lastPointerX)} Y: ${Math.round(window.lastPointerY)}`, 20, 50);
    }

    this.ctx.restore();
  },

  getNearestSlot(x, y) {
    const c = Math.round(x / this.CONFIG.cellSize) - 1;
    const r_display = Math.round(y / this.CONFIG.cellSize) - 1;

    if (r_display >= 0 && r_display < 8 && c >= 0 && c < 8) {
      // НОВЫЙ КОД: Обратная трансформация для 8x8 (7 - r_display)
      const r_absolute = this.myPlayerIndex === 1 ? 7 - r_display : r_display;
      return { r: r_absolute, c };
    }
    return null;
  },

  // ====================================================================
  // 4. МЕТОДЫ ИГРОВОЙ ЛОГИКИ (ДВИЖЕНИЕ ФИШКИ)
  // ====================================================================

  // ====================================================================
  // 5. МЕТОДЫ ИГРОВОЙ ЛОГИКИ (СТЕНЫ)
  // ====================================================================

  /**
   * Выполняет попытку размещения стены в слоте (r, c).
   * Проверяет локальные условия и, ГЛАВНОЕ, не блокирует ли стена путь
   * ни одному из игроков.
   * @param {number} r Строка слота (0-7).
   * @param {number} c Столбец слота (0-7).
   * @param {boolean} vertical True, если стена вертикальная.
   * @returns {boolean} True, если стена успешно размещена и ход завершен.
   */
  placeWall(r, c, vertical) {
    if (!Shared.checkWallPlacement(this.state, r, c, vertical)) {
      UI.AudioManager.play('error');
      return false;
    }

    // Временно ставим стену
    if (vertical) this.state.vWalls[r][c] = true;
    else this.state.hWalls[r][c] = true;

    // Проверяем, остался ли путь для обоих игроков
    if (!Shared.isValidWallPlacement(this.state)) {
      // Откатываем, если путь заблокирован
      if (vertical) this.state.vWalls[r][c] = false;
      else this.state.hWalls[r][c] = false;
      UI.AudioManager.play('error');
      return false;
    }

    // Если все OK, уменьшаем счетчик стен
    this.state.players[this.state.currentPlayer].wallsLeft--;
    // [Animation] Trigger local wall animation
    this.animateWall(r, c, vertical);
    UI.AudioManager.play('wall');
    return true;
  },

  // ====================================================================
  // 6. МЕТОДЫ УПРАВЛЕНИЯ ХОДОМ
  // ====================================================================

  applyServerMove(data) {
    if (data.state && data.clock) {
      if (this.applyNetworkSnapshot(data)) UI.AudioManager.play(data.move?.type === 'wall' ? 'wall' : 'move');
      return;
    }
    const { playerIdx, move, nextPlayer } = data;

    // 1. Применяем изменения к локальному State
    if (move.type === 'pawn') {
      const oldPos = { ...this.state.players[playerIdx].pos };
      this.state.players[playerIdx].pos = { r: move.r, c: move.c };
      // [Animation] Trigger remote/server animation
      this.animatePawn(playerIdx, oldPos, { r: move.r, c: move.c });
    } else if (move.type === 'wall') {
      if (move.isVertical) this.state.vWalls[move.r][move.c] = true;
      else this.state.hWalls[move.r][move.c] = true;
      this.state.players[playerIdx].wallsLeft--;
      // [Animation] Trigger remote/server wall animation
      this.animateWall(move.r, move.c, move.isVertical);
    }

    // 2. Обновляем текущего игрока
    this.state.currentPlayer = nextPlayer;

    if (data.timers) {
      this.setTimerBase(data.timers, this.state.currentPlayer);
    }

    // 3. Добавляем в историю (теперь, когда state уже обновлен)
    this.addToHistory({ ...move, playerIdx });

    // 4. Обновляем UI
    this.updateTurnDisplay();
    this.updateTimerDisplay();
    this.startTimer();
    this.draw();

    // 5. Озвучка хода
    UI.AudioManager.play(move.type === 'pawn' ? 'move' : 'wall');
  },

  /**
   * Применяет ход бота к состоянию игры.
   * @param {object} move Ход бота.
   */
  applyBotMove(move) {
    if (this.isGameOver || !this.isGameLive || this.isReplayMode || document.hidden) return;
    const playerIdx = this.state.currentPlayer;

    if (move.type === 'pawn') {
      const oldPos = { ...this.state.players[playerIdx].pos };
      if (!Shared.canMovePawn(this.state, oldPos.r, oldPos.c, move.r, move.c)) {
        UI.AudioManager.play('error');
        this.isInputBlocked = false;
        this.draw();
        return;
      }
      this.state.players[playerIdx].pos = { r: move.r, c: move.c };
      // [Animation] Trigger bot animation
      this.animatePawn(playerIdx, oldPos, { r: move.r, c: move.c });
    } else if (move.type === 'wall') {
      if (move.isVertical) this.state.vWalls[move.r][move.c] = true;
      else this.state.hWalls[move.r][move.c] = true;
      this.state.players[playerIdx].wallsLeft--;
      // [Animation] Trigger bot wall animation
      this.animateWall(move.r, move.c, move.isVertical);
    }

    UI.AudioManager.play(move.type === 'pawn' ? 'move' : 'wall');

    // Добавляем в историю (снимите снэпшот ПОСЛЕ изменения позиций)
    this.addToHistory({ ...move, playerIdx });

    if (!this.checkVictory()) {
      this.nextTurn();
    }
    this.isInputBlocked = false; // Разблокируем ввод после хода бота
    this.canvas.style.cursor = 'default';
    this.draw();
  },

  /**
   * Проверяет, достиг ли текущий игрок своей целевой линии.
   * @returns {boolean} True, если игра окончена.
   */
  checkVictory() {
    const p = this.state.players[this.state.currentPlayer];
    if ((this.state.currentPlayer === 0 && p.pos.r === 0) ||
      (this.state.currentPlayer === 1 && p.pos.r === 8)) {
      this.handleGameOver(this.state.currentPlayer, 'Goal reached');
      return true;
    }
    return false;
  },

  /**
   * Переключает ход на следующего игрока и запускает логику бота, если нужно.
   */
  nextTurn() {
    this.state.currentPlayer = 1 - this.state.currentPlayer;
    this.state.drag = null;

    this.updateTurnDisplay();

    if (this.state.botDifficulty !== 'none') {
      if (this.state.currentPlayer !== this.myPlayerIndex) {
        // Если текущий игрок — не мы, значит это бот
        this.isInputBlocked = true; // Блокируем ввод пока бот думает
        setTimeout(() => {
          AI.makeMove(this.state.botDifficulty);
        }, 300); // 300ms delay for visual clarity
      }
    }

    this.startTimer();
    this.saveLocalSession();
    this.draw();
    this.refreshBotControls();
    this.requestEval();
  },

  /**
   * Обновляет информационный блок с данными о текущем ходе.
   */
  /**
   * Обновляет UI: плашки игроков, стены, подсветку хода.
   */
  updateTurnDisplay(state) {
    if (!state) state = this.state;
    // 1. Определяем, кто есть кто
    // Если игра онлайн или мы играем за черных (индекс 1) -> Мы снизу
    // По умолчанию в Локальной игре (PvP) Player 0 (Белый) снизу, Player 1 (Черный) сверху.
    // Но если мы перевернули доску (играем за черных), логика меняется.

    // Индекс того, кто отображается СНИЗУ (обычно "Вы")
    const bottomIdx = (this.myPlayerIndex === 1) ? 1 : 0;
    const topIdx = 1 - bottomIdx;

    const bottomPlayer = state.players[bottomIdx];
    const topPlayer = state.players[topIdx];

    // 2. Обновляем тексты Стен
    const elBottomWalls = document.getElementById('bottomPlayerWalls');
    const elTopWalls = document.getElementById('topPlayerWalls');

    if (elBottomWalls) elBottomWalls.textContent = bottomPlayer.wallsLeft;
    if (elTopWalls) elTopWalls.textContent = topPlayer.wallsLeft;

    const elBottomName = document.getElementById('bottomPlayerName');
    const elTopName = document.getElementById('topPlayerName');
    const elBottomAvatar = document.getElementById('bottomPlayerAvatar');
    const elTopAvatar = document.getElementById('topPlayerAvatar');

    const profiles = state.playerProfiles || this.state.playerProfiles;
    const bottomProfile = profiles ? profiles[bottomIdx] : null;
    const topProfile = profiles ? profiles[topIdx] : null;

    if (elBottomName) {
      if (bottomProfile) {
        let text = bottomProfile.name;
        if (bottomProfile.rating) text += ` (${bottomProfile.rating})`;
        elBottomName.textContent = text;
      } else if (state.gameId && state.gameId.startsWith('local_')) {
        elBottomName.textContent = (this.myPlayerIndex === -1) ? UI.translate('pname_white') : UI.translate('pname_you');
      }
    }

    if (elTopName) {
      if (topProfile) {
        let text = topProfile.name;
        if (topProfile.rating) text += ` (${topProfile.rating})`;
        elTopName.textContent = text;
      } else if (state.gameId && state.gameId.startsWith('local_')) {
        elTopName.textContent = (this.myPlayerIndex === -1) ? UI.translate('pname_black') : UI.translate('pname_opponent');
      }
    }

    // Обновляем аватары
    if (elBottomAvatar) {
      if (bottomProfile) elBottomAvatar.src = bottomProfile.avatar;
      else elBottomAvatar.src = `https://ui-avatars.com/api/?name=${bottomIdx === 0 ? 'W' : 'B'}&background=333&color=fff`;
    }
    if (elTopAvatar) {
      if (topProfile) elTopAvatar.src = topProfile.avatar;
      else elTopAvatar.src = `https://ui-avatars.com/api/?name=${topIdx === 0 ? 'W' : 'B'}&background=333&color=fff`;
    }

    // 4. Подсветка активного хода (CSS класс .active-turn)
    const bottomBar = document.getElementById('bottomPlayerBar');
    const topBar = document.getElementById('topPlayerBar');

    // Сбрасываем классы
    bottomBar.classList.remove('active-turn');
    topBar.classList.remove('active-turn');

    if (state.currentPlayer === bottomIdx) {
      bottomBar.classList.add('active-turn');
    } else {
      topBar.classList.add('active-turn');
    }

    // 5. Обновляем визуальный инвентарь стен
    this.renderWallInventory(state);
  },

  /**
   * Рендерит визуальные стенки в инвентарях игроков.
   */
  renderWallInventory(state) {
    const bottomInv = document.getElementById('bottomWallInventory');
    const topInv = document.getElementById('topWallInventory');

    if (!bottomInv || !topInv) return;
    if (!state) state = this.state;

    const bottomIdx = (this.myPlayerIndex === 1) ? 1 : 0;
    const topIdx = 1 - bottomIdx;

    // Определяем, чей сейчас ход
    const localPlay = (this.myPlayerIndex === -1);

    // Генерируем стенки для обоих игроков
    const inventories = [
      { el: bottomInv, playerIdx: bottomIdx },
      { el: topInv, playerIdx: topIdx }
    ];

    inventories.forEach(({ el, playerIdx }) => {
      // Логика интерактивности:
      // 1. Сейчас должен быть ход этого игрока
      // 2. ИГРА НЕ окончена
      // 3. Либо это локальная игра (можно за всех), либо это "мой" игрок (онлайн)
      const isCurrentPlayerTurn = (state.currentPlayer === playerIdx);
      const isMyPlayer = (this.myPlayerIndex === playerIdx);
      const interactive = isCurrentPlayerTurn && (localPlay || isMyPlayer) && !this.isGameOver && !this.isInputBlocked;

      const wallsLeft = state.players[playerIdx].wallsLeft;
      el.innerHTML = '';

      for (let w = 0; w < 10; w++) {
        const piece = document.createElement('div');
        piece.className = 'wall-piece' + (w >= wallsLeft ? ' used' : '');
        piece.dataset.wallIndex = w;

        // Интерактивность
        if (w < wallsLeft && interactive) {
          piece.classList.add('interactive');
          // Используем addEventListener для лучшей совместимости с touch
          piece.addEventListener('pointerdown', (e) => {
            if (this.viewHistoryIndex !== -1) {
              this.setHistoryView(-1);
              return;
            }
            this.startWallDragFromInventory(e);
          });
        }

        el.appendChild(piece);
      }
    });
  },

  /** Draw a touch-only 120 CSS px lens with 1.3x magnification on the board. */
  drawWallMagnifier() {
    const drag = this.state.drag;
    if (!drag || drag.type !== 'wall' || !drag.touch ||
        UI.wallMagnifierEnabled !== true || !this.canPlayTurn()) return;
    const rect = this.canvas.getBoundingClientRect();
    const size = this.CONFIG.cellSize * this.CONFIG.gridCount;
    if (!rect.width || !rect.height || drag.x < 0 || drag.y < 0 || drag.x > size || drag.y > size) return;
    const scale = size / rect.width;
    const radius = Math.min(60, rect.width * 0.2) * scale;
    const margin = 4 * scale;
    const dx = radius + 44 * scale, dy = radius + 18 * scale;
    const candidates = [[dx, -dy], [-dx, -dy], [dx, dy], [-dx, dy]];
    const fits = ([x, y]) => x - radius >= margin && y - radius >= margin &&
      x + radius <= size - margin && y + radius <= size - margin;
    const positions = candidates.map(([x, y]) => [drag.x + x, drag.y + y]);
    const clamp = value => Math.max(radius + margin, Math.min(size - radius - margin, value));
    // Near an edge, keep the complete lens on the board and away from the finger.
    const [x, y] = positions.find(fits) || positions.map(([cx, cy]) => [clamp(cx), clamp(cy)])
      .sort((a, b) => Math.hypot(b[0] - drag.x, b[1] - drag.y) - Math.hypot(a[0] - drag.x, a[1] - drag.y))[0];
    const backingScale = this.canvas.width / size;
    const diameter = radius * 2;
    const pixels = Math.max(1, Math.round(diameter / scale * (window.devicePixelRatio || 1)));
    const buffer = this.wallMagnifierCanvas || (this.wallMagnifierCanvas = document.createElement('canvas'));
    if (buffer.width !== pixels || buffer.height !== pixels) buffer.width = buffer.height = pixels;
    const bufferCtx = buffer.getContext('2d');
    bufferCtx.clearRect(0, 0, pixels, pixels);
    bufferCtx.fillStyle = this.boardTheme().board;
    bufferCtx.fillRect(0, 0, pixels, pixels);
    const crop = diameter * backingScale / 1.3;
    // Copy before painting the lens and floating wall, so neither is magnified recursively.
    bufferCtx.drawImage(this.canvas, drag.x * backingScale - crop / 2,
      drag.y * backingScale - crop / 2, crop, crop, 0, 0, pixels, pixels);
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.clip();
    this.ctx.drawImage(buffer, x - radius, y - radius, diameter, diameter);
    this.ctx.restore();
    this.ctx.save();
    this.ctx.strokeStyle = this.boardTheme().wall;
    this.ctx.lineWidth = 2 * scale;
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.stroke();
    this.ctx.restore();
  },

  /** Start a wall drag from the player's inventory. */
  startWallDragFromInventory(e) {
    if (this.state.drag?.touch) return;
    if (this.isInputBlocked || this.isGameOver) return;
    // Защита: нельзя брать стену, если сейчас не наш ход (в онлайн или против бота)
    if (this.myPlayerIndex !== -1 && this.state.currentPlayer !== this.myPlayerIndex) return;
    if (this.state.players[this.state.currentPlayer].wallsLeft <= 0) return;

    // ВАЖНО: останавливаем всплытие, чтобы не сработал клик по канвасу под инвентарем (если есть)
    e.stopPropagation();

    const rect = this.canvas.getBoundingClientRect();
    const logicalSize = this.CONFIG.cellSize * this.CONFIG.gridCount;
    const scaleX = logicalSize / rect.width;
    const scaleY = logicalSize / rect.height;

    // Стенки в инвентаре горизонтальные, но при перетаскивании можно будет повернуть
    this.state.drag = {
      type: 'wall',
      touch: e.pointerType === 'touch',
      pointerId: e.pointerId,
      isVertical: false, // Начинаем с горизонтальной
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };

    this.canvas.style.cursor = 'grabbing';
    this.state.hoverWall = null;
    this.draw();
  },

  /**
   * Инициализирует перетаскивание стены.
   * @param {boolean} vertical Определяет, вертикальная ли стена.
   * @param {PointerEvent} e Событие указателя.
   */
  startWallDrag(vertical, e) {
    if (this.state.drag?.touch) return;
    if (this.isInputBlocked) return;
    if (this.state.players[this.state.currentPlayer].wallsLeft <= 0) return;
    const rect = this.canvas.getBoundingClientRect();
    const logicalSize = this.CONFIG.cellSize * this.CONFIG.gridCount; // 1080
    const scaleX = logicalSize / rect.width;
    const scaleY = logicalSize / rect.height;

    this.state.drag = {
      type: 'wall',
      touch: e.pointerType === 'touch',
      pointerId: e.pointerId,
      isVertical: vertical,
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
    this.canvas.style.cursor = 'grabbing';
    this.draw();
  },

  // ====================================================================
  // 7. МЕТОДЫ ОБРАБОТКИ СОБЫТИЙ
  // ====================================================================

  /**
   * Устанавливает обработчики событий для взаимодействия с пользователем
   * (мышь, клавиатура).
   */
  initEvents() {
    // === 7.0. Шаблоны стен в сайдбаре ===
    const wallTemplateV = document.getElementById('wallTemplateV');
    const wallTemplateH = document.getElementById('wallTemplateH');

    if (wallTemplateV) {
      wallTemplateV.addEventListener('pointerdown', (e) => {
        if (this.isReplayMode) return; // Block during replay
        e.preventDefault();
        this.startWallDrag(true, e); // isVertical = true
      });
    }

    if (wallTemplateH) {
      wallTemplateH.addEventListener('pointerdown', (e) => {
        if (this.isReplayMode) return; // Block during replay
        e.preventDefault();
        this.startWallDrag(false, e); // isVertical = false
      });
    }

    // === 7.1. Начало перетаскивания (pointerdown) ===
    this.canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      // [Replay Mode] Block all game interactions during replay
      if (this.isReplayMode) {
        return;
      }

      // [Advanced UX] Если мы в режиме просмотра истории — клик выбрасывает нас в игру
      if (this.viewHistoryIndex !== -1) {
        this.setHistoryView(-1);
        this.ignoreNextClick = true; // Flag to skip the subsequent 'click' event
        // Поглощаем событие, чтобы этот клик не стал сразу ходом в реальной игре
        e.stopImmediatePropagation();
        e.preventDefault();
        return;
      }

      if (!this.canPlayTurn()) return;

      // На мобильных устройствах сразу убираем призраков при нажатии
      if (e.pointerType === 'touch') {
        this.state.hoverWall = null;
      }

      // Если онлайн и сейчас НЕ мой ход — запрещаем трогать
      if (Net.isOnline) {
        const myIdx = Net.myColor === 'white' ? 0 : 1;
        if (this.state.currentPlayer !== myIdx) {
          return;
        }
        // 2. Если пытаемся взять ЧУЖУЮ фишку
        // (Логика определения клика по фишке идет дальше, но мы можем проверить чей сейчас ход)
        // Так как currentPlayer проверен выше, мы точно знаем, что ход наш.
        // Но технически мы можем кликнуть по фишке врага. 
        // Добавьте проверку playerIdx в логике drag, чтобы drag создавался только для playerIdx === myIdx
      }
      // Игнорируем нажатия, если ходит бот или инпут заблокирован
      if (this.isInputBlocked) return;
      if (this.viewHistoryIndex !== -1) return; // Блокировка при просмотре истории
      if (this.state.currentPlayer !== this.myPlayerIndex && this.state.botDifficulty !== 'none') return;
      if (this.state.drag) return; // Игнорируем, если уже что-то перетаскивается

      const rect = this.canvas.getBoundingClientRect();
      const logicalSize = this.CONFIG.cellSize * this.CONFIG.gridCount; // 1080
      const scaleX = logicalSize / rect.width;
      const scaleY = logicalSize / rect.height;

      // Используем clientX/Y для pointer events (они работают и для touch)
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      const player = this.state.players[this.state.currentPlayer];

      // Проверяем, находится ли нажатие в пределах радиуса фишки
      const px = (player.pos.c + 0.5) * this.CONFIG.cellSize;
      const py = (this.transformRow(player.pos.r) + 0.5) * this.CONFIG.cellSize;

      const dist = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
      const hitRadius = this.CONFIG.cellSize * 0.6;

      // Приоритет стене: если наведён валидный призрак стены, фишку не берём
      const isWallHovered = this.state.hoverWall && this.state.hoverWall.isValid;

      if (dist < hitRadius && !isWallHovered) {
        e.preventDefault(); // Предотвращаем только если захватили фишку
        this.state.hoverWall = null; // Убираем призрак при взятии фишки
        this.state.drag = { type: 'pawn', playerIdx: this.state.currentPlayer, x, y };
        this.canvas.style.cursor = 'grabbing';
        this.draw();
      }
    });

    window.addEventListener('keydown', e => {
      // Bot game: Undo (Z / Ctrl+Z). Handled before the generic guards below, because
      // Undo must work exactly while the bot is thinking (isInputBlocked === true).
      if (this.state.gameMode === 'bot' && e.code === 'KeyZ' && !e.shiftKey && !e.altKey && !this.isReplayMode) {
        const ae = document.activeElement;
        const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable);
        const restartOpen = this.isRestartDialogOpen();
        if (!typing && !restartOpen) {
          e.preventDefault();
          this.undoMove();
          return;
        }
      }

      // Bot game (mobile): Escape closes the bottom sheets.
      if (e.key === 'Escape') {
        const screen = document.getElementById('gameScreen');
        if (screen && screen.classList.contains('eval-sheet-open')) {
          this.toggleEvalSheet(false);
          e.preventDefault();
          return;
        }
        if (screen && screen.classList.contains('moves-sheet-open')) {
          this.toggleMovesSheet(false);
          e.preventDefault();
          return;
        }
      }

      // Exit history mode on Escape
      if (e.key === 'Escape' && this.viewHistoryIndex !== -1) {
        this.setHistoryView(-1);
        return;
      }

      // Post-game review: arrow keys to navigate moves
      if (this.isGameOver && this.postGameReview) {
        if (e.key === 'ArrowLeft') {
          if (this.viewHistoryIndex > 0) {
            this.setHistoryView(this.viewHistoryIndex - 1);
          } else if (this.viewHistoryIndex === 0) {
            this.setHistoryView(-2);
          } else if (this.viewHistoryIndex === -1 && this.state.history.length > 0) {
            this.setHistoryView(this.state.history.length - 1);
          }
          return;
        }
        if (e.key === 'ArrowRight') {
          if (this.viewHistoryIndex === -2) {
            this.setHistoryView(0);
          } else if (this.viewHistoryIndex < this.state.history.length - 1) {
            this.setHistoryView(this.viewHistoryIndex + 1);
          } else if (this.viewHistoryIndex === this.state.history.length - 1) {
            this.setHistoryView(-1);
          }
          return;
        }
        if (e.key === 'Escape') {
          this.goToMainMenu();
          return;
        }
      }

      if (this.isInputBlocked || this.viewHistoryIndex !== -1) return;
      if (this.isGameOver) return;
      // Toggle Debug Mode: Shift + D
      if (e.shiftKey && e.code === 'KeyD') {
        this.debugControl = !this.debugControl;
        this.draw();
      }

      // Игнорируем нажатия, если инпут заблокирован
      if (this.isInputBlocked) return;

      // Escape: Отмена перетаскивания
      if (e.key === 'Escape' && this.state.drag) {
        this.state.drag = null;
        this.canvas.style.cursor = 'default';
        this.draw();
      }

      // Rotate wall: R key
      if (e.code === 'KeyR' && this.state.drag && this.state.drag.type === 'wall') {
        this.state.drag.isVertical = !this.state.drag.isVertical;
        this.draw();
      }

      // H/V keys: Взять стену прямо под курсор
      if (e.key === 'h' || e.key === 'H' || e.key === 'v' || e.key === 'V') {
        if (this.isReplayMode) return;
        const p = this.state.players[this.state.currentPlayer];
        if (p.wallsLeft <= 0) return;

        if (Net.isOnline) {
          const myIdx = Net.myColor === 'white' ? 0 : 1;
          if (this.state.currentPlayer !== myIdx) return;
        }

        const isVertical = (e.key === 'v' || e.key === 'V');
        const rect = this.canvas.getBoundingClientRect();
        const cursorX = window.lastPointerX ?? (rect.width / 2);
        const cursorY = window.lastPointerY ?? (rect.height / 2);

        this.state.drag = {
          type: 'wall',
          isVertical,
          x: cursorX,
          y: cursorY
        };

        this.canvas.style.cursor = 'grabbing';
        this.draw();
      }
    });

    // === 7.2. Перемещение (pointermove) ===
    window.addEventListener('pointermove', e => {
      if (this.state.drag?.touch && this.state.drag.pointerId !== e.pointerId) return;
      const rect = this.canvas.getBoundingClientRect();
      const logicalSize = this.CONFIG.cellSize * this.CONFIG.gridCount;
      const scaleX = logicalSize / rect.width;
      const scaleY = logicalSize / rect.height;

      // Store raw client coords if needed, but for logic use scaled
      window.lastPointerX = (e.clientX - rect.left) * scaleX;
      window.lastPointerY = (e.clientY - rect.top) * scaleY;

      if (!this.state.drag) {
        // Призраки стен показываем только для мыши/пера. На тач-устройствах они мешают.
        if (e.pointerType !== 'touch') {
          this.updateHoverWall(window.lastPointerX, window.lastPointerY);
        } else {
          this.state.hoverWall = null;
        }
      } else {
        this.state.drag.x = (e.clientX - rect.left) * scaleX;
        this.state.drag.y = (e.clientY - rect.top) * scaleY;
        this.state.hoverWall = null; // Убираем призрак при перетаскивании
        this.wasDragging = true;
      }
      this.draw();
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.state.hoverWall = null;
      this.draw();
    });

    this.canvas.addEventListener('click', e => {
      // Skip click if it was used just to exit history mode
      if (this.ignoreNextClick) {
        this.ignoreNextClick = false;
        return;
      }

      // Если только что отпустили drag — игнорируем click
      if (this.wasDragging) {
        this.wasDragging = false;
        return;
      }
      if (e.button !== 0 || !this.canPlayTurn()) return;
      // Клик работает только если мы НЕ перетаскивали (drag был null)
      if (this.isInputBlocked) return;
      if (this.isReplayMode) return;
      if (this.state.drag) return;
      const rect = this.canvas.getBoundingClientRect();
      const logicalSize = this.CONFIG.cellSize * this.CONFIG.gridCount;
      const target = this.getPawnMoveAt((e.clientX - rect.left) * logicalSize / rect.width,
        (e.clientY - rect.top) * logicalSize / rect.height);
      if (target) {
        this.playPawnMove(target.r, target.c);
        return;
      }
      if (!this.state.hoverWall || !this.state.hoverWall.isValid) return;

      const { r, c, isVertical } = this.state.hoverWall;
      const move = { type: 'wall', r, c, isVertical };

      if (Net.isOnline) {
        Net.sendMove(move);
      } else {
        if (this.placeWall(r, c, isVertical)) {
          this.addToHistory(move);
          this.nextTurn();
        }
      }
      this.state.hoverWall = null;
      this.draw();
    });

    window.addEventListener('pointercancel', e => {
      if (!this.state.drag || (this.state.drag.touch && this.state.drag.pointerId !== e.pointerId)) return;
      this.state.drag = null;
      this.state.hoverWall = null;
      this.canvas.style.cursor = 'default';
      this.draw();
    });

    // === 7.3. Окончание перетаскивания (pointerup) ===
    window.addEventListener('pointerup', e => {
      if (!this.state.drag) return;
      if (this.state.drag.touch && this.state.drag.pointerId !== e.pointerId) return;
      if (this.isReplayMode) return;

      const rect = this.canvas.getBoundingClientRect();
      const logicalSize = this.CONFIG.cellSize * this.CONFIG.gridCount;
      const scaleX = logicalSize / rect.width;
      const scaleY = logicalSize / rect.height;

      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      let potentialMove = null;

      if (this.state.drag.type === 'pawn') {
        const target = this.getCellFromCoords(x, y);
        if (target) {
          potentialMove = { type: 'pawn', r: target.r, c: target.c };
        }
      } else if (this.state.drag.type === 'wall') {
        const slot = this.getNearestSlot(x, y);
        if (slot) {
          potentialMove = { type: 'wall', r: slot.r, c: slot.c, isVertical: this.state.drag.isVertical };
        }
      }

      if (potentialMove && this.canPlayTurn()) {
        if (potentialMove.type === 'pawn') {
          if (!this.playPawnMove(potentialMove.r, potentialMove.c)) UI.AudioManager.play('error');
        } else if (Net.isOnline) {
          Net.sendMove(potentialMove);
        } else {
          // ЛОКАЛЬНАЯ ИГРА: Восстановленная логика
          const playerIdx = this.state.currentPlayer;

          if (potentialMove.type === 'wall') {
            const { r: wr, c: wc, isVertical } = potentialMove;
            // Проверяем, что есть стены и размещение прошло успешно
            if (this.state.players[playerIdx].wallsLeft > 0 &&
              this.placeWall(wr, wc, isVertical)) {
              this.addToHistory(potentialMove);
              this.nextTurn();
            } else {
              // ...
            }
          }
        }
      } else {
        // Local play fail sound
        UI.AudioManager.play('error');
      }

      this.state.drag = null;
      this.canvas.style.cursor = 'default';
      this.draw();
    });

    // === 7.9. Элементы управления игры против бота (eval / undo / restart) ===
    this.initBotControls();
  },

  surrender() {
    const loserIdx = (this.myPlayerIndex !== -1) ? this.myPlayerIndex : this.state.currentPlayer;
    const winnerIdx = 1 - loserIdx;

    this.stopTimer();
    this.handleGameOver(winnerIdx, 'surrender');
  },

  // ====================================================================
  // 8. ИГРА ПРОТИВ БОТА: EVAL BAR / UNDO / RESTART
  // ====================================================================

  /** Открыт ли сейчас диалог подтверждения Restart. */
  isRestartDialogOpen() {
    const m = document.getElementById('restartModal');
    return !!m && !m.classList.contains('hidden');
  },

  // ---------- Eval bar ----------

  loadEvalPrefs() {
    try {
      this.evalOn = localStorage.getItem('quoridor_eval_on') === '1';
      const d = parseInt(localStorage.getItem('quoridor_eval_depth'), 10);
      this.evalDepth = (d === 4 || d === 6 || d === 8) ? d : EVAL_DEPTH_DEFAULT;
    } catch (e) {
      this.evalOn = false;
      this.evalDepth = EVAL_DEPTH_DEFAULT;
    }
  },

  saveEvalPrefs() {
    try {
      localStorage.setItem('quoridor_eval_on', this.evalOn ? '1' : '0');
      localStorage.setItem('quoridor_eval_depth', String(this.evalDepth));
    } catch (e) { /* ignore */ }
  },

  enterBotMode() {
    this.loadEvalPrefs();
    const screen = document.getElementById('gameScreen');
    if (screen) screen.classList.add('bot-mode');
    this.gameEvals = [];
    this.currentEval = null;
    this.evalPending = false;
    this.evalToken++;
    this.applyEvalVisibility();
    if (this.evalOn) this.ensureEvalWorker();
    this.refreshBotControls();
  },

  exitBotMode() {
    const screen = document.getElementById('gameScreen');
    if (screen) screen.classList.remove('bot-mode', 'eval-on', 'eval-sheet-open', 'moves-sheet-open');
    this.terminateEvalWorker();
    this.gameEvals = [];
    this.currentEval = null;
    this.evalPending = false;
    this.evalToken++;
  },

  setEvalOn(on) {
    this.evalOn = !!on;
    this.saveEvalPrefs();
    if (!this.evalOn) {
      this.evalToken++; // отменяем незавершённый расчёт
      this.evalPending = false;
      this.terminateEvalWorker();
    } else {
      this.ensureEvalWorker();
    }
    this.applyEvalVisibility();
    if (this.evalOn) this.requestEval();
  },

  setEvalDepth(depth) {
    const d = parseInt(depth, 10);
    if (d !== 4 && d !== 6 && d !== 8) return;
    this.evalDepth = d;
    this.saveEvalPrefs();
    // Оценки другой глубины несопоставимы — сбрасываем кэш.
    this.gameEvals = [];
    this.applyEvalVisibility();
    if (this.evalOn) this.requestEval();
  },

  applyEvalVisibility() {
    const screen = document.getElementById('gameScreen');
    if (screen) screen.classList.toggle('eval-on', !!this.evalOn);

    const sw = document.getElementById('evalSwitch');
    if (sw) sw.setAttribute('aria-checked', this.evalOn ? 'true' : 'false');

    const depth = document.getElementById('evalDepth');
    if (depth) depth.classList.toggle('disabled', !this.evalOn);

    document.querySelectorAll('.eval-depth-btn').forEach(b => {
      const on = parseInt(b.dataset.depth, 10) === this.evalDepth;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });

    this.updateMobileEvalButton();
    this.syncEvalBarGeometry();
  },

  updateMobileEvalButton() {
    const btn = document.getElementById('mobileEvalBtn');
    const label = document.getElementById('mobileEvalLabel');
    if (btn) {
      btn.setAttribute('aria-checked', this.evalOn ? 'true' : 'false');
      btn.classList.toggle('eval-on', !!this.evalOn);
    }
    if (label && typeof UI !== 'undefined') {
      if (!this.evalOn) {
        label.textContent = UI.translate('eval_off_short');
      } else {
        const key = this.evalDepth === 4 ? 'eval_depth_fast'
          : this.evalDepth === 8 ? 'eval_depth_deep' : 'eval_depth_normal';
        label.textContent = UI.translate('eval_label_prefix') + UI.translate(key);
      }
    }
  },

  initBotControls() {
    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el && !el._botBound) { el._botBound = true; el.addEventListener('click', fn); }
    };

    bind('evalSwitch', () => this.setEvalOn(!this.evalOn));
    bind('undoBtn', () => this.undoMove());
    bind('restartBtn', () => this.openRestartDialog());
    bind('mobileUndoBtn', () => this.undoMove());
    bind('mobileRestartBtn', () => this.openRestartDialog());
    bind('mobileMovesBtn', () => this.toggleMovesSheet());
    bind('menuBtn', () => this.goToMainMenu());
    bind('mobileMenuBtn', () => this.goToMainMenu());

    document.querySelectorAll('.eval-depth-btn').forEach(b => {
      if (b._botBound) return;
      b._botBound = true;
      b.addEventListener('click', () => this.setEvalDepth(b.dataset.depth));
    });

    // Радиогруппа глубины: навигация стрелками.
    const depthGroup = document.getElementById('evalDepth');
    if (depthGroup && !depthGroup._botBound) {
      depthGroup._botBound = true;
      depthGroup.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const opts = [4, 6, 8];
        const i = opts.indexOf(this.evalDepth);
        const next = e.key === 'ArrowRight'
          ? opts[(i + 1) % opts.length]
          : opts[(i + opts.length - 1) % opts.length];
        e.preventDefault();
        this.setEvalDepth(next);
        const btn = document.querySelector('.eval-depth-btn[data-depth="' + next + '"]');
        if (btn) btn.focus();
      });
    }

    // Мобильное: кнопка Eval открывает нижнюю панель.
    bind('mobileEvalBtn', () => this.toggleEvalSheet());

    // Мобильное: тап по затемнению закрывает нижние панели (Eval/Moves).
    bind('sheetBackdrop', () => {
      this.toggleEvalSheet(false);
      this.toggleMovesSheet(false);
    });

    // Диалог Restart.
    const modal = document.getElementById('restartModal');
    if (modal && !modal._botBound) {
      modal._botBound = true;
      bind('restartCancel', () => this.closeRestartDialog(false));
      bind('restartConfirm', () => this.closeRestartDialog(true));
      modal.addEventListener('click', (e) => {
        if (e.target === modal) this.closeRestartDialog(false);
      });
      modal.addEventListener('keydown', (e) => {
        if (!this.isRestartDialogOpen()) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          this.closeRestartDialog(false);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          this.closeRestartDialog(true);
        } else if (e.key === 'Tab') {
          const f = ['restartCancel', 'restartConfirm']
            .map(id => document.getElementById(id)).filter(Boolean);
          if (f.length) {
            e.preventDefault();
            const i = f.indexOf(document.activeElement);
            const next = e.shiftKey
              ? (i <= 0 ? f.length - 1 : i - 1)
              : (i === f.length - 1 ? 0 : i + 1);
            f[next].focus();
          }
        }
      });
    }

    window.addEventListener('resize', () => this.syncEvalBarGeometry());
  },

  openRestartDialog() {
    if (this.state.gameMode !== 'bot') return;
    // Нет ходов или партия уже окончена — подтверждение не нужно.
    if (this.isGameOver || !this.state.history || this.state.history.length === 0) {
      this.restartBotGame();
      return;
    }
    this.toggleEvalSheet(false);
    this.toggleMovesSheet(false);
    const modal = document.getElementById('restartModal');
    if (!modal) { this.restartBotGame(); return; }
    this.restartReturnFocus = document.activeElement;
    modal.classList.remove('hidden');
    const cancel = document.getElementById('restartCancel');
    if (cancel) cancel.focus();
  },

  closeRestartDialog(confirmed) {
    const modal = document.getElementById('restartModal');
    if (modal) modal.classList.add('hidden');
    if (confirmed) this.restartBotGame();
    const back = this.restartReturnFocus;
    this.restartReturnFocus = null;
    if (back && typeof back.focus === 'function') {
      try { back.focus(); } catch (e) { /* ignore */ }
    }
  },

  restartBotGame() {
    if (this.state.gameMode !== 'bot') return;
    this.trackAbandonment('restart');
    const diff = this.state.botDifficulty;
    if (typeof AI !== 'undefined') {
      AI.cancelSearch();
      AI.newGame(diff, true);
    }
    this.evalToken++;
    this.evalPending = false;
    this.gameEvals = [];
    this.currentEval = null;
    this.isInputBlocked = false;

    // reset() сохраняет gameMode/botDifficulty, заново ставит часы к initialTime.
    this.reset();
    this.startTimer();
    this.saveLocalSession();
    trackEvent('game-started', { mode: 'bot', difficulty: diff, gameId: this.analyticsGameId });
    this.draw();
    this.updateTimerDisplay();
    this.updateTurnDisplay();
    this.refreshBotControls();

    if (this.myPlayerIndex === 1) {
      setTimeout(() => AI.makeMove(this.state.botDifficulty), 50);
    } else {
      this.requestEval();
    }
  },

  undoMove() {
    if (this.state.gameMode !== 'bot') return;
    if (this.isGameOver) return;

    const remove = GameUndo.undoPlies(
      this.state.history, this.state.currentPlayer, this.myPlayerIndex, this.isGameOver
    );
    if (remove <= 0) return;

    // Отменяем поиск бота и обнуляем его память (личность сохраняется).
    if (typeof AI !== 'undefined') {
      AI.cancelSearch();
      AI.newGame(this.state.botDifficulty, true);
    }
    this.isInputBlocked = false;
    this.evalToken++;
    this.evalPending = false;

    const keep = this.state.history.length - remove;
    const rebuilt = GameUndo.stateFromHistory(this.state.history, keep);

    this.state.hWalls = rebuilt.hWalls.map(row => row.slice());
    this.state.vWalls = rebuilt.vWalls.map(row => row.slice());
    this.state.players = rebuilt.players.map(p => ({
      color: p.color, pos: { r: p.pos.r, c: p.pos.c }, wallsLeft: p.wallsLeft
    }));
    this.state.currentPlayer = rebuilt.currentPlayer;
    this.state.history = this.state.history.slice(0, keep);
    this.state.drag = null;
    this.state.hoverWall = null;
    this.viewHistoryIndex = -1;

    this._initialSnapshot = Shared.cloneState({
      hWalls: this.state.hWalls,
      vWalls: this.state.vWalls,
      players: this.state.players,
      currentPlayer: this.state.currentPlayer
    });

    // Кэш оценок обрезаем до новой позиции (индекс = число полуходов).
    this.gameEvals = this.gameEvals.slice(0, keep + 1);
    this.currentEval = this.gameEvals[keep] || null;

    if (typeof UI !== 'undefined' && UI.renderHistory) UI.renderHistory(this.state.history, -1);
    this.updateTurnDisplay();
    this.startTimer();
    this.saveLocalSession();
    this.draw();
    this.refreshBotControls();
    this.requestEval();
  },

  ensureEvalWorker() {
    if (this.evalWorker) return;
    try {
      this.evalWorker = new Worker('/js/game-eval-worker.js?v=1.0.0');
      this.evalWorker.onmessage = (e) => {
        const d = e.data;
        if (!d || d.type !== 'result') return;
        if (d.token !== this.evalToken) return; // устаревшая позиция
        this.evalPending = false;
        this.gameEvals[this._evalRequestPly] = d.eval;
        this.currentEval = d.eval;
        this.renderEval();
      };
      this.evalWorker.onerror = () => {
        this.terminateEvalWorker();
      };
    } catch (e) {
      this.evalWorker = null;
    }
  },

  terminateEvalWorker() {
    if (this.evalWorker) {
      try { this.evalWorker.terminate(); } catch (e) { /* ignore */ }
      this.evalWorker = null;
    }
  },

  requestEval() {
    if (this.state.gameMode !== 'bot' || !this.evalOn || this.isGameOver) return;
    // Обрезаем кэш до текущей позиции, чтобы не переиспользовать оценки отменённых ветвей.
    this.gameEvals = this.gameEvals.slice(0, this.state.history.length + 1);

    const snapshot = Shared.cloneState({
      hWalls: this.state.hWalls,
      vWalls: this.state.vWalls,
      players: this.state.players,
      currentPlayer: this.state.currentPlayer
    });

    const go = (typeof Shared.isGameOver === 'function') ? Shared.isGameOver(snapshot) : null;
    if (go && go.over) { this.applyTerminalEval(go.winner, 'goal'); return; }

    this.ensureEvalWorker();
    if (!this.evalWorker) return;

    const token = ++this.evalToken;
    this._evalRequestPly = this.state.history.length;
    this.evalPending = true;
    this.renderEval();
    this.evalWorker.postMessage({
      type: 'eval',
      token: token,
      depth: this.evalDepth,
      nodes: EVAL_DEFAULT_NODES,
      snapshot: snapshot,
      terminal: false
    });
  },

  applyTerminalEval(winnerIdx, reason) {
    // Знак — относительно Белых (игрок 0), как в остальном eval-модуле.
    if (reason === 'draw' || winnerIdx === -1 || winnerIdx === null || winnerIdx === undefined) {
      this.currentEval = { s: 0, mate: false, term: true, draw: true, truncated: false };
    } else {
      this.currentEval = {
        s: winnerIdx === 0 ? EVAL_WIN : -EVAL_WIN,
        mate: true, term: true, draw: false, truncated: false
      };
    }
    this.evalPending = false;
    this.renderEval();
  },

  syncEvalBarGeometry() {
    const rail = document.getElementById('evalBarRail');
    const board = document.getElementById('game-container');
    const bar = document.getElementById('evalBar');
    if (!rail || !board || !bar) return;
    const apply = () => {
      const rr = rail.getBoundingClientRect();
      const br = board.getBoundingClientRect();
      if (!rr.height) return;
      bar.style.top = Math.max(0, br.top - rr.top) + 'px';
      bar.style.height = br.height + 'px';
    };
    apply();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
  },

  renderEval() {
    const bottomIdx = (this.myPlayerIndex === 1) ? 1 : 0;
    const ev = this.currentEval;

    const bottomColor = bottomIdx === 0 ? 'white' : 'black';
    const topColor = bottomIdx === 0 ? 'black' : 'white';

    let frac = 0.5;
    let text = '';
    let aria = 'Evaluation: even';
    let bottomLeading = true;

    if (ev) {
      frac = evalBarHeight(ev, bottomIdx);
      text = this.evalPending ? '' : evalBarText(ev, bottomIdx);
      aria = evalBarAria(ev);
      const sRel = bottomIdx === 1 ? -ev.s : ev.s;
      bottomLeading = sRel >= 0;
    }

    const bar = document.getElementById('evalBar');
    const fill = document.getElementById('evalFill');
    const num = document.getElementById('evalNum');
    const hBar = document.getElementById('evalBarH');
    const hFill = document.getElementById('evalHFill');
    const hNum = document.getElementById('evalHNum');

    if (bar) {
      bar.classList.toggle('top-white', topColor === 'white');
      bar.classList.toggle('top-black', topColor === 'black');
      bar.setAttribute('aria-label', aria);
    }
    if (fill) {
      fill.classList.toggle('fill-white', bottomColor === 'white');
      fill.classList.toggle('fill-black', bottomColor === 'black');
      fill.style.height = (frac * 100).toFixed(2) + '%';
    }
    if (num) {
      num.textContent = text;
      num.classList.toggle('at-bottom', bottomLeading);
      num.classList.toggle('at-top', !bottomLeading);
    }
    if (hBar) hBar.setAttribute('aria-label', aria);
    if (hFill) {
      hFill.classList.toggle('fill-white', bottomColor === 'white');
      hFill.classList.toggle('fill-black', bottomColor === 'black');
      hFill.style.width = (frac * 100).toFixed(2) + '%';
    }
    if (hNum) {
      hNum.textContent = text;
      hNum.classList.toggle('at-left', bottomLeading);
      hNum.classList.toggle('at-right', !bottomLeading);
    }

    this.renderEvalLabel();
  },

  renderEvalLabel() {
    const el = document.getElementById('evalLabel');
    if (!el || typeof UI === 'undefined') return;
    if (!this.evalOn) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    if (this.evalPending || !this.currentEval) {
      el.textContent = UI.translate('eval_analyzing');
      return;
    }
    const d = describeEval(this.currentEval);
    el.textContent = UI.translate(d.key).replace('{n}', d.n.toFixed(d.fixed));
  },

  refreshBotControls() {
    if (typeof GameUndo === 'undefined') return;
    const remove = (this.state.gameMode === 'bot')
      ? GameUndo.undoPlies(this.state.history, this.state.currentPlayer, this.myPlayerIndex, this.isGameOver)
      : 0;
    const enabled = remove > 0;
    ['undoBtn', 'mobileUndoBtn'].forEach(id => {
      const b = document.getElementById(id);
      if (!b) return;
      b.disabled = !enabled;
      b.setAttribute('aria-disabled', enabled ? 'false' : 'true');
    });
    this.renderEval();
  },

  toggleEvalSheet(force) {
    const screen = document.getElementById('gameScreen');
    if (!screen) return;
    const open = (force === undefined) ? !screen.classList.contains('eval-sheet-open') : !!force;
    screen.classList.toggle('eval-sheet-open', open);
    if (open) screen.classList.remove('moves-sheet-open');
    const btn = document.getElementById('mobileEvalBtn');
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  },

  toggleMovesSheet(force) {
    const screen = document.getElementById('gameScreen');
    if (!screen) return;
    const open = (force === undefined) ? !screen.classList.contains('moves-sheet-open') : !!force;
    screen.classList.toggle('moves-sheet-open', open);
    if (open) screen.classList.remove('eval-sheet-open');
    const btn = document.getElementById('mobileMovesBtn');
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  },

  clearLocalSession() {
    try { localStorage.removeItem('quoridor_local_session_v2'); } catch (_) { /* Storage may be unavailable. */ }
  },

  /**
   * Партия восстанавливается только при перезагрузке страницы (F5/reload), а не при
   * новом открытии сайта или запуске приложения. Иначе старая локальная партия
   * перехватывает главное меню при каждом визите.
   */
  isPageReload() {
    try {
      const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav) return nav.type === 'reload';
      return !!performance.navigation && performance.navigation.type === 1;
    } catch (_) { return false; }
  },

  saveLocalSession() {
    if (!this.isGameLive || this.isGameOver || this.isReplayMode || !['local', 'bot'].includes(this.state.gameMode)) return;
    try { localStorage.setItem('quoridor_local_session_v2', JSON.stringify({ version: 2, state: this.state, analyticsGameId: this.analyticsGameId,
      myPlayerIndex: this.myPlayerIndex, savedAt: Date.now() })); } catch (_) { /* Storage may be unavailable. */ }
  },

  restoreLocalSession() {
    if (location.pathname !== '/' || location.search || (typeof Net !== 'undefined' && Net.lobbyId)) return false;
    try {
      // Нативное приложение всегда стартует с главного меню: WebView может
      // восстановить страницу без пользовательской перезагрузки.
      if (typeof globalThis.Capacitor !== 'undefined' && globalThis.Capacitor.isNativePlatform && globalThis.Capacitor.isNativePlatform()) {
        this.clearLocalSession();
        return false;
      }
      // Новый визит/запуск приложения: чистим устаревшую сессию и показываем меню.
      if (!this.isPageReload()) { this.clearLocalSession(); return false; }
      const saved = JSON.parse(localStorage.getItem('quoridor_local_session_v2'));
      if (!saved || saved.version !== 2 || !['local', 'bot'].includes(saved.state?.gameMode) ||
          !Array.isArray(saved.state.players) || saved.state.players.length !== 2) { this.clearLocalSession(); return false; }
      this.state = saved.state; this.myPlayerIndex = saved.myPlayerIndex;
      this.analyticsGameId = saved.analyticsGameId || null;
      this._clock = { enabled: false }; this.timerBase = null; this.isReplayMode = false; this.isGameOver = false;
      this.state.timeControl = { mode: 'untimed', base: null, inc: 0 };
      this.viewHistoryIndex = -1; this.isInputBlocked = false;
      if (this.state.gameMode === 'bot') { AI.newGame(this.state.botDifficulty); this.enterBotMode(); }
      UI.showScreen('gameScreen'); this.startTimer(); this.updateTurnDisplay(); this.draw();
      if (UI.renderHistory) UI.renderHistory(this.state.history || [], -1);
      if (this.state.gameMode === 'bot' && this.state.currentPlayer !== this.myPlayerIndex && !document.hidden) AI.makeMove(this.state.botDifficulty);
      return true;
    } catch (_) { this.clearLocalSession(); return false; }
  },

  initTimerVisibilityHandlers() {
    const refresh = () => {
      if (!this.state || this.isGameOver || !this.isGameLive || this.isReplayMode || document.hidden) return;
      if (typeof Net !== 'undefined' && Net.isOnline) { Net.recoverGame?.(); return; }
      if (this.state.gameMode === 'bot' && this.state.currentPlayer !== this.myPlayerIndex) AI.makeMove(this.state.botDifficulty);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.saveLocalSession();
        if (this.state.gameMode === 'bot' && !this.isReplayMode) AI.cancelSearch();
      } else refresh();
    });
    window.addEventListener('pageshow', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('resume', refresh);
  },
};

// ====================================================================
// DEMO BOARD - Декоративная доска для главного меню
// ====================================================================
const DemoBoard = {
  canvas: null,
  ctx: null,
  cellSize: 80,
  // Тема «новой» главной (ТЗ этапа 2 §4.1): значения — в внутренних пикселях canvas,
  // k = внутренняя сторона canvas / 528 (макетная сторона доски в CSS-пикселях).
  theme: null,
  k: 1,
  animationInterval: null,
  moveIndex: 0,
  activeScenario: null,
  botMode: true,
  // Демо играет на главном потоке каждые ~600 мс, поэтому глубина средняя: 4-5 подвисали бы анимацию.
  engines: [null, null],

  scenarios: {
    // Базовая демо-партия (цикл)
    default: [
      { type: 'pawn', player: 0, r: 7, c: 4 },
      { type: 'pawn', player: 1, r: 1, c: 4 },
      { type: 'wall', player: 0, r: 6, c: 2, isVertical: false },
      { type: 'pawn', player: 1, r: 2, c: 4 },
      { type: 'pawn', player: 0, r: 6, c: 4 },
      { type: 'pawn', player: 1, r: 3, c: 4 },
      { type: 'wall', player: 1, r: 5, c: 4, isVertical: true },
      { type: 'pawn', player: 0, r: 6, c: 3 },
      { type: 'pawn', player: 1, r: 4, c: 4 },
      { type: 'pawn', player: 0, r: 5, c: 3 },
      { type: 'pawn', player: 1, r: 4, c: 5 },
      { type: 'wall', player: 0, r: 4, c: 5, isVertical: false },
    ],
    // Сценарий: движение пешки
    move: [
      { type: 'pawn', player: 0, r: 7, c: 4 },
      { type: 'pawn', player: 0, r: 6, c: 4 },
      { type: 'pawn', player: 0, r: 5, c: 4 },
      { type: 'pawn', player: 0, r: 4, c: 4 },
      { type: 'pawn', player: 0, r: 4, c: 3 },
      { type: 'pawn', player: 0, r: 4, c: 2 },
    ],
    // Сценарий: стены
    wall: [
      { type: 'pawn', player: 0, r: 7, c: 4 },
      { type: 'wall', player: 0, r: 4, c: 2, isVertical: false },
      { type: 'pawn', player: 0, r: 6, c: 4 },
      { type: 'wall', player: 0, r: 2, c: 4, isVertical: true },
      { type: 'pawn', player: 0, r: 5, c: 4 },
      { type: 'wall', player: 0, r: 4, c: 6, isVertical: false },
    ],
    // Сценарий: прыжки
    jump: [
      { type: 'pawn', player: 0, r: 5, c: 4 },
      { type: 'pawn', player: 1, r: 4, c: 4 },
      { type: 'pawn', player: 0, r: 3, c: 4 },
      { type: 'pawn', player: 1, r: 3, c: 5 },
      { type: 'pawn', player: 1, r: 2, c: 5 },
    ],
  },

  state: {
    players: [{ pos: { r: 8, c: 4 } }, { pos: { r: 0, c: 4 } }],
    hWalls: [],
    vWalls: []
  },

  init() {
    this.canvas = document.getElementById('demoBoard');
    if (!this.canvas) return;
    // ТЗ 2a: при смене --s (zoom композиции главной) буфер доски пересчитывается,
    // иначе при s > 1 картинка рисуется из старого буфера и выглядит мыльной.
    this.onHomeScale = () => this.resizeBacking();
    document.addEventListener('home-scale-change', this.onHomeScale);
    this.ctx = this.canvas.getContext('2d');
    this.applyDemoTheme();
    this.resizeBacking();
    this.reset();
    // После reset() состояние доски заполнено — можно рисовать из resizeBacking.
    this.ready = true;
    this.draw();
    this.scheduleNext();
  },

  // ТЗ 2a: буфер демо-доски = CSS-размер (528) × dpr × s. Макет рисовался в 2×
  // (канвас 1056 при CSS 528), поэтому dpr ограничен снизу двойкой — при s = 1
  // буфер остаётся прежними 1056 и приёмка «не мыльные стены» не деградирает;
  // сверху тройкой — иначе буфер на 4K-экранах непомерно велик.
  resizeBacking() {
    if (!this.canvas || !this.ctx) return;
    var s = parseFloat(document.documentElement.style.getPropertyValue('--s'));
    if (!isFinite(s) || s < 1) s = 1;
    var dpr = window.devicePixelRatio || 1;
    if (dpr < 2) dpr = 2;
    if (dpr > 3) dpr = 3;
    var px = Math.round(528 * dpr * Math.min(s, 2));
    if (px !== this.canvas.width) {
      this.canvas.width = px;
      this.canvas.height = px;
      // applyDemoTheme пересчитает k = canvas.width / 528 под новый буфер.
      this.applyDemoTheme();
    }
    // До первого reset() рисовать нельзя: state.hWalls/vWalls ещё пустые массивы
    // и drawPlacedWalls падает — исключение обрывало init(), демо-партия не стартовала.
    if (this.ready) this.draw();
  },

  // Тема §4.1: k = canvas.width / 528, шаг сетки 59·k, клетка 56·k, стены/координаты — по таблице.
  applyDemoTheme() {
    var k = this.canvas.width / 528;
    if (!k || !isFinite(k)) k = 1;
    this.k = k;
    this.cellSize = 59 * k;

    // Цвета — из CSS-переменных токенов (не дублируем hex в JS).
    var style = getComputedStyle(document.documentElement);
    var cssVar = function (name, fallback) {
      var v = style.getPropertyValue(name);
      v = v ? v.trim() : '';
      return v || fallback;
    };
    this.theme = {
      cellFill: cssVar('--cell'),
      coordColor: cssVar('--text-faint'),
      accent: cssVar('--accent'),
      pawnWhite: cssVar('--pawn-white'),
      pawnWhiteBorder: cssVar('--pawn-white-border'),
      pawnBlack: cssVar('--pawn-black'),
      pawnBlackBorder: cssVar('--pawn-black-border'),
      fontFamily: cssVar('--font-sans', 'Manrope, sans-serif'),
    };
  },

  scheduleNext() {
    this.animationInterval = setTimeout(() => this.botTurn(), 600);
  },

  botTurn() {
    if (!this.canvas || this.canvas.offsetParent === null) { this.scheduleNext(); return; }
    const state = this.state;
    const idx = state.currentPlayer;
    const goalRow = idx === 0 ? 0 : 8;
    let move;
    if (typeof AiV1 !== 'undefined') {
      // Отдельный движок на каждое место: ключ транспозиционной таблицы не содержит игрока, поэтому
      // один экземпляр на обе стороны позволял бы читать оценки, посчитанные для соперника.
      if (!this.engines[idx]) {
        // A fresh seed per demo game + opening variety: without both, every demo game from the start
        // position is the exact same line (the engine is deterministic).
        this.engines[idx] = AiV1.createEngineV1({
          seed: Math.floor(Math.random() * 0x7fffffff),
          maxDepth: AiV1.DEFAULT_MAX_DEPTH,
          variety: AiV1.VARIETY_DEFAULT,
        });
      }
      const res = this.engines[idx].think(Shared.cloneState(state), {
        player: idx,
        maxDepth: AiV1.DEFAULT_MAX_DEPTH,
      });
      move = res && res.move;
    }
    if (!move) {
      const targets = Shared.getJumpTargets(state, state.players[idx].pos.r, state.players[idx].pos.c);
      if (targets.length > 0) {
        let best = null, bestScore = -Infinity;
        for (const t of targets) {
          const dist = idx === 0 ? t.r : 8 - t.r;
          if (t.r === goalRow) { best = t; break; }
          if ((idx === 0 ? t.r < state.players[idx].pos.r : t.r > state.players[idx].pos.r)) {
            if (-dist > bestScore) { bestScore = -dist; best = t; }
          }
        }
        if (!best && targets.length > 0) best = targets[0];
        move = best ? { type: 'pawn', r: best.r, c: best.c } : null;
      }
    }
    if (!move) { this.scheduleNext(); return; }
    if (move.type === 'pawn') {
      state.players[idx].pos = { r: move.r, c: move.c };
    } else {
      if (move.isVertical) state.vWalls[move.r][move.c] = true;
      else state.hWalls[move.r][move.c] = true;
      state.players[idx].wallsLeft--;
    }
    state.history.push({ playerIdx: idx, move: { ...move } });
    state.currentPlayer = 1 - idx;
    this.draw();
    if (move.type === 'pawn' && move.r === goalRow) {
      setTimeout(() => { this.reset(); this.draw(); this.scheduleNext(); }, 2000);
      return;
    }
    this.scheduleNext();
  },

  startBotMatch() {
    this.botMode = true;
    this.reset();
    this.draw();
    this.scheduleNext();
  },

  reset() {
    this.moveIndex = 0;
    this.engines = [null, null]; // новая демо-партия — новые движки
    this.state.hWalls = Array.from({ length: 8 }, () => Array(8).fill(false));
    this.state.vWalls = Array.from({ length: 8 }, () => Array(8).fill(false));
    this.state.players[0].pos = { r: 8, c: 4 };
    this.state.players[1].pos = { r: 0, c: 4 };
    this.state.players[0].wallsLeft = 10;
    this.state.players[1].wallsLeft = 10;
    this.state.currentPlayer = 0;
    this.state.history = [];
    this.moveIndex = 0;
  },

  startAnimation() {
    if (this.animationInterval) clearInterval(this.animationInterval);
    this.animationInterval = setInterval(() => this.playNextMove(), 500);
  },

  playScenario(name) {
    if (!this.scenarios[name]) return;
    if (this.animationInterval) clearInterval(this.animationInterval);
    this.botMode = false;
    this.activeScenario = name;
    this.reset();
    this.draw();
    setTimeout(() => this.startAnimation(), 400);
  },

  playNextMove() {
    const moves = this.scenarios[this.activeScenario] || this.scenarios.default;
    if (this.moveIndex >= moves.length) {
      if (this.botMode || this.activeScenario === 'default') {
        this.reset();
        this.draw();
      } else {
        clearInterval(this.animationInterval);
        this.startBotMatch();
      }
      return;
    }

    if (!this.state.history) this.state.history = [];

    const move = moves[this.moveIndex];
    if (move.type === 'pawn') {
      this.state.players[move.player].pos = { r: move.r, c: move.c };
    } else if (move.type === 'wall') {
      if (move.isVertical) this.state.vWalls[move.r][move.c] = true;
      else this.state.hWalls[move.r][move.c] = true;
    }

    this.moveIndex++;
    this.draw();
  },

  draw() {
    const size = this.cellSize * 9;
    this.ctx.clearRect(0, 0, size, size);
    this.drawGrid();
    this.drawCoordinates();
    this.drawWalls();
    this.drawPawns();
  },

  drawGrid() {
    var th = this.theme || {};
    BoardRenderer.drawGrid(this.ctx, {
      cellSize: this.cellSize,
      padding: 0,
      // Ровная сетка макета: клетка 56·k, зазор 3·k → 9·56 + 8·3 = 528·k.
      cellVisual: 56 * this.k,
      cellRadius: 4 * this.k,
      cellFill: th.cellFill,
    });
  },

  drawCoordinates() {
    var th = this.theme || {};
    BoardRenderer.drawCoordinates(this.ctx, {
      cellSize: this.cellSize,
      padding: 0,
      fontSize: 10 * this.k,
      coordColor: th.coordColor,
      // Сдвиги макета: цифры left 4·k / top 3·k, буквы right 5·k / bottom 3·k.
      coordInsetLeft: 4 * this.k,
      coordInsetTop: 3 * this.k,
      coordInsetRight: 5 * this.k,
      coordInsetBottom: 3 * this.k,
      fontFamily: th.fontFamily,
    });
  },

  drawWalls() {
    var th = this.theme || {};
    BoardRenderer.drawPlacedWalls(this.ctx, this.state, {
      cellSize: this.cellSize,
      gap: 1.5 * this.k,
      wallThick: 5 * this.k,
      wallRadius: 2 * this.k,
      wallColor: th.accent,
    });
  },

  drawPawns() {
    var th = this.theme || {};
    BoardRenderer.drawPawns(this.ctx, this.state, {
      cellSize: this.cellSize,
      pawnRadius: 20 * this.k,
      pawnStrokeWidth: 2 * this.k,
      pawnFillColors: [th.pawnWhite, th.pawnBlack],
      pawnStrokeColors: [th.pawnWhiteBorder, th.pawnBlackBorder],
    });
  }
};

// Запуск инициализации после загрузки DOM
// Брошенная партия при закрытии/покидании страницы: pagehide срабатывает и на закрытие
// вкладки, и на уход навигацией. visibilitychange сознательно не используется —
// на мобильных сворачивание приложения дало бы ложные срабатывания.
// Событие уходит синхронным sendBeacon-флашем очереди (см. analytics.js).
window.addEventListener('pagehide', function (e) {
  // bfcache: persisted=true означает «страница может вернуться из кеша назад» —
  // партия продолжится, считать её брошенной нельзя.
  if (e && e.persisted) return;
  if (typeof Game.trackAbandonment === 'function') {
    Game.trackAbandonment('tab-close');
  }
  if (typeof Analytics !== 'undefined' && Analytics.flush) {
    Analytics.flush();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  Game.setupCanvas();
  Game.updateTurnDisplay();
  Game.initEvents();
  Game.initTimerVisibilityHandlers();
  Game.restoreLocalSession();
  DemoBoard.init();
});
