const SONG_DATABASE = require('../data/songs.json');

class OTGameEngine {
  constructor(tributes, jury) {
    this.tributes = tributes;
    this.jury = jury;
    this.galaNumber = 1;
    this.phase = 'EXPULSION';
    this.nominatedFromPrevious = [];
    this.usedSongs = [];
    this.currentFavorite = null;
    this.lastExpulsionResult = null;
    this.remainingNominees = [];
  }

  // Obtener los tributos que siguen vivos en la academia
  getActiveTributes() {
    return this.tributes.filter(t => t.alive);
  }

  /**
   * Selecciona al favorito del público de la gala actual.
   * - Antes de la Gala 9: Es inmune y desempata en las salvaciones.
   * - A partir de la Gala 9: Mantiene el privilegio de desempate pero pierde la inmunidad.
   */
/**
   * Selecciona el Top 3 de mas votados por el público y determina el favorito.
   */
  selectFavorite() {
    // 1. Obtener los activos
    let candidates = this.getActiveTributes();

    // 2. Excluir a los 2 nominados que venían de la gala anterior
    if (this.nominatedFromPrevious && this.nominatedFromPrevious.length > 0) {
      const nominatedIds = this.nominatedFromPrevious.map(t => t.id);
      candidates = candidates.filter(t => !nominatedIds.includes(t.id));
    }

    // 3. Seleccionar Top 3 y Favorito
    const shuffled = [...candidates].sort(() => 0.5 - Math.random());
    const top3 = shuffled.slice(0, 3);
    const favorite = top3[0];

    // Inmunidad solo hasta la Gala 8 (a partir de la 9 ya no hay inmunidad)
    const isImmune = this.galaNumber < 9;

    this.currentFavorite = {
      favorite: favorite,
      top3: top3,
      isImmune: isImmune
    };

    return this.currentFavorite;
  }

  setupGala12Duets() {
    // Tomamos a los 4 concursantes que ya eran finalistas
    const preFinalists = this.getActiveTributes().filter(t => 
      !this.nominatedFromPrevious.some(nom => nom.id === t.id)
    );

    // Mezclamos y emparejamos 2 y 2
    const shuffled = [...preFinalists].sort(() => 0.5 - Math.random());
    this.gala12Duets = [
      [shuffled[0], shuffled[1]],
      [shuffled[2], shuffled[3]]
    ];
  }

  // Obtener una canción aleatoria
  getRandomSong() {
    const availableSongs = SONG_DATABASE.filter(
        song => !this.usedSongs.some(used => used.title === song.title)
    );
    const pool = availableSongs.length > 0 ? availableSongs : SONG_DATABASE;
    const index = Math.floor(Math.random() * pool.length);
    const selectedSong = pool[index];
    this.usedSongs.push(selectedSong);
    return selectedSong;
  }

  /**
   * Prepara la fase de valoraciones del jurado.
   * Selecciona a 4 nominados de entre los elegibles.
   */
  setupJuryEvaluations() {
    const active = [...this.getActiveTributes()];
    
    // Si hay inmunidad (antes de la Gala 9), el favorito no puede ser nominado
    let eligibleForNomination = active;
    if (this.currentFavorite && this.currentFavorite.isImmune) {
      eligibleForNomination = active.filter(t => t.id !== this.currentFavorite.favorite.id);
    }

    // Barajar elegibles para elegir 4 nominados al azar
    const shuffled = [...eligibleForNomination].sort(() => Math.random() - 0.5);
    const nominatedIds = new Set(shuffled.slice(0, 4).map(t => t.id));

    // Mezclar el orden en el que van a salir a ser valorados los tributos
    const evaluationOrder = [...active].sort(() => Math.random() - 0.5);

    // Generar la lista de valoraciones
    this.juryEvaluations = evaluationOrder.map((tribute, index) => {
      // Asignar un juez al azar de los 4 disponibles
      const judge = this.jury[Math.floor(Math.random() * this.jury.length)];
      const isNominated = nominatedIds.has(tribute.id);

      return {
        tribute: tribute,
        judge: judge,
        status: isNominated ? 'NOMINATED' : 'PASSED' // 'NOMINATED' o 'PASSED' (cruza la pasarela)
      };
    });

    this.currentEvaluationIndex = 0;
    this.nominatedByJury = active.filter(t => nominatedIds.has(t.id));
  }

