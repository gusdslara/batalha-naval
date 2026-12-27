import type { ChoiceId, CrateKind, ObjectiveId } from '../game/config/gameplay';
import type { FeatId, RankId } from '../game/config/progression';
import type { PirateKind } from '../game/simulation/crew/types';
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
    dash: string;
    gamepadDash: string;
    keyShift: string;
    ariaDash: string;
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
    dash: string;
    weaponDash: string;
    level: string;
    coins: string;
    combo: string;
    chooseCard: string;
    chestCard: string;
    cardLevel: string;
    orders: string;
    upgrades: string;
    warnElite: string;
    warnBoss: string;
    warnVolcano: string;
    bossDown: string;
    fortDown: string;
    portOn: string;
    portEmpty: string;
    portHint: string;
    hiddenChest: string;
    orderDone: string;
    cards: Record<ChoiceId, { name: string; text: string }>;
    crates: Record<CrateKind, string>;
    objectives: Record<ObjectiveId, string>;
    chestOne: string;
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
    bestCombo: string;
    sunk: string;
    orders: string;
    cards: string;
    newBest: string;
    rankUp: string;
    feat: string;
    ranks: Record<RankId, string>;
    feats: Record<FeatId, string>;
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
    oldRules: string;
    feats: string;
    featsNote: string;
    featDone: string;
  };
  /** The adventure: a voyage with a crew on deck. */
  voyage: {
    adventure: string;
    quickBattle: string;
    announce: string;
    announceEndRetired: string;
    endRetired: string;
    mateAtWheel: string;
    overboard: string;
    fished: string;
    elapsed: string;
    retire: string;
    confirmRetire: string;
    retireYes: string;
    /** What the context button does. */
    use: { leaveWheel: string; leaveGun: string; wheel: string; gun: string; ladder: string; patch: string; scoop: string; throw: string; capstan: string; weigh: string; plank: string; dive: string; launch: string; embark: string; ashore: string; dig: string; lift: string; drop: string; stow: string; rope: string; cut: string; swing: string; plunder: string; scuttle: string };
    holed: string;
    patched: string;
    water: string;
    waterLevel: string;
    holesOpen: string;
    leakTip: string;
    bucketTip: string;
    anchored: string;
    weighed: string;
    found: string;
    stowedChest: string;
    rowTip: string;
    haulTip: string;
    rowKeys: string;
    rowPad: string;
    knockedOut: string;
    parried: string;
    attack: string;
    guard: string;
    shoot: string;
    dodge: string;
    health: string;
    fightTip: string;
    fightKeys: string;
    fightPad: string;
    boarders: string;
    grappled: string;
    castOff: string;
    plundered: string;
    scuttled: string;
    flopped: string;
    grapple: string;
    letGo: string;
    boardTip: string;
    swingTip: string;
    swingKeys: string;
    swingPad: string;
    reasonFlooded: string;
    /** One line per situation and device. */
    tips: { helmKeys: string; footKeys: string; gunKeys: string; swimKeys: string; helmPad: string; footPad: string; gunPad: string; swimPad: string };
    jump: string;
    fire: string;
    swap: string;
    camera: string;
    walkStick: string;
    aimStick: string;
    actions: string;
    you: string;
    kinds: Record<PirateKind, string>;
    resultRetired: string;
    resultSunk: string;
    reasonRetired: string;
    reasonSunk: string;
    best: string;
    voyages: string;
    sailAgain: string;
    lastAdventure: string;
    guideTitle: string;
    guide: { keys: string; touch: string; pad: string };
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
      title: 'Arrr!',
      description: 'Arrr! — jogo de batalha naval em massinha de modelar, estilo stop-motion.',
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
      sunkIn: '{score} pontos em {time} · {reason}',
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
      dash: 'Arrancada (abalroa)',
      gamepadDash: 'Y: arrancada',
      keyShift: 'Shift',
      ariaDash: 'Arrancada',
      mouseHint: 'O mouse só atira: botão esquerdo (proa), do meio (esquerda) e direito (direita).',
      touchHelm: 'Leme (esq.): aponte para onde navegar',
      touchCannons: 'Canhões (dir.); acima deles, a arrancada',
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
      announceScore: '{score} pontos.',
      announceLowHealth: 'Casco crítico! Vida baixa.',
      announceTimeWarning: '{sec} segundos restantes.',
      announceEndTimeUp: 'Tempo esgotado. Pontuação final: {score}.',
      announceEndSunk: 'Seu navio foi afundado. Pontuação final: {score}.',
      announcePaused: 'Jogo pausado.',
      announceResumed: 'Jogo retomado.',
      dash: 'Arrancada',
      weaponDash: 'Arrancada (Shift)',
      level: 'Nível {n}',
      coins: 'Moedas para o próximo nível',
      combo: 'Combo ×{n}',
      chooseCard: 'Escolha uma melhoria',
      chestCard: 'Tesouro! Escolha uma',
      cardLevel: 'Nível {n} de {max}',
      orders: 'Ordens do dia',
      upgrades: 'Melhorias',
      warnElite: 'Navio de elite à vista!',
      warnBoss: 'O galeão está chegando!',
      warnVolcano: 'O vulcão vai entrar em erupção!',
      bossDown: 'Galeão afundado!',
      fortDown: 'Forte destruído!',
      portOn: 'Consertando…',
      portEmpty: 'Porto sem material',
      portHint: 'Reduza a velocidade para consertar',
      hiddenChest: 'Tesouro escondido! Está na água',
      orderDone: 'Ordem cumprida! +{n}',
      cards: {
        twinBow: { name: 'Proa dupla', text: 'Mais balas na proa' },
        hotShot: { name: 'Bala incandescente', text: 'Os tiros incendeiam' },
        fastReload: { name: 'Recarga rápida', text: 'Canhões mais velozes' },
        fullBattery: { name: 'Bateria cheia', text: 'Mais um canhão por lado' },
        hull: { name: 'Casco reforçado', text: 'Mais vida' },
        sails: { name: 'Velas novas', text: 'Mais velocidade e leme' },
        ram: { name: 'Esporão', text: 'Arrancada mais forte e frequente' },
        trailBarrel: { name: 'Barris de rastro', text: 'A arrancada larga barris' },
        magnet: { name: 'Ímã', text: 'Moedas vêm de mais longe' },
        carpenter: { name: 'Carpinteiro', text: 'O casco se conserta sozinho' },
        patchUp: { name: 'Remendo', text: 'Conserta 30 agora' },
        bounty: { name: 'Butim', text: '50 pontos agora' },
      },
      crates: { repair: 'Conserto', rapid: 'Pólvora seca', shield: 'Chapas de ferro', magnet: 'Ímã' },
      objectives: {
        sink: 'Afunde {n} navios',
        broadside: 'Afunde {n} com a bordada',
        level: 'Chegue ao nível {n}',
        fort: 'Destrua um forte',
        chest: 'Abra {n} baús',
        barrel: 'Afunde {n} com barris',
        combo: 'Alcance combo ×{n}',
        ram: 'Abalroe e afunde {n}',
        untouched: '{n} s sem levar dano',
        boss: 'Afunde o galeão',
      },
      chestOne: 'Abra um baú',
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
      bestCombo: 'Melhor combo',
      sunk: 'Afundados',
      orders: 'Ordens cumpridas',
      cards: 'Melhorias',
      newBest: 'Novo recorde nesta configuração!',
      rankUp: 'Nova patente: {rank}',
      feat: 'Feito: {feat}',
      ranks: { cabinBoy: 'Grumete', sailor: 'Marinheiro', boatswain: 'Contramestre', captain: 'Capitão', commodore: 'Comodoro', admiral: 'Almirante' },
      feats: {
        firstBlood: 'Primeiro afundamento',
        survivor: 'Sobreviveu até o fim',
        broadsider: '3 afundados de bordada numa partida',
        rammer: '2 abalroados numa partida',
        powderMonkey: '2 afundados com barris',
        matador: '2 perseguidores jogados na praia',
        chain: 'Combo ×5',
        fortBreaker: 'Destruiu um forte',
        treasureHunter: '3 baús numa partida',
        galleonSlayer: 'Afundou o galeão',
        untouchable: 'Fim da partida com 20 de dano ou menos',
        orders: 'Todas as ordens do dia',
        oldSalt: 'Nível 8 numa partida',
        veteran: '25 partidas',
      },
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
      oldRules: 'Regras antigas',
      feats: 'Feitos',
      featsNote: '{done} de {all} feitos · patente: {rank}',
      featDone: 'feito',
    },
    voyage: {
      adventure: 'Aventura',
      quickBattle: 'Batalha rápida',
      announce: 'Viagem iniciada. Você é o capitão e está no leme.',
      announceEndRetired: 'Viagem encerrada. Pontuação final: {score}.',
      endRetired: 'Viagem encerrada',
      mateAtWheel: 'Um marujo assumiu o leme',
      overboard: 'Pirata ao mar!',
      fished: 'Pescado de volta a bordo',
      elapsed: 'Tempo de viagem',
      retire: 'Encerrar viagem',
      confirmRetire: 'Encerrar a viagem e guardar a pontuação?',
      retireYes: 'Encerrar',
      use: { leaveWheel: 'Largar o leme', leaveGun: 'Largar o canhão', wheel: 'Pegar o leme', gun: 'Assumir o canhão', ladder: 'Subir a bordo', patch: 'Tapar o buraco', scoop: 'Encher o balde', throw: 'Esvaziar o balde', capstan: 'Lançar âncora', weigh: 'Levantar âncora', plank: 'Atravessar a prancha', dive: 'Pular do trampolim', launch: 'Descer a canoa', embark: 'Entrar na canoa', ashore: 'Sair da canoa', dig: 'Cavar', lift: 'Pegar o baú', drop: 'Largar o baú', stow: 'Guardar no porão', rope: 'Atravessar pela corda', cut: 'Cortar a corda', swing: 'Balançar na corda', plunder: 'Saquear o porão', scuttle: 'Afundar o navio' },
      holed: 'Buraco no casco!',
      patched: 'Casco remendado',
      water: 'Água no porão',
      waterLevel: 'Água no porão: {pct}%',
      holesOpen: 'Buracos abertos: {n}',
      leakTip: 'Está entrando água: saia do leme e pregue uma tábua no buraco',
      bucketTip: 'Encha o balde na escotilha e esvazie por cima da amurada',
      anchored: 'Âncora no fundo',
      weighed: 'Âncora a bordo',
      found: 'Baú desenterrado!',
      stowedChest: 'Tesouro no porão!',
      rowTip: 'Reme para onde quer ir; na areia, saia da canoa',
      haulTip: 'Leve o baú até a escotilha do navio',
      rowKeys: 'W A S D remam · Shift rema forte · F sai da canoa',
      rowPad: 'Analógico rema · B rema forte · X sai da canoa',
      knockedOut: 'Nocauteado! De volta pelo barril',
      parried: 'Aparou!',
      attack: 'Golpear',
      guard: 'Bloquear',
      shoot: 'Pistola',
      dodge: 'Esquivar',
      health: 'Saúde do pirata',
      fightTip: 'Golpeie três vezes seguidas; bloqueie na hora certa para aparar',
      fightKeys: 'J golpeia · L bloqueia (L + J empurra) · H esquiva · I atira',
      fightPad: 'RT golpeia · LT bloqueia (LT + RT empurra) · LB esquiva · Y atira',
      boarders: 'Abordagem! Corte as cordas deles',
      grappled: 'Arpéus lançados!',
      castOff: 'Cordas soltas',
      plundered: 'Porão saqueado!',
      scuttled: 'Navio a pique!',
      flopped: 'Errou o pulo!',
      grapple: 'Lançar arpéus',
      letGo: 'Soltar o navio',
      boardTip: 'Navios presos: vá até uma corda na amurada ou balance do mastro',
      swingTip: 'Solte no alto, por cima do convés deles',
      swingKeys: 'Espaço solta a corda por cima do convés deles',
      swingPad: 'A solta a corda por cima do convés deles',
      reasonFlooded: 'O porão encheu de água.',
      tips: {
        helmKeys: 'W A D navegam · Espaço, Q e E atiram · V muda a câmera',
        footKeys: 'W A S D andam · Shift corre · Espaço pula · Tab troca de pirata',
        gunKeys: 'Mouse ou Q e E miram · Espaço atira',
        swimKeys: 'Nade até a escada no costado do navio',
        helmPad: 'Analógico navega · A e gatilhos atiram · R3 muda a câmera',
        footPad: 'Analógico anda · B corre · A pula · Back troca de pirata',
        gunPad: 'Analógico direito mira · RT atira',
        swimPad: 'Nade até a escada no costado do navio',
      },
      jump: 'Pular',
      fire: 'Disparar',
      swap: 'Trocar de pirata',
      camera: 'Trocar a câmera',
      walkStick: 'Andar: puxe até o fim para correr',
      aimStick: 'Mirar o canhão',
      actions: 'Ações do pirata',
      you: 'Você é: {kind}',
      kinds: { captain: 'o Capitão', brute: 'o Brutamontes', beanpole: 'o Varapau', oldsalt: 'o Lobo do Mar', cook: 'o Cozinheiro', gunner: 'o Artilheiro', kid: 'a Grumete', skeleton: 'o Esqueleto' },
      resultRetired: 'Bons ventos!',
      resultSunk: 'Naufrágio!',
      reasonRetired: 'O capitão encerrou a viagem.',
      reasonSunk: 'O navio foi a pique.',
      best: 'Melhor viagem',
      voyages: 'Viagens',
      sailAgain: 'Zarpar de novo',
      lastAdventure: 'Última aventura: {score} pontos em {time}',
      guideTitle: 'Na aventura',
      guide: { keys: 'W A S D andam · Shift corre · Espaço pula · F usa o que está perto · Tab troca de pirata · V muda a câmera', touch: 'A pé, a alavanca anda e os botões pulam, usam e trocam de pirata; arraste o mar para olhar.', pad: 'X: usar · A: pular · B: correr · Back: trocar de pirata · analógico direito: olhar' },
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
      title: 'Arrr!',
      description: 'Arrr! — a top-down naval shooter in stop-motion clay.',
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
      sunkIn: '{score} points in {time} · {reason}',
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
      dash: 'Dash (rams)',
      gamepadDash: 'Y: dash',
      keyShift: 'Shift',
      ariaDash: 'Dash',
      mouseHint: 'The mouse only fires: left button (bow), middle (left side) and right (right side).',
      touchHelm: 'Helm (left): point where you want to sail',
      touchCannons: 'Cannons (right); above them, the dash',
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
      announceScore: '{score} points.',
      announceLowHealth: 'Hull critical! Health low.',
      announceTimeWarning: '{sec} seconds left.',
      announceEndTimeUp: 'Time is up. Final score {score}.',
      announceEndSunk: 'Your ship was sunk. Final score {score}.',
      announcePaused: 'Game paused.',
      announceResumed: 'Game resumed.',
      dash: 'Dash',
      weaponDash: 'Dash (Shift)',
      level: 'Level {n}',
      coins: 'Coins to the next level',
      combo: 'Combo ×{n}',
      chooseCard: 'Choose an upgrade',
      chestCard: 'Treasure! Choose one',
      cardLevel: 'Level {n} of {max}',
      orders: 'Orders of the day',
      upgrades: 'Upgrades',
      warnElite: 'Elite ship sighted!',
      warnBoss: 'The galleon is coming!',
      warnVolcano: 'The volcano is about to erupt!',
      bossDown: 'Galleon sunk!',
      fortDown: 'Fort destroyed!',
      portOn: 'Repairing…',
      portEmpty: 'Port out of supplies',
      portHint: 'Slow down to repair',
      hiddenChest: 'Hidden treasure! It is in the water',
      orderDone: 'Order fulfilled! +{n}',
      cards: {
        twinBow: { name: 'Twin bow', text: 'More shots ahead' },
        hotShot: { name: 'Hot shot', text: 'Shots set ships on fire' },
        fastReload: { name: 'Fast reload', text: 'Quicker cannons' },
        fullBattery: { name: 'Full battery', text: 'One more gun per side' },
        hull: { name: 'Reinforced hull', text: 'More health' },
        sails: { name: 'New sails', text: 'Faster, turns better' },
        ram: { name: 'Ram', text: 'Stronger, quicker dash' },
        trailBarrel: { name: 'Trail barrels', text: 'The dash drops barrels' },
        magnet: { name: 'Magnet', text: 'Coins come from farther' },
        carpenter: { name: 'Carpenter', text: 'The hull mends itself' },
        patchUp: { name: 'Patch up', text: 'Repairs 30 now' },
        bounty: { name: 'Bounty', text: '50 points now' },
      },
      crates: { repair: 'Repairs', rapid: 'Dry powder', shield: 'Iron plates', magnet: 'Magnet' },
      objectives: {
        sink: 'Sink {n} ships',
        broadside: 'Sink {n} with broadsides',
        level: 'Reach level {n}',
        fort: 'Destroy a fort',
        chest: 'Open {n} chests',
        barrel: 'Sink {n} with barrels',
        combo: 'Reach combo ×{n}',
        ram: 'Ram and sink {n}',
        untouched: '{n} s without damage',
        boss: 'Sink the galleon',
      },
      chestOne: 'Open a chest',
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
      bestCombo: 'Best combo',
      sunk: 'Ships sunk',
      orders: 'Orders fulfilled',
      cards: 'Upgrades',
      newBest: 'New best for this setup!',
      rankUp: 'New rank: {rank}',
      feat: 'Feat: {feat}',
      ranks: { cabinBoy: 'Cabin boy', sailor: 'Sailor', boatswain: 'Boatswain', captain: 'Captain', commodore: 'Commodore', admiral: 'Admiral' },
      feats: {
        firstBlood: 'First sinking',
        survivor: 'Survived to the end',
        broadsider: '3 sunk by broadside in one match',
        rammer: '2 rammed in one match',
        powderMonkey: '2 sunk with barrels',
        matador: '2 chasers run ashore',
        chain: 'Combo ×5',
        fortBreaker: 'Destroyed a fort',
        treasureHunter: '3 chests in one match',
        galleonSlayer: 'Sank the galleon',
        untouchable: 'Finished with 20 damage or less',
        orders: 'Every order of the day',
        oldSalt: 'Level 8 in one match',
        veteran: '25 matches',
      },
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
      oldRules: 'Old rules',
      feats: 'Feats',
      featsNote: '{done} of {all} feats · rank: {rank}',
      featDone: 'done',
    },
    voyage: {
      adventure: 'Adventure',
      quickBattle: 'Quick Battle',
      announce: 'Voyage started. You are the captain, at the wheel.',
      announceEndRetired: 'Voyage over. Final score: {score}.',
      endRetired: 'Voyage over',
      mateAtWheel: 'A mate took the wheel',
      overboard: 'Pirate overboard!',
      fished: 'Fished back on board',
      elapsed: 'Time at sea',
      retire: 'End voyage',
      confirmRetire: 'End the voyage and keep the score?',
      retireYes: 'End it',
      use: { leaveWheel: 'Leave the wheel', leaveGun: 'Leave the gun', wheel: 'Take the wheel', gun: 'Man the gun', ladder: 'Climb aboard', patch: 'Patch the hole', scoop: 'Fill the bucket', throw: 'Empty the bucket', capstan: 'Drop anchor', weigh: 'Weigh anchor', plank: 'Cross the plank', dive: 'Jump off the board', launch: 'Lower the canoe', embark: 'Get in the canoe', ashore: 'Get out of the canoe', dig: 'Dig', lift: 'Pick up the chest', drop: 'Put the chest down', stow: 'Stow in the hold', rope: 'Cross on the rope', cut: 'Cut the rope', swing: 'Swing across', plunder: 'Plunder the hold', scuttle: 'Scuttle the ship' },
      holed: 'Hole in the hull!',
      patched: 'Hull patched',
      water: 'Water in the hold',
      waterLevel: 'Water in the hold: {pct}%',
      holesOpen: 'Open holes: {n}',
      leakTip: 'Water is coming in: leave the wheel and hammer a plank over the hole',
      bucketTip: 'Fill the bucket at the hatch and empty it over the rail',
      anchored: 'Anchor down',
      weighed: 'Anchor aboard',
      found: 'Chest dug up!',
      stowedChest: 'Treasure in the hold!',
      rowTip: 'Paddle where you want to go; on the sand, get out of the canoe',
      haulTip: "Carry the chest to the ship's hatch",
      rowKeys: 'W A S D paddle · Shift paddles hard · F gets out',
      rowPad: 'Stick paddles · B paddles hard · X gets out',
      knockedOut: 'Knocked out! Back through the barrel',
      parried: 'Parried!',
      attack: 'Strike',
      guard: 'Block',
      shoot: 'Pistol',
      dodge: 'Dodge',
      health: "Pirate's health",
      fightTip: 'Strike three times in a row; block at the right moment to parry',
      fightKeys: 'J strikes · L blocks (L + J shoves) · H dodges · I shoots',
      fightPad: 'RT strikes · LT blocks (LT + RT shoves) · LB dodges · Y shoots',
      boarders: 'Boarders! Cut their ropes',
      grappled: 'Grapnels away!',
      castOff: 'Lines cast off',
      plundered: 'Hold plundered!',
      scuttled: 'She is going down!',
      flopped: 'Missed the jump!',
      grapple: 'Throw grapnels',
      letGo: 'Let her go',
      boardTip: 'Ships held: go to a rope at the rail or swing from the mast',
      swingTip: 'Let go high up, over their deck',
      swingKeys: 'Space lets go of the rope over their deck',
      swingPad: 'A lets go of the rope over their deck',
      reasonFlooded: 'The hold filled with water.',
      tips: {
        helmKeys: 'W A D sail · Space, Q and E fire · V changes the camera',
        footKeys: 'W A S D walk · Shift runs · Space jumps · Tab switches pirate',
        gunKeys: 'Mouse or Q and E aim · Space fires',
        swimKeys: 'Swim to the ladder on the side of the ship',
        helmPad: 'Stick sails · A and triggers fire · R3 changes the camera',
        footPad: 'Stick walks · B runs · A jumps · Back switches pirate',
        gunPad: 'Right stick aims · RT fires',
        swimPad: 'Swim to the ladder on the side of the ship',
      },
      jump: 'Jump',
      fire: 'Fire',
      swap: 'Switch pirate',
      camera: 'Change camera',
      walkStick: 'Walk: pull all the way to run',
      aimStick: 'Aim the gun',
      actions: 'Pirate actions',
      you: 'You are: {kind}',
      kinds: { captain: 'the Captain', brute: 'the Brute', beanpole: 'the Beanpole', oldsalt: 'the Old Salt', cook: 'the Cook', gunner: 'the Gunner', kid: 'the Cabin Girl', skeleton: 'the Skeleton' },
      resultRetired: 'Fair winds!',
      resultSunk: 'Shipwreck!',
      reasonRetired: 'The captain ended the voyage.',
      reasonSunk: 'The ship went down.',
      best: 'Best voyage',
      voyages: 'Voyages',
      sailAgain: 'Sail Again',
      lastAdventure: 'Last adventure: {score} points in {time}',
      guideTitle: 'On an adventure',
      guide: { keys: 'W A S D walk · Shift runs · Space jumps · F uses what is near · Tab switches pirate · V changes the camera', touch: 'On foot the stick walks and the buttons jump, use and switch pirate; drag the sea to look around.', pad: 'X: use · A: jump · B: run · Back: switch pirate · right stick: look' },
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
      title: 'Arrr!',
      description: 'Arrr! — jeu de combat naval en pâte à modeler, façon stop-motion.',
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
      sunkIn: '{score} points en {time} · {reason}',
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
      dash: 'Ruée (éperonne)',
      gamepadDash: 'Y : ruée',
      keyShift: 'Maj',
      ariaDash: 'Ruée',
      mouseHint: 'La souris ne fait que tirer : bouton gauche (proue), central (gauche) et droit (droite).',
      touchHelm: 'Barre (gauche) : pointez vers où naviguer',
      touchCannons: 'Canons (à droite) ; au-dessus, la ruée',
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
      announceScore: '{score} points.',
      announceLowHealth: 'Coque critique ! Santé faible.',
      announceTimeWarning: '{sec} secondes restantes.',
      announceEndTimeUp: 'Temps écoulé. Score final : {score}.',
      announceEndSunk: 'Votre navire a coulé. Score final : {score}.',
      announcePaused: 'Jeu en pause.',
      announceResumed: 'Jeu repris.',
      dash: 'Ruée',
      weaponDash: 'Ruée (Maj)',
      level: 'Niveau {n}',
      coins: 'Pièces avant le prochain niveau',
      combo: 'Combo ×{n}',
      chooseCard: 'Choisissez une amélioration',
      chestCard: 'Trésor ! Choisissez',
      cardLevel: 'Niveau {n} sur {max}',
      orders: 'Ordres du jour',
      upgrades: 'Améliorations',
      warnElite: "Navire d'élite en vue !",
      warnBoss: 'Le galion arrive !',
      warnVolcano: 'Le volcan va entrer en éruption !',
      bossDown: 'Galion coulé !',
      fortDown: 'Fort détruit !',
      portOn: 'Réparation…',
      portEmpty: 'Port à court de matériel',
      portHint: 'Ralentissez pour réparer',
      hiddenChest: 'Trésor caché ! Il est dans l’eau',
      orderDone: 'Ordre accompli ! +{n}',
      cards: {
        twinBow: { name: 'Double proue', text: "Plus de boulets à l'avant" },
        hotShot: { name: 'Boulet rouge', text: 'Les tirs mettent le feu' },
        fastReload: { name: 'Recharge rapide', text: 'Canons plus vifs' },
        fullBattery: { name: 'Pleine batterie', text: 'Un canon de plus par bord' },
        hull: { name: 'Coque renforcée', text: 'Plus de vie' },
        sails: { name: 'Voiles neuves', text: 'Plus rapide et maniable' },
        ram: { name: 'Éperon', text: 'Ruée plus forte et fréquente' },
        trailBarrel: { name: 'Barils de sillage', text: 'La ruée largue des barils' },
        magnet: { name: 'Aimant', text: 'Les pièces viennent de plus loin' },
        carpenter: { name: 'Charpentier', text: 'La coque se répare seule' },
        patchUp: { name: 'Rafistolage', text: 'Répare 30 tout de suite' },
        bounty: { name: 'Butin', text: '50 points tout de suite' },
      },
      crates: { repair: 'Réparation', rapid: 'Poudre sèche', shield: 'Plaques de fer', magnet: 'Aimant' },
      objectives: {
        sink: 'Coulez {n} navires',
        broadside: 'Coulez-en {n} à la bordée',
        level: 'Atteignez le niveau {n}',
        fort: 'Détruisez un fort',
        chest: 'Ouvrez {n} coffres',
        barrel: 'Coulez-en {n} avec des barils',
        combo: 'Atteignez un combo ×{n}',
        ram: 'Éperonnez et coulez-en {n}',
        untouched: '{n} s sans dégâts',
        boss: 'Coulez le galion',
      },
      chestOne: 'Ouvrez un coffre',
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
      bestCombo: 'Meilleur combo',
      sunk: 'Navires coulés',
      orders: 'Ordres accomplis',
      cards: 'Améliorations',
      newBest: 'Nouveau record pour ce réglage !',
      rankUp: 'Nouveau grade : {rank}',
      feat: 'Exploit : {feat}',
      ranks: { cabinBoy: 'Mousse', sailor: 'Matelot', boatswain: "Maître d'équipage", captain: 'Capitaine', commodore: 'Commodore', admiral: 'Amiral' },
      feats: {
        firstBlood: 'Premier naufrage',
        survivor: "A tenu jusqu'au bout",
        broadsider: '3 coulés à la bordée en une partie',
        rammer: '2 éperonnés en une partie',
        powderMonkey: '2 coulés avec des barils',
        matador: '2 poursuivants jetés à la côte',
        chain: 'Combo ×5',
        fortBreaker: 'A détruit un fort',
        treasureHunter: '3 coffres en une partie',
        galleonSlayer: 'A coulé le galion',
        untouchable: 'Partie finie avec 20 dégâts ou moins',
        orders: 'Tous les ordres du jour',
        oldSalt: 'Niveau 8 en une partie',
        veteran: '25 parties',
      },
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
      oldRules: 'Anciennes règles',
      feats: 'Exploits',
      featsNote: '{done} exploits sur {all} · grade : {rank}',
      featDone: 'accompli',
    },
    voyage: {
      adventure: 'Aventure',
      quickBattle: 'Bataille rapide',
      announce: 'Voyage commencé. Vous êtes le capitaine, à la barre.',
      announceEndRetired: 'Voyage terminé. Score final : {score}.',
      endRetired: 'Voyage terminé',
      mateAtWheel: 'Un matelot a pris la barre',
      overboard: 'Un pirate à la mer !',
      fished: 'Repêché et remis à bord',
      elapsed: 'Temps en mer',
      retire: 'Terminer le voyage',
      confirmRetire: 'Terminer le voyage et garder le score ?',
      retireYes: 'Terminer',
      use: { leaveWheel: 'Lâcher la barre', leaveGun: 'Lâcher le canon', wheel: 'Prendre la barre', gun: 'Prendre le canon', ladder: 'Monter à bord', patch: 'Boucher le trou', scoop: 'Remplir le seau', throw: 'Vider le seau', capstan: "Jeter l'ancre", weigh: "Lever l'ancre", plank: 'Traverser la planche', dive: 'Sauter du plongeoir', launch: 'Mettre le canot à l’eau', embark: 'Monter dans le canot', ashore: 'Sortir du canot', dig: 'Creuser', lift: 'Prendre le coffre', drop: 'Poser le coffre', stow: 'Ranger dans la cale', rope: 'Traverser par la corde', cut: 'Couper la corde', swing: 'Se balancer', plunder: 'Piller la cale', scuttle: 'Saborder le navire' },
      holed: 'Trou dans la coque !',
      patched: 'Coque réparée',
      water: 'Eau dans la cale',
      waterLevel: 'Eau dans la cale : {pct} %',
      holesOpen: 'Trous ouverts : {n}',
      leakTip: "L'eau entre : quittez la barre et clouez une planche sur le trou",
      bucketTip: "Remplissez le seau à l'écoutille et videz-le par-dessus bord",
      anchored: 'Ancre au fond',
      weighed: 'Ancre à bord',
      found: 'Coffre déterré !',
      stowedChest: 'Trésor dans la cale !',
      rowTip: 'Pagayez vers où vous voulez aller ; sur le sable, sortez du canot',
      haulTip: "Portez le coffre jusqu'à l'écoutille du navire",
      rowKeys: 'W A S D pagaient · Maj pagaie fort · F sort du canot',
      rowPad: 'Le stick pagaie · B pagaie fort · X sort du canot',
      knockedOut: 'Assommé ! De retour par le tonneau',
      parried: 'Paré !',
      attack: 'Frapper',
      guard: 'Bloquer',
      shoot: 'Pistolet',
      dodge: 'Esquiver',
      health: 'Santé du pirate',
      fightTip: 'Frappez trois fois de suite ; bloquez au bon moment pour parer',
      fightKeys: 'J frappe · L bloque (L + J pousse) · H esquive · I tire',
      fightPad: 'RT frappe · LT bloque (LT + RT pousse) · LB esquive · Y tire',
      boarders: "À l'abordage ! Coupez leurs cordes",
      grappled: 'Grappins lancés !',
      castOff: 'Cordes larguées',
      plundered: 'Cale pillée !',
      scuttled: 'Navire coulé !',
      flopped: 'Saut manqué !',
      grapple: 'Lancer les grappins',
      letGo: 'Lâcher le navire',
      boardTip: 'Navires liés : allez à une corde au bastingage ou balancez-vous du mât',
      swingTip: 'Lâchez en haut, au-dessus de leur pont',
      swingKeys: 'Espace lâche la corde au-dessus de leur pont',
      swingPad: 'A lâche la corde au-dessus de leur pont',
      reasonFlooded: "La cale s'est remplie d'eau.",
      tips: {
        helmKeys: 'W A D naviguent · Espace, Q et E tirent · V change la caméra',
        footKeys: 'W A S D marchent · Maj court · Espace saute · Tab change de pirate',
        gunKeys: 'Souris ou Q et E visent · Espace tire',
        swimKeys: "Nagez jusqu'à l'échelle sur le flanc du navire",
        helmPad: 'Stick navigue · A et gâchettes tirent · R3 change la caméra',
        footPad: 'Stick marche · B court · A saute · Back change de pirate',
        gunPad: 'Stick droit vise · RT tire',
        swimPad: "Nagez jusqu'à l'échelle sur le flanc du navire",
      },
      jump: 'Sauter',
      fire: 'Tirer',
      swap: 'Changer de pirate',
      camera: 'Changer la caméra',
      walkStick: "Marcher : tirez à fond pour courir",
      aimStick: 'Viser le canon',
      actions: 'Actions du pirate',
      you: 'Vous êtes : {kind}',
      kinds: { captain: 'le Capitaine', brute: 'la Brute', beanpole: 'la Grande Perche', oldsalt: 'le Vieux Loup de mer', cook: 'le Coq', gunner: 'le Canonnier', kid: 'la Mousse', skeleton: 'le Squelette' },
      resultRetired: 'Bon vent !',
      resultSunk: 'Naufrage !',
      reasonRetired: 'Le capitaine a terminé le voyage.',
      reasonSunk: 'Le navire a coulé.',
      best: 'Meilleur voyage',
      voyages: 'Voyages',
      sailAgain: 'Reprendre la mer',
      lastAdventure: 'Dernière aventure : {score} points en {time}',
      guideTitle: "En aventure",
      guide: { keys: 'W A S D marchent · Maj court · Espace saute · F utilise ce qui est proche · Tab change de pirate · V change la caméra', touch: 'À pied, le stick marche et les boutons sautent, utilisent et changent de pirate ; faites glisser la mer pour regarder autour.', pad: 'X : utiliser · A : sauter · B : courir · Back : changer de pirate · stick droit : regarder' },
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
      title: 'Arrr!',
      description: 'Arrr! — juego de batalla naval en plastilina estilo stop-motion.',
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
      sunkIn: '{score} puntos en {time} · {reason}',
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
      dash: 'Embestida',
      gamepadDash: 'Y: embestida',
      keyShift: 'Mayús',
      ariaDash: 'Embestida',
      mouseHint: 'El ratón solo dispara: botón izquierdo (proa), central (izquierda) y derecho (derecha).',
      touchHelm: 'Timón (izq.): apunta hacia donde navegar',
      touchCannons: 'Cañones (der.); encima, la embestida',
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
      announceScore: '{score} puntos.',
      announceLowHealth: '¡Casco crítico! Salud baja.',
      announceTimeWarning: 'Quedan {sec} segundos.',
      announceEndTimeUp: 'Tiempo agotado. Puntuación final: {score}.',
      announceEndSunk: 'Tu barco fue hundido. Puntuación final: {score}.',
      announcePaused: 'Juego en pausa.',
      announceResumed: 'Juego reanudado.',
      dash: 'Embestida',
      weaponDash: 'Embestida (Mayús)',
      level: 'Nivel {n}',
      coins: 'Monedas para el próximo nivel',
      combo: 'Combo ×{n}',
      chooseCard: 'Elige una mejora',
      chestCard: '¡Tesoro! Elige una',
      cardLevel: 'Nivel {n} de {max}',
      orders: 'Órdenes del día',
      upgrades: 'Mejoras',
      warnElite: '¡Barco de élite a la vista!',
      warnBoss: '¡Llega el galeón!',
      warnVolcano: '¡El volcán va a entrar en erupción!',
      bossDown: '¡Galeón hundido!',
      fortDown: '¡Fuerte destruido!',
      portOn: 'Reparando…',
      portEmpty: 'Puerto sin material',
      portHint: 'Reduce la velocidad para reparar',
      hiddenChest: '¡Tesoro escondido! Está en el agua',
      orderDone: '¡Orden cumplida! +{n}',
      cards: {
        twinBow: { name: 'Proa doble', text: 'Más balas al frente' },
        hotShot: { name: 'Bala roja', text: 'Los disparos incendian' },
        fastReload: { name: 'Recarga rápida', text: 'Cañones más veloces' },
        fullBattery: { name: 'Batería completa', text: 'Un cañón más por banda' },
        hull: { name: 'Casco reforzado', text: 'Más vida' },
        sails: { name: 'Velas nuevas', text: 'Más rápido y ágil' },
        ram: { name: 'Espolón', text: 'Embestida más fuerte y frecuente' },
        trailBarrel: { name: 'Barriles de estela', text: 'La embestida suelta barriles' },
        magnet: { name: 'Imán', text: 'Las monedas vienen de más lejos' },
        carpenter: { name: 'Carpintero', text: 'El casco se repara solo' },
        patchUp: { name: 'Remiendo', text: 'Repara 30 ahora' },
        bounty: { name: 'Botín', text: '50 puntos ahora' },
      },
      crates: { repair: 'Reparación', rapid: 'Pólvora seca', shield: 'Planchas de hierro', magnet: 'Imán' },
      objectives: {
        sink: 'Hunde {n} barcos',
        broadside: 'Hunde {n} con andanadas',
        level: 'Llega al nivel {n}',
        fort: 'Destruye un fuerte',
        chest: 'Abre {n} cofres',
        barrel: 'Hunde {n} con barriles',
        combo: 'Alcanza combo ×{n}',
        ram: 'Embiste y hunde {n}',
        untouched: '{n} s sin daños',
        boss: 'Hunde el galeón',
      },
      chestOne: 'Abre un cofre',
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
      bestCombo: 'Mejor combo',
      sunk: 'Hundidos',
      orders: 'Órdenes cumplidas',
      cards: 'Mejoras',
      newBest: '¡Nuevo récord con esta configuración!',
      rankUp: 'Nuevo rango: {rank}',
      feat: 'Hazaña: {feat}',
      ranks: { cabinBoy: 'Grumete', sailor: 'Marinero', boatswain: 'Contramaestre', captain: 'Capitán', commodore: 'Comodoro', admiral: 'Almirante' },
      feats: {
        firstBlood: 'Primer hundimiento',
        survivor: 'Sobrevivió hasta el final',
        broadsider: '3 hundidos con andanadas en una partida',
        rammer: '2 embestidos en una partida',
        powderMonkey: '2 hundidos con barriles',
        matador: '2 perseguidores estrellados en la costa',
        chain: 'Combo ×5',
        fortBreaker: 'Destruyó un fuerte',
        treasureHunter: '3 cofres en una partida',
        galleonSlayer: 'Hundió el galeón',
        untouchable: 'Partida terminada con 20 de daño o menos',
        orders: 'Todas las órdenes del día',
        oldSalt: 'Nivel 8 en una partida',
        veteran: '25 partidas',
      },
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
      oldRules: 'Reglas antiguas',
      feats: 'Hazañas',
      featsNote: '{done} de {all} hazañas · rango: {rank}',
      featDone: 'lograda',
    },
    voyage: {
      adventure: 'Aventura',
      quickBattle: 'Batalla rápida',
      announce: 'Viaje iniciado. Eres el capitán y estás al timón.',
      announceEndRetired: 'Viaje terminado. Puntuación final: {score}.',
      endRetired: 'Viaje terminado',
      mateAtWheel: 'Un marinero tomó el timón',
      overboard: '¡Pirata al agua!',
      fished: 'Pescado y de vuelta a bordo',
      elapsed: 'Tiempo de viaje',
      retire: 'Terminar el viaje',
      confirmRetire: '¿Terminar el viaje y guardar la puntuación?',
      retireYes: 'Terminar',
      use: { leaveWheel: 'Soltar el timón', leaveGun: 'Soltar el cañón', wheel: 'Tomar el timón', gun: 'Tomar el cañón', ladder: 'Subir a bordo', patch: 'Tapar el agujero', scoop: 'Llenar el cubo', throw: 'Vaciar el cubo', capstan: 'Echar el ancla', weigh: 'Levar el ancla', plank: 'Cruzar la tabla', dive: 'Saltar del trampolín', launch: 'Bajar la canoa', embark: 'Subir a la canoa', ashore: 'Salir de la canoa', dig: 'Cavar', lift: 'Coger el cofre', drop: 'Soltar el cofre', stow: 'Guardar en la bodega', rope: 'Cruzar por la cuerda', cut: 'Cortar la cuerda', swing: 'Balancearse', plunder: 'Saquear la bodega', scuttle: 'Hundir el barco' },
      holed: '¡Agujero en el casco!',
      patched: 'Casco reparado',
      water: 'Agua en la bodega',
      waterLevel: 'Agua en la bodega: {pct} %',
      holesOpen: 'Agujeros abiertos: {n}',
      leakTip: 'Entra agua: deja el timón y clava una tabla sobre el agujero',
      bucketTip: 'Llena el cubo en la escotilla y vacíalo por la borda',
      anchored: 'Ancla en el fondo',
      weighed: 'Ancla a bordo',
      found: '¡Cofre desenterrado!',
      stowedChest: '¡Tesoro en la bodega!',
      rowTip: 'Rema hacia donde quieras ir; en la arena, sal de la canoa',
      haulTip: 'Lleva el cofre hasta la escotilla del barco',
      rowKeys: 'W A S D reman · Mayús rema fuerte · F sale de la canoa',
      rowPad: 'El stick rema · B rema fuerte · X sale de la canoa',
      knockedOut: '¡Noqueado! De vuelta por el barril',
      parried: '¡Parada!',
      attack: 'Golpear',
      guard: 'Bloquear',
      shoot: 'Pistola',
      dodge: 'Esquivar',
      health: 'Salud del pirata',
      fightTip: 'Golpea tres veces seguidas; bloquea en el momento justo para parar',
      fightKeys: 'J golpea · L bloquea (L + J empuja) · H esquiva · I dispara',
      fightPad: 'RT golpea · LT bloquea (LT + RT empuja) · LB esquiva · Y dispara',
      boarders: '¡Abordaje! Corta sus cuerdas',
      grappled: '¡Garfios lanzados!',
      castOff: 'Cuerdas sueltas',
      plundered: '¡Bodega saqueada!',
      scuttled: '¡Barco a pique!',
      flopped: '¡Salto fallado!',
      grapple: 'Lanzar garfios',
      letGo: 'Soltar el barco',
      boardTip: 'Barcos amarrados: ve a una cuerda en la borda o balancéate desde el mástil',
      swingTip: 'Suelta en lo alto, sobre su cubierta',
      swingKeys: 'Espacio suelta la cuerda sobre su cubierta',
      swingPad: 'A suelta la cuerda sobre su cubierta',
      reasonFlooded: 'La bodega se llenó de agua.',
      tips: {
        helmKeys: 'W A D navegan · Espacio, Q y E disparan · V cambia la cámara',
        footKeys: 'W A S D caminan · Mayús corre · Espacio salta · Tab cambia de pirata',
        gunKeys: 'Ratón o Q y E apuntan · Espacio dispara',
        swimKeys: 'Nada hasta la escalera del costado del barco',
        helmPad: 'Stick navega · A y gatillos disparan · R3 cambia la cámara',
        footPad: 'Stick camina · B corre · A salta · Back cambia de pirata',
        gunPad: 'Stick derecho apunta · RT dispara',
        swimPad: 'Nada hasta la escalera del costado del barco',
      },
      jump: 'Saltar',
      fire: 'Disparar',
      swap: 'Cambiar de pirata',
      camera: 'Cambiar la cámara',
      walkStick: 'Caminar: tira hasta el fondo para correr',
      aimStick: 'Apuntar el cañón',
      actions: 'Acciones del pirata',
      you: 'Eres: {kind}',
      kinds: { captain: 'el Capitán', brute: 'el Bruto', beanpole: 'el Larguirucho', oldsalt: 'el Lobo de Mar', cook: 'el Cocinero', gunner: 'el Artillero', kid: 'la Grumete', skeleton: 'el Esqueleto' },
      resultRetired: '¡Buen viento!',
      resultSunk: '¡Naufragio!',
      reasonRetired: 'El capitán terminó el viaje.',
      reasonSunk: 'El barco se fue a pique.',
      best: 'Mejor viaje',
      voyages: 'Viajes',
      sailAgain: 'Zarpar de nuevo',
      lastAdventure: 'Última aventura: {score} puntos en {time}',
      guideTitle: 'En la aventura',
      guide: { keys: 'W A S D caminan · Mayús corre · Espacio salta · F usa lo que está cerca · Tab cambia de pirata · V cambia la cámara', touch: 'A pie, la palanca camina y los botones saltan, usan y cambian de pirata; arrastra el mar para mirar alrededor.', pad: 'X: usar · A: saltar · B: correr · Back: cambiar de pirata · stick derecho: mirar' },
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
