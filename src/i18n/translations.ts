import type { Locale } from './types';

export interface Messages {
  meta: {
    title: string;
    description: string;
    languageLabel: string;
  };
  menu: {
    ahoy: string;
    defaultCaptain: string;
    play: string;
    options: string;
    captainsLog: string;
    ranking: string;
    history: string;
    lastVoyage: string;
    sunkIn: string;
    reasonTimeUp: string;
    reasonDestroyed: string;
    waitingSyncOne: string;
    waitingSyncMany: string;
    retryNow: string;
    networkLab: string;
  };
  controls: {
    title: string;
    sailForward: string;
    turnPortStarboard: string;
    bowCannon: string;
    broadsides: string;
    pause: string;
    keySpace: string;
    gamepadMove: string;
    gamepadBow: string;
    gamepadBroadsides: string;
    gamepadPause: string;
    mouseHint: string;
    touchHelm: string;
    touchCannons: string;
    touchHint: string;
    ariaForward: string;
    ariaTurnLeft: string;
    ariaTurnRight: string;
    ariaFireFront: string;
    ariaFireLeft: string;
    ariaFireRight: string;
    helmGroup: string;
    cannonsGroup: string;
    gamepadConnected: string;
  };
  options: {
    title: string;
    language: string;
    sessionTime: string;
    spawnInterval: string;
    seconds: string;
    captainName: string;
    nameHint: string;
    sound: string;
    master: string;
    effects: string;
    ambience: string;
    muteAll: string;
    note: string;
    saved: string;
    save: string;
    back: string;
    errSessionRange: string;
    errSpawnRange: string;
    errNameLength: string;
  };
  game: {
    loadingTitle: string;
    errorTitle: string;
    loadingProgress: string;
    loadingErrorMessage: string;
    tryAgain: string;
    mainMenu: string;
    webglError: string;
    matchStatus: string;
    health: string;
    score: string;
    timeLeft: string;
    pauseGame: string;
    cannons: string;
    weaponLeft: string;
    weaponFront: string;
    weaponRight: string;
    ready: string;
    reloading: string;
    endTimeUp: string;
    endSunk: string;
    pausedTitle: string;
    pauseManual: string;
    pauseFocus: string;
    pauseHidden: string;
    pauseOrientation: string;
    pauseGamepad: string;
    resume: string;
    restart: string;
    confirmLeaveGroup: string;
    confirmLeaveText: string;
    leave: string;
    stay: string;
    announceStart: string;
    announceScore: string;
    announceLowHealth: string;
    announceTimeWarning: string;
    announceEndTimeUp: string;
    announceEndSunk: string;
    announcePaused: string;
    announceResumed: string;
  };
  result: {
    noMatch: string;
    timeUpTitle: string;
    sunkTitle: string;
    timeUpReason: string;
    sunkReason: string;
    score: string;
    timePlayed: string;
    endedBy: string;
    timeUp: string;
    destroyed: string;
    setup: string;
    playAgain: string;
    mainMenu: string;
  };
  records: {
    saved: string;
    syncing: string;
    pending: string;
    failed: string;
    unknown: string;
    retryNow: string;
    errTimeout: string;
    errUnreachable: string;
    errServer: string;
    errUnexpected: string;
  };
  leaderboard: {
    captainsLog: string;
    ranking: string;
    history: string;
    setup: string;
    setupOption: string;
    yours: string;
    loadingRanking: string;
    loadingHistory: string;
    caption: string;
    emptyRanking: string;
    emptyHistory: string;
    colCaptain: string;
    colScore: string;
    colTime: string;
    colDate: string;
    colResult: string;
    colSetup: string;
    timeUp: string;
    sunk: string;
    previous: string;
    next: string;
    pagination: string;
    pageOf: string;
    close: string;
    updating: string;
    tryAgain: string;
    errTimeout: string;
    errUnreachable: string;
    errServer: string;
    errGeneric: string;
  };
  lab: {
    title: string;
    intro: string;
    scenario: string;
    latencySeed: string;
    resetServer: string;
    clearPending: string;
    close: string;
    noticeScenario: string;
    noticeReset: string;
    noticeCleared: string;
    scenarios: {
      success: string;
      empty: string;
      slow: string;
      'out-of-order': string;
      timeout: string;
      'network-error': string;
      'server-error': string;
      'bad-request': string;
      'ranking-fail': string;
      'history-fail': string;
      'timeout-after-save': string;
      'offline-on-submit': string;
    };
  };
}