  /**
   * Obtiene la siguiente valoración individual
   */
  getNextEvaluation() {
    if (this.currentEvaluationIndex < this.juryEvaluations.length) {
      const evalData = this.juryEvaluations[this.currentEvaluationIndex];
      this.currentEvaluationIndex++;
      return evalData;
    }
    return null; // Ya se han valorado todos
  }

  /**
   * Prepara la fase de salvaciones (Profesores + Votación de Compañeros).
   */
  setupSavePhases() {
    const nominated = [...this.nominatedByJury];

    // 1. Salvación de los profesores (1 de los 4)
    const profSavedIndex = Math.floor(Math.random() * nominated.length);
    this.professorsSaved = nominated[profSavedIndex];

    // Quedan 3 nominados pendientes
    this.remainingNominees = nominated.filter(t => t.id !== this.professorsSaved.id);

    // 2. Preparar votaciones de los compañeros (tributos salvados + el salvado por los profesores)
    const active = this.getActiveTributes();
    const voters = active.filter(t => !this.remainingNominees.some(n => n.id === t.id));

    this.tributeVotes = [];
    const voteCounts = {};
    this.remainingNominees.forEach(n => voteCounts[n.id] = 0);

    // Cada votante elige a 1 de los 3 nominados
    voters.forEach(voter => {
      const chosenNominee = this.remainingNominees[Math.floor(Math.random() * this.remainingNominees.length)];
      voteCounts[chosenNominee.id]++;

      this.tributeVotes.push({
        voter: voter,
        target: chosenNominee,
        isFavorite: this.currentFavorite && voter.id === this.currentFavorite.favorite.id
      });
    });

    // 3. Determinar el ganador de la votación
    let maxVotes = -1;
    let winners = [];

    this.remainingNominees.forEach(n => {
      const count = voteCounts[n.id];
      if (count > maxVotes) {
        maxVotes = count;
        winners = [n];
      } else if (count === maxVotes) {
        winners.push(n);
      }
    });

    // En caso de empate, decide el voto del favorito
    if (winners.length > 1 && this.currentFavorite) {
      const favVote = this.tributeVotes.find(v => v.voter.id === this.currentFavorite.favorite.id);
      if (favVote && winners.some(w => w.id === favVote.target.id)) {
        this.tributesSaved = favVote.target;
        this.isTieBrokenByFav = true;
      } else {
        this.tributesSaved = winners[0];
        this.isTieBrokenByFav = false;
      }
    } else {
      this.tributesSaved = winners[0];
      this.isTieBrokenByFav = false;
    }

    // Los 2 nominados definitivos que van a la expulsión
    this.finalNominees = this.remainingNominees.filter(n => n.id !== this.tributesSaved.id);
    this.currentVoteIndex = 0;
  }

  getNextTributeVote() {
    if (this.currentVoteIndex < this.tributeVotes.length) {
      const voteData = this.tributeVotes[this.currentVoteIndex];
      this.currentVoteIndex++;
      return voteData;
    }
    return null;
  }

 setupGala11Scores() {
    // 1. Obtener los 6 concursantes activos ordenados alfabéticamente
    const active = this.getActiveTributes().sort((a, b) => a.name.localeCompare(b.name));
    
    // Inicializar marcador global
    this.gala11Scores = {};
    active.forEach(t => this.gala11Scores[t.id] = 0);

    // 2. Generar notas (del 7 al 10) por cada juez
    this.juryScoresByJudge = this.jury.map(judge => {
      const evaluations = active.map(tribute => {
        const score = Math.floor(Math.random() * 4) + 7; // Nota de 7 a 10
        this.gala11Scores[tribute.id] += score;
        return { tribute, score };
      });

      return { judge, evaluations };
    });

    this.currentJudgeIndex = 0;
  }

 /**
   * Obtiene los objetos de los nominados de la gala anterior.
   */
  getPreviousNominees() {
    if (!this.nominatedFromPrevious) return [];
    return this.tributes.filter(t => this.nominatedFromPrevious.includes(t.id));
  }

  /**
   * Resuelve la expulsión (50/50) entre los nominados previos.
   */
  resolveExpulsion() {

    this.lastExpulsionResult = null;

    const nominees = this.getPreviousNominees();
    if (nominees.length < 2) return null;

    const eliminatedIndex = Math.floor(Math.random() * 2);
    const eliminated = nominees[eliminatedIndex];
    const saved = nominees[1 - eliminatedIndex];

    eliminated.alive = false;

    this.lastExpulsionResult = { eliminated, saved };
    return this.lastExpulsionResult;
  }