export const TRANSLATIONS: Record<Locale, Messages> = {
  pt: {
    meta: {
      title: 'Batalha Naval',
      description: 'Batalha Naval — jogo de batalha naval em massinha de modelar, estilo stop-motion.',
      languageLabel: 'Idioma',
    },
    menu: {
      ahoy: 'Ahoy, {name}',
      defaultCaptain: 'Capitão',
      play: 'Jogar',
      options: 'Opções',
      captainsLog: 'Diário de bordo',
      ranking: 'Ranking',
      history: 'Histórico',
      lastVoyage: 'Última viagem:',
      sunkIn: '{score} afundado(s) em {time} · {reason}',
      reasonTimeUp: 'tempo esgotado',
      reasonDestroyed: 'afundado',
      waitingSyncOne: '1 partida aguardando envio',
      waitingSyncMany: '{count} partidas aguardando envio',
      retryNow: 'Tentar agora',
      networkLab: 'Lab de Rede',
    },
    controls: {
      title: 'Controles',
      sailForward: 'Navegar à frente',
      turnPortStarboard: 'Virar à esquerda / direita',
      bowCannon: 'Canhão da proa',
      broadsides: 'Canhões da esquerda / direita',
      pause: 'Pausar',
      keySpace: 'Espaço',
      gamepadMove: 'Analógico / D-Pad: leme e aceleração',
      gamepadBow: 'A / RT: canhão da proa',
      gamepadBroadsides: 'LB / RB: canhões da esquerda / direita',
      gamepadPause: 'Start: pausar',
      mouseHint: 'O mouse só atira: botão esquerdo (proa), do meio (esquerda) e direito (direita).',
      touchHelm: 'Leme (esq.): aponte para onde navegar',
      touchCannons: 'Canhões (dir.): esquerda, proa e direita',
      touchHint: 'Navegue e atire ao mesmo tempo — funciona na vertical e na horizontal.',
      ariaForward: 'Navegar à frente',
      ariaTurnLeft: 'Virar à esquerda (bombordo)',
      ariaTurnRight: 'Virar à direita (boreste)',
      ariaFireFront: 'Disparar canhão da proa',
      ariaFireLeft: 'Disparar salva de bombordo',
      ariaFireRight: 'Disparar salva de boreste',
      helmGroup: 'Leme',
      cannonsGroup: 'Canhões',
      gamepadConnected: 'Controle conectado',
    },
    options: {
      title: 'Opções',
      language: 'Idioma',
      sessionTime: 'Tempo de partida',
      spawnInterval: 'Intervalo de inimigos',
      seconds: 'segundos',
      captainName: 'Nome do capitão',
      nameHint: '{min}–{max} caracteres, exibido no ranking',
      sound: 'Som',
      master: 'Geral',
      effects: 'Efeitos',
      ambience: 'Ambiente',
      muteAll: 'Silenciar tudo',
      note: 'Alterações de tempo e inimigos valem a partir da próxima partida.',
      saved: 'Opções salvas.',
      save: 'Salvar',
      back: 'Voltar',
      errSessionRange: 'O tempo de partida deve ficar entre {min} e {max} segundos.',
      errSpawnRange: 'O intervalo de inimigos deve ficar entre {min} e {max} segundos.',
      errNameLength: 'O nome do capitão deve ter entre {min} e {max} caracteres.',
    },
    game: {
      loadingTitle: 'Içando as velas',
      errorTitle: 'Mar revolto',
      loadingProgress: 'Carregando navios e ilhas… {pct}%',
      loadingErrorMessage: 'Não foi possível preparar os navios e as ilhas. Tente novamente.',
      tryAgain: 'Tentar novamente',
      mainMenu: 'Menu Principal',
      webglError: 'Seu navegador não conseguiu iniciar o renderizador (WebGPU ou WebGL 2 necessário).',
      matchStatus: 'Status da partida',
      health: 'Vida',
      score: 'Pontos',
      timeLeft: 'Tempo restante',
      pauseGame: 'Pausar jogo',
      cannons: 'Canhões',
      weaponLeft: 'Salva de bombordo (Q)',
      weaponFront: 'Canhão da proa (Espaço)',
      weaponRight: 'Salva de boreste (E)',
      ready: 'pronto',
      reloading: 'recarregando',
      endTimeUp: 'Tempo!',
      endSunk: 'Afundado!',
      pausedTitle: 'Pausado',
      pauseManual: 'A batalha está em espera. Respire fundo, capitão.',
      pauseFocus: 'O jogo pausou porque a janela perdeu o foco.',
      pauseHidden: 'O jogo pausou porque a aba ficou oculta.',
      pauseOrientation: 'O jogo pausou na mudança de orientação.',
      pauseGamepad: 'O jogo pausou porque o controle se desconectou.',
      resume: 'Continuar',
      restart: 'Reiniciar',
      confirmLeaveGroup: 'Confirmar saída da partida',
      confirmLeaveText: 'Sair da batalha? Esta partida não será registrada.',
      leave: 'Sair',
      stay: 'Ficar',
      announceStart: 'Partida iniciada. {sec} segundos no relógio.',
      announceScore: '{score} navios afundados.',
      announceLowHealth: 'Casco crítico! Vida baixa.',
      announceTimeWarning: '{sec} segundos restantes.',
      announceEndTimeUp: 'Tempo esgotado. Pontuação final: {score}.',
      announceEndSunk: 'Seu navio foi afundado. Pontuação final: {score}.',
      announcePaused: 'Jogo pausado.',
      announceResumed: 'Jogo retomado.',
    },
    result: {
      noMatch: 'Nenhuma partida concluída ainda.',
      timeUpTitle: 'Tempo esgotado!',
      sunkTitle: 'Navio afundado!',
      timeUpReason: 'Você resistiu nos mares até o sino final.',
      sunkReason: 'Seu navio foi a pique antes do sino final.',
      score: 'Pontos',
      timePlayed: 'Tempo jogado',
      endedBy: 'Fim por',
      timeUp: 'Tempo esgotado',
      destroyed: 'Destruído',
      setup: 'Configuração: {session}s de partida · inimigos a cada {spawn}s',
      playAgain: 'Jogar novamente',
      mainMenu: 'Menu Principal',
    },
    records: {
      saved: 'Salvo no diário de bordo',
      syncing: 'Salvando no diário de bordo…',
      pending: 'Ainda não salvo — nova tentativa automática',
      failed: 'Não foi possível salvar',
      unknown: 'Não registrado',
      retryNow: 'Tentar agora',
      errTimeout: 'A requisição expirou.',
      errUnreachable: 'Não foi possível alcançar o porto.',
      errServer: 'O servidor respondeu {status}.',
      errUnexpected: 'Erro inesperado.',
    },
    leaderboard: {
      captainsLog: 'Diário de bordo',
      ranking: 'Ranking',
      history: 'Histórico',
      setup: 'Configuração',
      setupOption: '{session}s partida · {spawn}s inimigos',
      yours: '(sua)',
      loadingRanking: 'Carregando ranking…',
      loadingHistory: 'Carregando histórico…',
      caption: 'Apenas partidas com a mesma configuração são comparadas. Desempate: menor tempo, depois conclusão mais antiga.',
      emptyRanking: 'Nenhuma partida com esta configuração ainda.',
      emptyHistory: 'Nenhuma partida concluída ainda. Içar velas!',
      colCaptain: 'Capitão',
      colScore: 'Pontos',
      colTime: 'Tempo',
      colDate: 'Data',
      colResult: 'Resultado',
      colSetup: 'Config.',
      timeUp: 'Tempo',
      sunk: 'Afundado',
      previous: 'Anterior',
      next: 'Próxima',
      pagination: 'Paginação',
      close: 'Fechar',
      pageOf: 'Página {page} de {total}',
      updating: ' · atualizando',
      tryAgain: 'Tentar novamente',
      errTimeout: 'A requisição expirou.',
      errUnreachable: 'Não foi possível alcançar o porto.',
      errServer: 'O servidor respondeu {status}.',
      errGeneric: 'Algo deu errado.',
    },
    lab: {
      title: 'Lab de Rede',
      intro: 'Simule condições de rede para o Ranking e o Histórico. O jogo em si nunca depende da rede.',
      scenario: 'Cenário',
      latencySeed: 'Semente de latência',
      resetServer: 'Resetar servidor mock',
      clearPending: 'Limpar pendentes',
      close: 'Fechar',
      noticeScenario: 'Cenário definido para “{label}”.',
      noticeReset: 'Servidor mock restaurado e cenário voltado para Sucesso.',
      noticeCleared: 'Registros pendentes removidos.',
      scenarios: {
        success: 'Sucesso (padrão)',
        empty: 'Listas vazias',
        slow: 'Rede lenta (1,5s)',
        'out-of-order': 'Respostas fora de ordem',
        timeout: 'Timeout (cliente desiste)',
        'network-error': 'Erro de conexão',
        'server-error': 'Erro do servidor (500)',
        'bad-request': 'Requisição inválida (400)',
        'ranking-fail': 'Falha só no ranking',
        'history-fail': 'Falha só no histórico',
        'timeout-after-save': 'Timeout após salvar (idempotência)',
        'offline-on-submit': 'Offline ao enviar partida',
      },
    },
  },

  en: {
    meta: {
      title: 'Batalha Naval',
      description: 'Batalha Naval — a top-down naval shooter in stop-motion clay.',
      languageLabel: 'Language',
    },
    menu: {
      ahoy: 'Ahoy, {name}',
      defaultCaptain: 'Captain',
      play: 'Play',
      options: 'Options',
      captainsLog: "Captain's log",
      ranking: 'Ranking',
      history: 'Match History',
      lastVoyage: 'Last voyage:',
      sunkIn: '{score} sunk in {time} · {reason}',
      reasonTimeUp: 'time up',
      reasonDestroyed: 'destroyed',
      waitingSyncOne: '1 match waiting to sync',
      waitingSyncMany: '{count} matches waiting to sync',
      retryNow: 'Retry now',
      networkLab: 'Network Lab',
    },
    controls: {
      title: 'Controls',
      sailForward: 'Sail forward',
      turnPortStarboard: 'Turn left / right',
      bowCannon: 'Bow cannon',
      broadsides: 'Left / right cannons',
      pause: 'Pause',
      keySpace: 'Space',
      gamepadMove: 'Stick / D-Pad: steer & sail',
      gamepadBow: 'A / RT: bow cannon',
      gamepadBroadsides: 'LB / RB: left / right cannons',
      gamepadPause: 'Start: pause',
      mouseHint: 'The mouse only fires: left button (bow), middle (left side) and right (right side).',
      touchHelm: 'Helm (left): point where you want to sail',
      touchCannons: 'Cannons (right): left side, bow, right side',
      touchHint: 'Steer and fire at the same time — works in portrait and landscape.',
      ariaForward: 'Sail forward',
      ariaTurnLeft: 'Turn to port (left)',
      ariaTurnRight: 'Turn to starboard (right)',
      ariaFireFront: 'Fire bow cannon',
      ariaFireLeft: 'Fire port broadside',
      ariaFireRight: 'Fire starboard broadside',
      helmGroup: 'Helm',
      cannonsGroup: 'Cannons',
      gamepadConnected: 'Gamepad connected',
    },
    options: {
      title: 'Options',
      language: 'Language',
      sessionTime: 'Game session time',
      spawnInterval: 'Enemy spawn time',
      seconds: 'seconds',
      captainName: 'Captain name',
      nameHint: '{min}–{max} characters, shown in the ranking',
      sound: 'Sound',
      master: 'Master',
      effects: 'Effects',
      ambience: 'Ambience',
      muteAll: 'Mute all sound',
      note: 'Session and spawn changes apply to the next match you start.',
      saved: 'Options saved.',
      save: 'Save',
      back: 'Back',
      errSessionRange: 'Session time must be between {min} and {max} seconds.',
      errSpawnRange: 'Spawn time must be between {min} and {max} seconds.',
      errNameLength: 'Captain name must be {min}–{max} characters.',
    },
    game: {
      loadingTitle: 'Hoisting the sails',
      errorTitle: 'Rough seas',
      loadingProgress: 'Loading ships and islands… {pct}%',
      loadingErrorMessage: 'The ships and islands could not be made ready. Please try again.',
      tryAgain: 'Try again',
      mainMenu: 'Main Menu',
      webglError: 'Your browser could not start the renderer (WebGPU or WebGL 2 is required).',
      matchStatus: 'Match status',
      health: 'Health',
      score: 'Score',
      timeLeft: 'Time left',
      pauseGame: 'Pause game',
      cannons: 'Cannons',
      weaponLeft: 'Port broadside (Q)',
      weaponFront: 'Bow cannon (Space)',
      weaponRight: 'Starboard broadside (E)',
      ready: 'ready',
      reloading: 'reloading',
      endTimeUp: 'Time up!',
      endSunk: 'Sunk!',
      pausedTitle: 'Paused',
      pauseManual: 'The battle is on hold. Take a breath, captain.',
      pauseFocus: 'The game paused because the window lost focus.',
      pauseHidden: 'The game paused because the tab was hidden.',
      pauseOrientation: 'The game paused on orientation change.',
      pauseGamepad: 'The game paused because the gamepad disconnected.',
      resume: 'Resume',
      restart: 'Restart',
      confirmLeaveGroup: 'Confirm leaving the match',
      confirmLeaveText: 'Leave the battle? This match won’t be recorded.',
      leave: 'Leave',
      stay: 'Stay',
      announceStart: 'Match started. {sec} seconds on the clock.',
      announceScore: '{score} ships sunk.',
      announceLowHealth: 'Hull critical! Health low.',
      announceTimeWarning: '{sec} seconds left.',
      announceEndTimeUp: 'Time is up. Final score {score}.',
      announceEndSunk: 'Your ship was sunk. Final score {score}.',
      announcePaused: 'Game paused.',
      announceResumed: 'Game resumed.',
    },
    result: {
      noMatch: 'No completed match yet.',
      timeUpTitle: 'Time up!',
      sunkTitle: 'Ship sunk!',
      timeUpReason: 'You held the seas until the final bell.',
      sunkReason: 'Your ship went down before the bell.',
      score: 'Score',
      timePlayed: 'Time played',
      endedBy: 'Ended by',
      timeUp: 'Time up',
      destroyed: 'Destroyed',
      setup: 'Setup: {session}s session · {spawn}s spawns',
      playAgain: 'Play Again',
      mainMenu: 'Main Menu',
    },
    records: {
      saved: 'Saved to the captain’s log',
      syncing: 'Saving to the captain’s log…',
      pending: 'Not saved yet — will retry automatically',
      failed: 'Could not be saved',
      unknown: 'Not recorded',
      retryNow: 'Retry now',
      errTimeout: 'The request timed out.',
      errUnreachable: 'The harbour is unreachable.',
      errServer: 'The server answered {status}.',
      errUnexpected: 'Unexpected error.',
    },
    leaderboard: {
      captainsLog: "Captain's log",
      ranking: 'Ranking',
      history: 'Match History',
      setup: 'Setup',
      setupOption: '{session}s session · {spawn}s spawns',
      yours: '(yours)',
      loadingRanking: 'Loading ranking…',
      loadingHistory: 'Loading match history…',
      caption: 'Only matches with the same setup are compared. Ties: fewer seconds, then earlier finish.',
      emptyRanking: 'No matches with this configuration yet.',
      emptyHistory: 'No completed matches yet. Set sail!',
      colCaptain: 'Captain',
      colScore: 'Score',
      colTime: 'Time',
      colDate: 'Date',
      colResult: 'Result',
      colSetup: 'Setup',
      timeUp: 'Time up',
      sunk: 'Sunk',
      previous: 'Previous',
      next: 'Next',
      pagination: 'Pagination',
      close: 'Close',
      pageOf: 'Page {page} of {total}',
      updating: ' · updating',
      tryAgain: 'Try again',
      errTimeout: 'The request timed out.',
      errUnreachable: 'The harbour could not be reached.',
      errServer: 'The server answered {status}.',
      errGeneric: 'Something went wrong.',
    },
    lab: {
      title: 'Network Lab',
      intro: 'Simulate network conditions for the Ranking and Match History APIs. The game itself never needs the network.',
      scenario: 'Scenario',
      latencySeed: 'Latency seed',
      resetServer: 'Reset mock server',
      clearPending: 'Clear pending records',
      close: 'Close',
      noticeScenario: 'Scenario set to “{label}”.',
      noticeReset: 'Mock server restored: fixtures reloaded and scenario set to Success.',
      noticeCleared: 'Pending match records cleared.',
      scenarios: {
        success: 'Success (default)',
        empty: 'Empty lists',
        slow: 'Slow network (1.5s)',
        'out-of-order': 'Out-of-order responses',
        timeout: 'Timeout (client gives up)',
        'network-error': 'Network error',
        'server-error': 'Server error (500)',
        'bad-request': 'Bad request (400)',
        'ranking-fail': 'Ranking fails only',
        'history-fail': 'History fails only',
        'timeout-after-save': 'Timeout after save (idempotency)',
        'offline-on-submit': 'Offline on submit',
      },
    },
  },

  fr: {
    meta: {
      title: 'Batalha Naval',
      description: 'Batalha Naval — jeu de combat naval en pâte à modeler, façon stop-motion.',
      languageLabel: 'Langue',
    },
    menu: {
      ahoy: 'Ohé, {name}',
      defaultCaptain: 'Capitaine',
      play: 'Jouer',
      options: 'Options',
      captainsLog: 'Journal de bord',
      ranking: 'Classement',
      history: 'Historique',
      lastVoyage: 'Dernier voyage :',
      sunkIn: '{score} coulé(s) en {time} · {reason}',
      reasonTimeUp: 'temps écoulé',
      reasonDestroyed: 'détruit',
      waitingSyncOne: '1 partie en attente de synchro',
      waitingSyncMany: '{count} parties en attente de synchro',
      retryNow: 'Réessayer',
      networkLab: 'Labo Réseau',
    },
    controls: {
      title: 'Commandes',
      sailForward: 'Avancer',
      turnPortStarboard: 'Virer à gauche / à droite',
      bowCannon: 'Canon de proue',
      broadsides: 'Canons de gauche / de droite',
      pause: 'Pause',
      keySpace: 'Espace',
      gamepadMove: 'Stick / Croix : barre et voile',
      gamepadBow: 'A / RT : canon de proue',
      gamepadBroadsides: 'LB / RB : canons de gauche / de droite',
      gamepadPause: 'Start : pause',
      mouseHint: 'La souris ne fait que tirer : bouton gauche (proue), central (gauche) et droit (droite).',
      touchHelm: 'Barre (gauche) : pointez vers où naviguer',
      touchCannons: 'Canons (droite) : gauche, proue, droite',
      touchHint: 'Naviguez et tirez en même temps — portrait et paysage.',
      ariaForward: 'Avancer',
      ariaTurnLeft: 'Virer à bâbord (gauche)',
      ariaTurnRight: 'Virer à tribord (droite)',
      ariaFireFront: 'Tirer le canon de proue',
      ariaFireLeft: 'Tirer la bordée bâbord',
      ariaFireRight: 'Tirer la bordée tribord',
      helmGroup: 'Barre',
      cannonsGroup: 'Canons',
      gamepadConnected: 'Manette connectée',
    },
    options: {
      title: 'Options',
      language: 'Langue',
      sessionTime: 'Durée de partie',
      spawnInterval: 'Apparition ennemis',
      seconds: 'secondes',
      captainName: 'Nom du capitaine',
      nameHint: '{min}–{max} caractères, affiché au classement',
      sound: 'Son',
      master: 'Général',
      effects: 'Effets',
      ambience: 'Ambiance',
      muteAll: 'Couper le son',
      note: 'Les changements de durée et d’ennemis s’appliquent à la prochaine partie.',
      saved: 'Options enregistrées.',
      save: 'Enregistrer',
      back: 'Retour',
      errSessionRange: 'La durée doit être comprise entre {min} et {max} secondes.',
      errSpawnRange: 'L’intervalle doit être compris entre {min} et {max} secondes.',
      errNameLength: 'Le nom doit contenir entre {min} et {max} caractères.',
    },
    game: {
      loadingTitle: 'Hissons les voiles',
      errorTitle: 'Mer agitée',
      loadingProgress: 'Chargement des navires et îles… {pct}%',
      loadingErrorMessage: 'Les navires et les îles n’ont pas pu être préparés. Réessayez.',
      tryAgain: 'Réessayer',
      mainMenu: 'Menu Principal',
      webglError: 'Votre navigateur n’a pas pu lancer le rendu (WebGPU ou WebGL 2 requis).',
      matchStatus: 'État de la partie',
      health: 'Santé',
      score: 'Score',
      timeLeft: 'Temps restant',
      pauseGame: 'Mettre en pause',
      cannons: 'Canons',
      weaponLeft: 'Bordée bâbord (Q)',
      weaponFront: 'Canon de proue (Espace)',
      weaponRight: 'Bordée tribord (E)',
      ready: 'prêt',
      reloading: 'rechargement',
      endTimeUp: 'Temps !',
      endSunk: 'Coulé !',
      pausedTitle: 'Pause',
      pauseManual: 'La bataille est en pause. Reprenez votre souffle, capitaine.',
      pauseFocus: 'Le jeu s’est mis en pause car la fenêtre a perdu le focus.',
      pauseHidden: 'Le jeu s’est mis en pause car l’onglet a été masqué.',
      pauseOrientation: 'Le jeu s’est mis en pause lors du changement d’orientation.',
      pauseGamepad: 'Le jeu s’est mis en pause car la manette s’est déconnectée.',
      resume: 'Reprendre',
      restart: 'Recommencer',
      confirmLeaveGroup: 'Confirmer la sortie',
      confirmLeaveText: 'Quitter la bataille ? Cette partie ne sera pas enregistrée.',
      leave: 'Quitter',
      stay: 'Rester',
      announceStart: 'Partie commencée. {sec} secondes au compteur.',
      announceScore: '{score} navires coulés.',
      announceLowHealth: 'Coque critique ! Santé faible.',
      announceTimeWarning: '{sec} secondes restantes.',
      announceEndTimeUp: 'Temps écoulé. Score final : {score}.',
      announceEndSunk: 'Votre navire a coulé. Score final : {score}.',
      announcePaused: 'Jeu en pause.',
      announceResumed: 'Jeu repris.',
    },
    result: {
      noMatch: 'Aucune partie terminée pour le moment.',
      timeUpTitle: 'Temps écoulé !',
      sunkTitle: 'Navire coulé !',
      timeUpReason: 'Vous avez tenu la mer jusqu’à la cloche finale.',
      sunkReason: 'Votre navire a sombré avant la cloche.',
      score: 'Score',
      timePlayed: 'Temps joué',
      endedBy: 'Fin par',
      timeUp: 'Temps écoulé',
      destroyed: 'Détruit',
      setup: 'Config : {session}s partie · ennemis toutes les {spawn}s',
      playAgain: 'Rejouer',
      mainMenu: 'Menu Principal',
    },
    records: {
      saved: 'Enregistré au journal de bord',
      syncing: 'Enregistrement au journal de bord…',
      pending: 'Pas encore enregistré — nouvel essai automatique',
      failed: 'Échec de l’enregistrement',
      unknown: 'Non enregistré',
      retryNow: 'Réessayer',
      errTimeout: 'La requête a expiré.',
      errUnreachable: 'Le port est inaccessible.',
      errServer: 'Le serveur a répondu {status}.',
      errUnexpected: 'Erreur inattendue.',
    },
    leaderboard: {
      captainsLog: 'Journal de bord',
      ranking: 'Classement',
      history: 'Historique',
      setup: 'Configuration',
      setupOption: '{session}s partie · {spawn}s ennemis',
      yours: '(vôtre)',
      loadingRanking: 'Chargement du classement…',
      loadingHistory: 'Chargement de l’historique…',
      caption: 'Seules les parties avec la même configuration sont comparées. Égalité : moins de temps, puis arrivée plus tôt.',
      emptyRanking: 'Aucune partie avec cette configuration.',
      emptyHistory: 'Aucune partie terminée. Hissez les voiles !',
      colCaptain: 'Capitaine',
      colScore: 'Score',
      colTime: 'Temps',
      colDate: 'Date',
      colResult: 'Résultat',
      colSetup: 'Config.',
      timeUp: 'Temps',
      sunk: 'Coulé',
      previous: 'Précédent',
      next: 'Suivant',
      pagination: 'Pagination',
      close: 'Fermer',
      pageOf: 'Page {page} sur {total}',
      updating: ' · mise à jour',
      tryAgain: 'Réessayer',
      errTimeout: 'La requête a expiré.',
      errUnreachable: 'Impossible d’atteindre le port.',
      errServer: 'Le serveur a répondu {status}.',
      errGeneric: 'Une erreur est survenue.',
    },
    lab: {
      title: 'Labo Réseau',
      intro: 'Simulez des conditions réseau pour le Classement et l’Historique. Le jeu fonctionne toujours hors ligne.',
      scenario: 'Scénario',
      latencySeed: 'Graine de latence',
      resetServer: 'Réinitialiser le serveur mock',
      clearPending: 'Effacer les envois en attente',
      close: 'Fermer',
      noticeScenario: 'Scénario défini sur « {label} ».',
      noticeReset: 'Serveur mock restauré et scénario remis sur Succès.',
      noticeCleared: 'Enregistrements en attente effacés.',
      scenarios: {
        success: 'Succès (défaut)',
        empty: 'Listes vides',
        slow: 'Réseau lent (1,5s)',
        'out-of-order': 'Réponses dans le désordre',
        timeout: 'Expiration (timeout)',
        'network-error': 'Erreur réseau',
        'server-error': 'Erreur serveur (500)',
        'bad-request': 'Requête invalide (400)',
        'ranking-fail': 'Échec classement uniquement',
        'history-fail': 'Échec historique uniquement',
        'timeout-after-save': 'Timeout après sauvegarde',
        'offline-on-submit': 'Hors ligne à l’envoi',
      },
    },
  },

  es: {
    meta: {
      title: 'Batalha Naval',
      description: 'Batalha Naval — juego de batalla naval en plastilina estilo stop-motion.',
      languageLabel: 'Idioma',
    },
    menu: {
      ahoy: '¡Ahoy, {name}!',
      defaultCaptain: 'Capitán',
      play: 'Jugar',
      options: 'Opciones',
      captainsLog: 'Diario de a bordo',
      ranking: 'Clasificación',
      history: 'Historial',
      lastVoyage: 'Último viaje:',
      sunkIn: '{score} hundido(s) en {time} · {reason}',
      reasonTimeUp: 'tiempo agotado',
      reasonDestroyed: 'destruido',
      waitingSyncOne: '1 partida esperando sincronización',
      waitingSyncMany: '{count} partidas esperando sincronización',
      retryNow: 'Reintentar',
      networkLab: 'Lab de Red',
    },
    controls: {
      title: 'Controles',
      sailForward: 'Navegar adelante',
      turnPortStarboard: 'Girar a la izquierda / derecha',
      bowCannon: 'Cañón de proa',
      broadsides: 'Cañones de la izquierda / derecha',
      pause: 'Pausa',
      keySpace: 'Espacio',
      gamepadMove: 'Stick / Cruceta: timón y vela',
      gamepadBow: 'A / RT: cañón de proa',
      gamepadBroadsides: 'LB / RB: cañones de la izquierda / derecha',
      gamepadPause: 'Start: pausa',
      mouseHint: 'El ratón solo dispara: botón izquierdo (proa), central (izquierda) y derecho (derecha).',
      touchHelm: 'Timón (izq.): apunta hacia donde navegar',
      touchCannons: 'Cañones (der.): izquierda, proa, derecha',
      touchHint: 'Dirige y dispara a la vez — funciona en vertical y horizontal.',
      ariaForward: 'Navegar adelante',
      ariaTurnLeft: 'Girar a babor (izquierda)',
      ariaTurnRight: 'Girar a estribor (derecha)',
      ariaFireFront: 'Disparar cañón de proa',
      ariaFireLeft: 'Disparar andanada de babor',
      ariaFireRight: 'Disparar andanada de estribor',
      helmGroup: 'Timón',
      cannonsGroup: 'Cañones',
      gamepadConnected: 'Mando conectado',
    },
    options: {
      title: 'Opciones',
      language: 'Idioma',
      sessionTime: 'Tiempo de partida',
      spawnInterval: 'Intervalo de enemigos',
      seconds: 'segundos',
      captainName: 'Nombre del capitán',
      nameHint: '{min}–{max} caracteres, visible en la clasificación',
      sound: 'Sonido',
      master: 'General',
      effects: 'Efectos',
      ambience: 'Ambiente',
      muteAll: 'Silenciar todo',
      note: 'Los cambios de tiempo y enemigos se aplican en la próxima partida.',
      saved: 'Opciones guardadas.',
      save: 'Guardar',
      back: 'Volver',
      errSessionRange: 'El tiempo debe estar entre {min} y {max} segundos.',
      errSpawnRange: 'El intervalo debe estar entre {min} y {max} segundos.',
      errNameLength: 'El nombre debe tener entre {min} y {max} caracteres.',
    },
    game: {
      loadingTitle: 'Izando las velas',
      errorTitle: 'Mar picado',
      loadingProgress: 'Cargando barcos e islas… {pct}%',
      loadingErrorMessage: 'No se pudieron preparar los barcos y las islas. Inténtalo de nuevo.',
      tryAgain: 'Reintentar',
      mainMenu: 'Menú Principal',
      webglError: 'Tu navegador no pudo iniciar el renderizador (se requiere WebGPU o WebGL 2).',
      matchStatus: 'Estado de la partida',
      health: 'Salud',
      score: 'Puntos',
      timeLeft: 'Tiempo restante',
      pauseGame: 'Pausar juego',
      cannons: 'Cañones',
      weaponLeft: 'Andanada de babor (Q)',
      weaponFront: 'Cañón de proa (Espacio)',
      weaponRight: 'Andanada de estribor (E)',
      ready: 'listo',
      reloading: 'recargando',
      endTimeUp: '¡Tiempo!',
      endSunk: '¡Hundido!',
      pausedTitle: 'Pausa',
      pauseManual: 'La batalla está en espera. Toma aire, capitán.',
      pauseFocus: 'El juego se pausó porque la ventana perdió el foco.',
      pauseHidden: 'El juego se pausó porque la pestaña se ocultó.',
      pauseOrientation: 'El juego se pausó al cambiar la orientación.',
      pauseGamepad: 'El juego se pausó porque el mando se desconectó.',
      resume: 'Reanudar',
      restart: 'Reiniciar',
      confirmLeaveGroup: 'Confirmar salida',
      confirmLeaveText: '¿Salir de la batalla? Esta partida no se guardará.',
      leave: 'Salir',
      stay: 'Quedarse',
      announceStart: 'Partida iniciada. {sec} segundos en el reloj.',
      announceScore: '{score} barcos hundidos.',
      announceLowHealth: '¡Casco crítico! Salud baja.',
      announceTimeWarning: 'Quedan {sec} segundos.',
      announceEndTimeUp: 'Tiempo agotado. Puntuación final: {score}.',
      announceEndSunk: 'Tu barco fue hundido. Puntuación final: {score}.',
      announcePaused: 'Juego en pausa.',
      announceResumed: 'Juego reanudado.',
    },
    result: {
      noMatch: 'Aún no hay partidas completadas.',
      timeUpTitle: '¡Tiempo agotado!',
      sunkTitle: '¡Barco hundido!',
      timeUpReason: 'Aguantaste en el mar hasta la campana final.',
      sunkReason: 'Tu barco se hundió antes de la campana.',
      score: 'Puntos',
      timePlayed: 'Tiempo jugado',
      endedBy: 'Finalizó por',
      timeUp: 'Tiempo agotado',
      destroyed: 'Destruido',
      setup: 'Config.: {session}s partida · enemigos cada {spawn}s',
      playAgain: 'Jugar de nuevo',
      mainMenu: 'Menú Principal',
    },
    records: {
      saved: 'Guardado en el diario de a bordo',
      syncing: 'Guardando en el diario de a bordo…',
      pending: 'Aún no guardado — reintento automático',
      failed: 'No se pudo guardar',
      unknown: 'No registrado',
      retryNow: 'Reintentar',
      errTimeout: 'La solicitud agotó el tiempo.',
      errUnreachable: 'No se pudo alcanzar el puerto.',
      errServer: 'El servidor respondió {status}.',
      errUnexpected: 'Error inesperado.',
    },
    leaderboard: {
      captainsLog: 'Diario de a bordo',
      ranking: 'Clasificación',
      history: 'Historial',
      setup: 'Configuración',
      setupOption: '{session}s partida · {spawn}s enemigos',
      yours: '(tuya)',
      loadingRanking: 'Cargando clasificación…',
      loadingHistory: 'Cargando historial…',
      caption: 'Solo se comparan partidas con la misma configuración. Desempate: menos tiempo, luego finalización anterior.',
      emptyRanking: 'Aún no hay partidas con esta configuración.',
      emptyHistory: 'Aún no hay partidas completadas. ¡A navegar!',
      colCaptain: 'Capitán',
      colScore: 'Puntos',
      colTime: 'Tiempo',
      colDate: 'Fecha',
      colResult: 'Resultado',
      colSetup: 'Config.',
      timeUp: 'Tiempo',
      sunk: 'Hundido',
      previous: 'Anterior',
      next: 'Siguiente',
      pagination: 'Paginación',
      close: 'Cerrar',
      pageOf: 'Página {page} de {total}',
      updating: ' · actualizando',
      tryAgain: 'Reintentar',
      errTimeout: 'La solicitud agotó el tiempo.',
      errUnreachable: 'No se pudo alcanzar el puerto.',
      errServer: 'El servidor respondió {status}.',
      errGeneric: 'Algo salió mal.',
    },
    lab: {
      title: 'Lab de Red',
      intro: 'Simula condiciones de red para la Clasificación y el Historial. El juego nunca depende de la red.',
      scenario: 'Escenario',
      latencySeed: 'Semilla de latencia',
      resetServer: 'Reiniciar servidor mock',
      clearPending: 'Limpiar pendientes',
      close: 'Cerrar',
      noticeScenario: 'Escenario fijado en “{label}”.',
      noticeReset: 'Servidor mock restaurado y escenario vuelto a Éxito.',
      noticeCleared: 'Registros pendientes borrados.',
      scenarios: {
        success: 'Éxito (predeterminado)',
        empty: 'Listas vacías',
        slow: 'Red lenta (1,5s)',
        'out-of-order': 'Respuestas desordenadas',
        timeout: 'Tiempo agotado (timeout)',
        'network-error': 'Error de red',
        'server-error': 'Error del servidor (500)',
        'bad-request': 'Solicitud inválida (400)',
        'ranking-fail': 'Fallo solo en clasificación',
        'history-fail': 'Fallo solo en historial',
        'timeout-after-save': 'Timeout tras guardar',
        'offline-on-submit': 'Sin conexión al enviar',
      },
    },
  },
};