  /**
   * Divide los tributos activos en grupos según el número de gala:
   * - Gala 1: Solo dúos
   * - Gala 2: 2 tríos, resto dúos
   * - Gala 3: 1 trío, resto dúos
   * - Gala 4: Solo dúos
   * - Gala 5: 1 solo, resto dúos
   * - Galas 6-8: Mezcla aleatoria de solos y dúos
   * - Galas 9+: Solo actuaciones individuales (solos)
   */
  generateGroupings() {
    const active = [...this.getActiveTributes()];
    
    // Convertimos siempre a array para evitar errores si viene undefined/null
    const prevNominees = this.nominatedFromPrevious || [];

    // Filtramos garantizando la comparación sea por ID (tanto si prevNominees guarda objetos como IDs)
    const regularTributes = active.filter(t => {
      return !prevNominees.some(nom => (nom.id !== undefined ? nom.id : nom) === t.id);
    });
    
    // Mezclamos aleatoriamente la lista para formar parejas/grupos al azar
    regularTributes.sort(() => Math.random() - 0.5);

    const groups = [];

    if (this.galaNumber === 1 || this.galaNumber === 4) {
      // Solo dúos
      while (regularTributes.length >= 2) {
        groups.push({ type: 'Duo', members: [regularTributes.pop(), regularTributes.pop()] });
      }
    } else if (this.galaNumber === 2) {
      // 2 tríos, resto dúos
      if (regularTributes.length >= 6) {
        groups.push({ type: 'Trío', members: [regularTributes.pop(), regularTributes.pop(), regularTributes.pop()] });
        groups.push({ type: 'Trío', members: [regularTributes.pop(), regularTributes.pop(), regularTributes.pop()] });
      }
      while (regularTributes.length >= 2) {
        groups.push({ type: 'Duo', members: [regularTributes.pop(), regularTributes.pop()] });
      }
    } else if (this.galaNumber === 3) {
      // 1 trío, resto dúos
      if (regularTributes.length >= 3) {
        groups.push({ type: 'Trío', members: [regularTributes.pop(), regularTributes.pop(), regularTributes.pop()] });
      }
      while (regularTributes.length >= 2) {
        groups.push({ type: 'Duo', members: [regularTributes.pop(), regularTributes.pop()] });
      }
    } else if (this.galaNumber === 5) {
      // 1 solo, resto dúos
      if (regularTributes.length >= 1) {
        groups.push({ type: 'Solo', members: [regularTributes.pop()] });
      }
      while (regularTributes.length >= 2) {
        groups.push({ type: 'Duo', members: [regularTributes.pop(), regularTributes.pop()] });
      }
    } else if (this.galaNumber === 12) {
      // Gala 12: Cada uno canta su Solo + 2 Dúos con los 4 concursantes
      
      // 1. Añadimos primero los Solos de los 4 concursantes
      regularTributes.forEach(tribute => {
        groups.push({ type: 'Solo', members: [tribute] });
      });

      // 2. Formamos los 2 Dúos mezclando a los 4 concursantes
      const shuffled = [...regularTributes].sort(() => Math.random() - 0.5);
      groups.push({ type: 'Duo', members: [shuffled[0], shuffled[1]] });
      groups.push({ type: 'Duo', members: [shuffled[2], shuffled[3]] });

    } else if (this.galaNumber >= 9) {
      // Todos solos
      while (regularTributes.length > 0) {
        groups.push({ type: 'Solo', members: [regularTributes.pop()] });
      }
    } else {
      // Galas 6 a 8: Mezcla aleatoria de solos y dúos
      while (regularTributes.length > 0) {
        if (regularTributes.length === 1 || Math.random() > 0.5) {
          groups.push({ type: 'Solo', members: [regularTributes.pop()] });
        } else {
          groups.push({ type: 'Duo', members: [regularTributes.pop(), regularTributes.pop()] });
        }
      }
    }

    // Asignar canción a cada grupo
    return groups.map(g => ({
      ...g,
      song: this.getRandomSong()
    }));
  }
}


module.exports = OTGameEngine;