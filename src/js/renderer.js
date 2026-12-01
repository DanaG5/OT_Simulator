const { ipcRenderer } = require('electron');
const OTGameEngine = require('./js/simulator.js');

let slotsData = Array.from({ length: 16 }, (_, index) => ({
  id: index + 1,
  name: `Tributo ${index + 1}`,
  img: "assets/images/Claudia.png",
  alive: true
}));

let juryData = Array.from({ length: 4 }, (_, index) => ({
  id: index + 1,
  name: `Jurado ${index + 1}`,
  img: "assets/images/Teyou.jpeg"
}));

let engine = null;

function renderGrid() {
  const container = document.getElementById('districts-grid');
  container.innerHTML = slotsData.map(slot => `
    <div class="slot-card">
      <img src="${slot.img}" alt="${slot.name}">
      <span class="slot-name">${slot.name}</span>
      <span class="${slot.alive ? 'slot-status-alive' : 'slot-status-dead'}">
        ${slot.alive ? 'Alive' : 'Dead'}
      </span>
    </div>
  `).join('');

  const juryContainer = document.getElementById('jury-grid');
  if (juryContainer) {
    juryContainer.innerHTML = juryData.map(judge => `
      <div class="slot-card">
        <img src="${judge.img}" alt="${judge.name}">
        <span class="slot-name">${judge.name}</span>
      </div>
    `).join('');
  }
}

function renderFavoriteStep() {
  const simContent = document.getElementById('simulation-content');
  const favData = engine.selectFavorite();
  const tribute = favData.favorite;

  let immunityText = favData.isImmune 
    ? "¡Obtiene <strong>inmunidad</strong> en las nominaciones y voto de calidad en las salvaciones!" 
    : "Es el favorito de la audiencia. A partir de la Gala 9 no hay inmunidad, pero mantiene el voto de calidad.";

  simContent.innerHTML = `
    <!-- Los 3 más votados -->
    <div class="sim-event-card">
      <div class="sim-event-text">Los 3 concursantes más votados por el público son:</div>
      <div class="sim-event-photos" style="margin-top: 10px;">
        ${favData.top3.map(t => `
          <div class="sim-photo-item">
            <img src="${t.img}" alt="${t.name}">
            <span>${t.name}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- Anuncio del Favorito -->
    <div class="sim-event-card" style="border: 2px solid #ff9900;">
      <div class="sim-event-photos">
        <div class="sim-photo-item">
          <img src="${tribute.img}" alt="${tribute.name}" style="border: 2px solid #ff9900;">
          <span style="color: #ff9900; font-weight: bold;">${tribute.name}</span>
        </div>
      </div>
      <div class="sim-event-text">
        ¡El público ha decidido que el <strong>FAVORITO DE LA SEMANA</strong> sea <strong>${tribute.name}</strong>!<br>
        ${immunityText}
      </div>
    </div>
  `;
}

function renderNextGala11Scores() {
  const simContent = document.getElementById('simulation-content');

  // Comprobar si quedan jueces por puntuar
  if (engine.currentJudgeIndex < engine.juryScoresByJudge.length) {
    const judgeData = engine.juryScoresByJudge[engine.currentJudgeIndex];
    engine.currentJudgeIndex++;

    // Calcular clasificación acumulada hasta este juez
    const accumulated = engine.getActiveTributes().map(tribute => {
      let currentTotal = 0;
      for (let i = 0; i < engine.currentJudgeIndex; i++) {
        const evalItem = engine.juryScoresByJudge[i].evaluations.find(e => e.tribute.id === tribute.id);
        if (evalItem) currentTotal += evalItem.score;
      }
      return { tribute, total: currentTotal };
    }).sort((a, b) => b.total - a.total);

    // Crear tarjeta del juez actual
    const card = document.createElement('div');
    card.className = 'sim-event-card';
    card.style.borderLeft = '5px solid #ff9900';
    card.style.marginTop = '20px';

    let evalListHtml = judgeData.evaluations.map(e => `
      <div style="display: flex; align-items: center; justify-content: space-between; margin: 6px 0; background: rgba(255,255,255,0.05); padding: 6px 12px; border-radius: 6px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <img src="${e.tribute.img}" alt="${e.tribute.name}" style="width: 35px; height: 35px; border-radius: 50%; object-fit: cover;">
          <span>${e.tribute.name}</span>
        </div>
        <span style="font-weight: bold; font-size: 16px; color: #ff9900;">${e.score} pts</span>
      </div>
    `).join('');

    let tableHtml = accumulated.map((item, idx) => `
      <div style="display: flex; justify-content: space-between; padding: 4px 8px; font-size: 13px; border-bottom: 1px solid #444;">
        <span><strong>${idx + 1}º</strong> ${item.tribute.name}</span>
        <span style="color: #33cc33; font-weight: bold;">${item.total} pts</span>
      </div>
    `).join('');

    card.innerHTML = `
      <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 12px;">
        <img src="${judgeData.judge.img}" alt="${judgeData.judge.name}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover; border: 2px solid #ff9900;">
        <div>
          <h4 style="margin: 0;">Valoraciones de ${judgeData.judge.name}</h4>
          <span style="font-size: 12px; color: #aaa;">Puntuaciones individuales (7 al 10)</span>
        </div>
      </div>

      ${evalListHtml}

      <div style="margin-top: 15px; background: rgba(0,0,0,0.3); padding: 10px; border-radius: 6px;">
        <h5 style="margin: 0 0 8px 0; text-align: center; color: #aaa;">CLASIFICACIÓN ACUMULADA</h5>
        ${tableHtml}
      </div>
    `;

    simContent.appendChild(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'end' });

  } else {
    // Si ya puntuaron los 4 jueces, resolvemos el Top 3 + Salvado de Profes y dejamos 2 nominados finales
    resolveGala11Finalists();
  }
}

function resolveGala11Finalists() {
  const simContent = document.getElementById('simulation-content');
  const active = engine.getActiveTributes();

  // Ordenar por puntos totales acumulados
  const ranking = active.map(tribute => ({
    tribute,
    total: engine.gala11Scores[tribute.id]
  })).sort((a, b) => b.total - a.total);

  // Top 3 directos
  const top3 = ranking.slice(0, 3).map(r => r.tribute);
  const bottom3 = ranking.slice(3).map(r => r.tribute);

  // Profesores salvan al 4º finalista entre los 3 últimos
  const profSavedIndex = Math.floor(Math.random() * bottom3.length);
  const profSaved = bottom3[profSavedIndex];

  // Los 2 restantes son los nominados que se la juegan con el público en la siguiente gala
  const finalNominees = bottom3.filter(t => t.id !== profSaved.id);
  engine.finalNominees = finalNominees;

  const card = document.createElement('div');
  card.className = 'sim-event-card';
  card.style.border = '2px solid #33cc33';
  card.style.marginTop = '20px';

  card.innerHTML = `
    <h3 style="text-align: center; color: #33cc33;">RESULTADOS GALA 11 - PRIMEROS FINALISTAS</h3>
    
    <div style="margin-top: 15px;">
      <strong>Top 3 del Jurado (Finalistas Directos):</strong>
      <div class="sim-event-photos" style="margin-top: 8px;">
        ${top3.map(t => `
          <div class="sim-photo-item">
            <img src="${t.img}" alt="${t.name}" style="border: 2px solid #33cc33;">
            <span style="color: #33cc33;">${t.name}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <div style="margin-top: 15px;">
      <strong>4º Finalista (Elegido/a por la Academia):</strong>
      <div class="sim-event-photos" style="margin-top: 8px;">
        <div class="sim-photo-item">
          <img src="${profSaved.img}" alt="${profSaved.name}" style="border: 2px solid #33cc33;">
          <span style="color: #33cc33;">${profSaved.name}</span>
        </div>
      </div>
    </div>

    <div style="margin-top: 15px; border-top: 1px solid #444; padding-top: 10px;">
      <strong style="color: #ff3333;">Nominados Finales (Se disputan la 5ª plaza con el público):</strong>
      <div class="sim-event-photos" style="margin-top: 8px;">
        ${finalNominees.map(t => `
          <div class="sim-photo-item">
            <img src="${t.img}" alt="${t.name}" style="border: 2px solid #ff3333;">
            <span style="color: #ff3333;">${t.name}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  simContent.appendChild(card);
  card.scrollIntoView({ behavior: 'smooth', block: 'end' });

  // Cambiamos el paso para que al pulsar 'Proceed' vaya a ACADEMY_STATUS
  currentStep = 'FINAL_NOMINEES';
}

// CONTROL DE FASES EN RENDERER
// Añadimos 'SEMI_SCORES' y 'SEMI_RESOLVE' al flujo cuando sea la gala semifinal (6 concursantes)

function renderNextJudgeScoresStep() {
  const simContent = document.getElementById('simulation-content');
  const data = engine.getNextJudgeScores();

  if (!data) {
    // Ya han puntuado los 4 jueces -> Pasamos al reparto de finalistas
    currentStep = 'SEMI_RESOLVE';
    renderSemiFinalResolution();
    return;
  }

  const card = document.createElement('div');
  card.className = 'sim-event-card';
  card.style.borderLeft = '5px solid #ff9900';
  card.style.marginTop = '20px';

  let html = `
    <div class="sim-event-text" style="font-size: 16px; margin-bottom: 10px;">
      <strong>Puntuaciones de ${data.judge.name}</strong> (${data.judgeIndex}/${data.totalJudges}):
    </div>

    <!-- Notas individuales orden alfabético -->
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 10px; margin-bottom: 15px;">
      ${data.evaluations.map(e => `
        <div style="background: rgba(255,255,255,0.05); padding: 8px; border-radius: 6px; text-align: center;">
          <img src="${e.tribute.img}" alt="${e.tribute.name}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover;">
          <div style="font-size: 12px; margin-top: 4px;">${e.tribute.name}</div>
          <div style="font-size: 18px; font-weight: bold; color: #ff9900; margin-top: 2px;">${e.score} pts</div>
        </div>
      `).join('')}
    </div>

    <hr style="border: 0.5px solid #444; margin: 15px 0;">

    <!-- Tabla de Clasificación Acumulada -->
    <div style="font-weight: bold; margin-bottom: 8px;">Clasificación Acumulada:</div>
    <div style="display: flex; flex-direction: column; gap: 5px;">
      ${data.leaderboard.map((item, index) => `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 12px; background: ${index < 3 ? 'rgba(51, 204, 83, 0.15)' : 'rgba(255,255,255,0.02)'}; border-left: 3px solid ${index < 3 ? '#33cc33' : '#777'}; border-radius: 4px;">
          <span><strong>#${index + 1}</strong> ${item.tribute.name}</span>
          <span style="font-weight: bold; color: ${index < 3 ? '#33cc33' : '#fff'};">${item.total} pts</span>
        </div>
      `).join('')}
    </div>
  `;

  card.innerHTML = html;
  simContent.appendChild(card);
  card.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

// PASO: Anuncio de los 5 Finalistas
function renderSemiFinalResolution() {
  const simContent = document.getElementById('simulation-content');
  const { top3Finalists, profFinalist, publicNominees } = engine.resolveFinalists();

  // Porcentajes para el duelo del público por la 5ª plaza
  const savedPercentage = (Math.floor(Math.random() * 380) / 10 + 51.0).toFixed(1);
  const eliminatedPercentage = (100 - parseFloat(savedPercentage)).toFixed(1);

  // Elegir ganador del público 50/50
  const isFirstSaved = Math.random() > 0.5;
  const publicFinalist = isFirstSaved ? publicNominees[0] : publicNominees[1];
  const eliminated = isFirstSaved ? publicNominees[1] : publicNominees[0];

  eliminated.alive = false; // Queda a las puertas de la final

  const card = document.createElement('div');
  card.className = 'sim-event-card';
  card.style.border = '2px solid #ff9900';
  card.style.marginTop = '20px';

  card.innerHTML = `
    <h3 style="color: #ff9900; text-align: center;">¡RESOLUCIÓN DE FINALISTAS!</h3>

    <!-- 3 Directos por Jurado -->
    <div style="margin-top: 15px;">
      <strong>3 Primeros Finalistas (Jurado):</strong>
      <div class="sim-event-photos" style="margin-top: 8px;">
        ${top3Finalists.map(t => `
          <div class="sim-photo-item">
            <img src="${t.img}" alt="${t.name}" style="border: 2px solid #33cc33;">
            <span style="color: #33cc33; font-weight: bold;">${t.name}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- 4º Finalista Profesores -->
    <div style="margin-top: 20px;">
      <strong>4º Finalista (Academia/Profesores):</strong>
      <div class="sim-event-photos" style="margin-top: 8px;">
        <div class="sim-photo-item">
          <img src="${profFinalist.img}" alt="${profFinalist.name}" style="border: 2px solid #33cc33;">
          <span style="color: #33cc33; font-weight: bold;">${profFinalist.name}</span>
        </div>
      </div>
    </div>

    <!-- 5º Finalista Público -->
    <div style="margin-top: 20px;">
      <strong>5º Finalista (Duelo de la Audiencia):</strong>
      <div class="sim-event-photos" style="margin-top: 8px;">
        <div class="sim-photo-item">
          <img src="${publicFinalist.img}" alt="${publicFinalist.name}" style="border: 2px solid #33cc33;">
          <span style="color: #33cc33; font-weight: bold;">${publicFinalist.name} (${savedPercentage}%)</span>
        </div>
        <div class="sim-photo-item">
          <img src="${eliminated.img}" alt="${eliminated.name}" style="border: 2px solid #ff3333; opacity: 0.5;">
          <span style="color: #ff3333;">${eliminated.name} (${eliminatedPercentage}%)</span>
        </div>
      </div>
    </div>

    <div style="text-align: center; margin-top: 20px; font-weight: bold; color: #33cc33;">
      ¡${eliminated.name} se queda a las puertas de la gran final!
    </div>
  `;

  simContent.appendChild(card);
  card.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

// Abrir modal de edición
document.getElementById('btn-edit').addEventListener('click', (e) => {
  e.preventDefault();
  ipcRenderer.send('open-edit-window', { slots: slotsData, jury: juryData });
});

ipcRenderer.on('update-grid-data', (event, updatedData) => {
  slotsData = updatedData.slots;
  juryData = updatedData.jury;
  renderGrid();
});

//FLUJO
document.getElementById('btn-sim-next').addEventListener('click', (e) => {
  e.preventDefault();
  
  if (currentStep === 'PERFORMANCES') {
    if (engine.nominatedFromPrevious && engine.nominatedFromPrevious.length > 0) {
      currentStep = 'EXPULSION';
      renderExpulsionStep();
    } else {
      currentStep = 'FAVORITE';
      renderFavoriteStep();
    }
  } 
  else if (currentStep === 'EXPULSION') {
    currentStep = 'FAVORITE';
    renderFavoriteStep();
  
  } else if (currentStep === 'FAVORITE') {
    // CASO 1: GALA 12 (Tras la expulsión quedan los 5 finalistas)
    if (engine.getActiveTributes().length === 5) {
      engine.finalNominees = []; // No hay nominados para la siguiente gala
      currentStep = 'ACADEMY_STATUS';
      document.getElementById('simulation-content').innerHTML = '';
      renderAcademyStatus();
    } 
    // CASO 2: GALA 11 (6 concursantes activos sin expulsión previa)
    else if (engine.getActiveTributes().length === 6) {
      currentStep = 'GALA11_SCORES';
      engine.setupGala11Scores();
      document.getElementById('simulation-content').innerHTML = '';
      renderNextGala11Scores();
    } 
    // CASO 3: GALAS NORMALES (Se pasa a la evaluación del jurado)
    else {
      currentStep = 'JURY_EVALUATION';
      engine.setupJuryEvaluations();
      document.getElementById('simulation-content').innerHTML = '';
      renderNextJuryEvaluation();
    }

  } else if (currentStep === 'GALA11_SCORES') {
    renderNextGala11Scores();

  } else if (currentStep === 'JURY_EVALUATION') {
    renderNextJuryEvaluation();
  } else if (currentStep === 'JURY_SUMMARY') {
    currentStep = 'PROF_SAVE';
    engine.setupSavePhases();
    renderProfessorsSave();
  } else if (currentStep === 'PROF_SAVE') {
    currentStep = 'TRIBUTE_VOTES';
    document.getElementById('simulation-content').innerHTML = '';
    renderNextTributeVote();
  } else if (currentStep === 'TRIBUTE_VOTES') {
    renderNextTributeVote();
  } else if (currentStep == 'FINAL_NOMINEES') {
    currentStep = 'ACADEMY_STATUS';
    document.getElementById('simulation-content').innerHTML = '';
    renderAcademyStatus();
  } else if (currentStep === 'ACADEMY_STATUS') {
    engine.nominatedFromPrevious = [...engine.finalNominees];
    engine.galaNumber++;
    currentStep = 'PERFORMANCES';
    document.getElementById('simulation-content').innerHTML = '';
    renderPerformancesStep();
  }
});

// PASO 2: Resultado de la Expulsión (Tras las actuaciones, antes del favorito)
// PASO 2: Expulsión
// PASO 2: Expulsión
function renderExpulsionStep() {
  const simContent = document.getElementById('simulation-content');
  
  // Rescatar los 2 nominados
  const prevNominees = engine.nominatedFromPrevious || [];
  const nominees = engine.tributes.filter(t => 
    prevNominees.some(nom => (nom.id !== undefined ? nom.id : nom) === t.id)
  );

  if (nominees.length < 2) {
    currentStep = 'FAVORITE';
    renderFavoriteStep();
    return;
  }

  // Elegir expulsado (50/50)
  const eliminatedIndex = Math.floor(Math.random() * 2);
  const eliminated = nominees[eliminatedIndex];
  const saved = nominees[1 - eliminatedIndex];

  // Generar porcentaje del salvado entre 51% y 89% (con un decimal para dar realismo)
  const savedPercentage = (Math.floor(Math.random() * 380) / 10 + 51.0).toFixed(1);
  const eliminatedPercentage = (100 - parseFloat(savedPercentage)).toFixed(1);

  eliminated.alive = false;

  simContent.innerHTML = `
    <div class="sim-event-card" style="border: 2px solid #ff3333;">
      <div class="sim-event-text" style="font-size: 16px; margin-bottom: 15px;">
        Concluidas las actuaciones, el público ha decidido con sus votos que...
      </div>

      <div class="sim-event-photos">
        <!-- Salvado/a -->
        <div class="sim-photo-item">
          <img src="${saved.img}" alt="${saved.name}" style="border: 2px solid #33cc33;">
          <span style="color: #33cc33; font-weight: bold;">${saved.name}</span>
          <span style="color: #33cc33; font-size: 18px; font-weight: bold; margin-top: 4px;">${savedPercentage}%</span>
        </div>

        <!-- Expulsado/a -->
        <div class="sim-photo-item">
          <img src="${eliminated.img}" alt="${eliminated.name}" style="border: 2px solid #ff3333; opacity: 0.5;">
          <span style="color: #ff3333; font-weight: bold;">${eliminated.name}</span>
          <span style="color: #ff3333; font-size: 18px; font-weight: bold; margin-top: 4px; opacity: 0.8;">${eliminatedPercentage}%</span>
        </div>
      </div>

      <div class="sim-event-text" style="margin-top: 15px;">
        Con el <strong>${savedPercentage}%</strong> de los votos, <strong>${saved.name}</strong> se salva y continúa en la academia. <strong>${eliminated.name}</strong> (${eliminatedPercentage}%) es el/la expulsado/a de la semana.
      </div>
    </div>
  `;
}

function renderAcademyStatus() {
  const simContent = document.getElementById('simulation-content');
  const allTributes = engine.tributes;
  const finalNominees = engine.finalNominees;

  let html = `
    <div style="text-align: center; margin-bottom: 20px;">
      <h3>Estado de la Academia - Fin de la Gala ${engine.galaNumber}</h3>
      <p style="color: #aaa;">Revisa las fichas de los concursantes antes de avanzar a la siguiente gala.</p>
    </div>
    
    <div class="tributes-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 15px; width: 100%;">
  `;

  allTributes.forEach(tribute => {
    let statusClass = 'status-alive';
    let statusLabel = 'En la Academia';
    let borderColor = '#33cc33';
    let opacity = '1';

    // Comprobar estado del concursante
    if (!tribute.alive) {
      statusClass = 'status-eliminated';
      statusLabel = 'Expulsado/a';
      borderColor = '#555555';
      opacity = '0.4';
    } else if (finalNominees.some(n => n.id === tribute.id)) {
      statusClass = 'status-nominated';
      statusLabel = 'Nominado/a';
      borderColor = '#ff3333';
    }

    html += `
      <div class="tribute-card" style="border: 2px solid ${borderColor}; opacity: ${opacity}; border-radius: 8px; padding: 10px; text-align: center; background: rgba(0,0,0,0.2);">
        <img src="${tribute.img}" alt="${tribute.name}" style="width: 100%; height: 110px; object-fit: cover; border-radius: 6px;">
        <div style="font-weight: bold; margin-top: 8px; font-size: 14px;">${tribute.name}</div>
        <div style="font-size: 11px; margin-top: 4px; color: ${borderColor}; font-weight: bold;">
          ${statusLabel}
        </div>
      </div>
    `;
  });

  html += `</div>`;
  simContent.innerHTML = html;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
// PASO 3: Valoración Individual del Jurado
function renderNextJuryEvaluation() {
  const simContent = document.getElementById('simulation-content');
  const evalData = engine.getNextEvaluation();

  // Si ya se ha valorado a todos los participantes, mostramos la pantalla resumen de nominados
  if (!evalData) {
    currentStep = 'JURY_SUMMARY';
    renderJurySummary();
    return;
  }

  const isNominated = evalData.status === 'NOMINATED';
  const statusColor = isNominated ? '#ff3333' : '#33cc33';
  const statusText = isNominated 
    ? 'Queda <strong>PROPUESTO PARA NOMINACIÓN</strong> y en manos de la Academia.' 
    : '¡<strong>CRUZA LA PASARELA</strong> y continúa en la simulación!';

  const evalCard = document.createElement('div');
  evalCard.className = 'sim-event-card';
  evalCard.style.borderLeft = `5px solid ${statusColor}`;
  evalCard.style.width = '100%';

  evalCard.innerHTML = `
    <div class="sim-event-photos">
      <!-- Juez -->
      <div class="sim-photo-item">
        <img src="${evalData.judge.img}" alt="${evalData.judge.name}">
        <span style="color: #aaa;">${evalData.judge.name} (Jurado)</span>
      </div>
      
      <div style="align-self: center; font-size: 20px; color: #888;">➔</div>

      <!-- Concursante -->
      <div class="sim-photo-item">
        <img src="${evalData.tribute.img}" alt="${evalData.tribute.name}">
        <span>${evalData.tribute.name}</span>
      </div>
    </div>

    <div class="sim-event-text" style="margin-top: 10px;">
      <strong>${evalData.judge.name}</strong> evalúa a <strong>${evalData.tribute.name}</strong>:<br>
      <span style="color: ${statusColor}; font-weight: bold;">${statusText}</span>
    </div>
  `;

  // Se añade al final de la pantalla sin borrar lo anterior
  simContent.appendChild(evalCard);

  // Hace scroll automático hacia abajo para enfocar la nueva valoración revelada
  evalCard.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

 

// Resumen al terminar las valoraciones
function renderJurySummary() {
  const simContent = document.getElementById('simulation-content');
  const nominated = engine.nominatedByJury;

  const summaryCard = document.createElement('div');
  summaryCard.className = 'sim-event-card';
  summaryCard.style.border = '2px dashed #ff3333';
  summaryCard.style.marginTop = '20px';
  summaryCard.style.width = '100%';

  summaryCard.innerHTML = `
    <div class="sim-event-card">
      <div class="sim-event-text">
        El jurado ha terminado sus valoraciones. Los <strong>4 propuestos para nominación</strong> son:
      </div>
      <div class="sim-event-photos" style="margin-top: 15px;">
        ${nominated.map(t => `
          <div class="sim-photo-item">
            <img src="${t.img}" alt="${t.name}" style="border: 2px solid #ff3333;">
            <span style="color: #ff3333;">${t.name}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  simContent.appendChild(summaryCard);
  summaryCard.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

// PASO 5: Salvación del Profesorado
function renderProfessorsSave() {
  const simContent = document.getElementById('simulation-content');
  const saved = engine.professorsSaved;

  const profCard = document.createElement('div');
  profCard.className = 'sim-event-card';
  profCard.style.border = '2px solid #33cc33';
  profCard.style.marginTop = '20px';

  profCard.innerHTML = `
    <div class="sim-event-photos">
      <div class="sim-photo-item">
        <img src="${saved.img}" alt="${saved.name}" style="border: 2px solid #33cc33;">
        <span style="color: #33cc33; font-weight: bold;">${saved.name}</span>
      </div>
    </div>
    <div class="sim-event-text">
      El claustro de profesores decide salvar a <strong>${saved.name}</strong> por su evolución y trabajo en la academia.
    </div>
  `;

  simContent.appendChild(profCard);
  profCard.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

// PASO 6: Votación individual de Compañeros (Acumulativa)
function renderNextTributeVote() {
  const simContent = document.getElementById('simulation-content');
  const voteData = engine.getNextTributeVote();

  // Si ya no quedan más votos por desvelar, mostramos el resultado final
  if (!voteData) {
    currentStep = 'FINAL_NOMINEES';
    renderFinalNomineesSummary();
    return;
  }

  const voteCard = document.createElement('div');
  voteCard.className = 'sim-event-card';
  voteCard.style.borderLeft = voteData.isFavorite ? '5px solid #ff9900' : '5px solid #4a90e2';

  voteCard.innerHTML = `
    <div class="sim-event-photos">
      <!-- Votante -->
      <div class="sim-photo-item">
        <img src="${voteData.voter.img}" alt="${voteData.voter.name}">
        <span>${voteData.voter.name} ${voteData.isFavorite ? '(Fav x2)' : ''}</span>
      </div>
      
      <div style="align-self: center; font-size: 20px; color: #888;">➔</div>

      <!-- Salvado en su pizarra -->
      <div class="sim-photo-item">
        <img src="${voteData.target.img}" alt="${voteData.target.name}">
        <span style="color: #33cc33;">${voteData.target.name}</span>
      </div>
    </div>

    <div class="sim-event-text" style="margin-top: 10px;">
      <strong>${voteData.voter.name}</strong> salva a <strong>${voteData.target.name}</strong>.
    </div>
  `;

  simContent.appendChild(voteCard);
  voteCard.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

// PASO 7: Resultado de la pizarra y los 2 Nominados Definitivos
function renderFinalNomineesSummary() {
  const simContent = document.getElementById('simulation-content');
  const savedByComrades = engine.tributesSaved;
  const finalNominees = engine.finalNominees;

  const summaryCard = document.createElement('div');
  summaryCard.className = 'sim-event-card';
  summaryCard.style.border = '2px solid #ff3333';
  summaryCard.style.marginTop = '20px';

  let tieText = engine.isTieBrokenByFav 
    ? "<br><em>(¡El voto del favorito desempató la salvación!)</em>" 
    : "";

  summaryCard.innerHTML = `
    <div class="sim-event-text" style="margin-bottom: 15px;">
      Los compañeros han salvado a <strong>${savedByComrades.name}</strong>. ${tieText}
    </div>

    <hr style="width: 80%; border: 0.5px solid #555; margin: 10px 0;">

    <div class="sim-event-text" style="color: #ff3333; font-weight: bold; margin-bottom: 10px;">
      NOMINADOS DEFINITIVOS DE LA SEMANA:
    </div>

    <div class="sim-event-photos">
      ${finalNominees.map(n => `
        <div class="sim-photo-item">
          <img src="${n.img}" alt="${n.name}" style="border: 2px solid #ff3333;">
          <span style="color: #ff3333; font-weight: bold;">${n.name}</span>
        </div>
      `).join('')}
    </div>
  `;

  simContent.appendChild(summaryCard);
  summaryCard.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

// INICIAR SIMULACIÓN DESDE EL SETUP
document.getElementById('btn-proceed').addEventListener('click', (e) => {
  e.preventDefault();
  
  document.getElementById('setup-view').classList.add('hidden');
  document.getElementById('simulation-view').classList.remove('hidden');

  engine = new OTGameEngine(slotsData, juryData);
  currentStep = 'PERFORMANCES';
  renderPerformancesStep();
});

// PASO 1: Renderizar TODAS las Actuaciones ininterrumpidas
// PASO 1: Renderizar TODAS las Actuaciones (Grupal + Solos de Nominados + Resto)
function renderPerformancesStep() {
  const simContent = document.getElementById('simulation-content');
  const subTitle = document.getElementById('header-subtitle');
  if (subTitle) subTitle.textContent = `Gala ${engine.galaNumber}`;

  const groupSong = engine.getRandomSong();

  // Obtener los objetos completos de los nominados de la gala anterior
  const prevNominees = engine.nominatedFromPrevious || [];
  const nomineeTributes = engine.tributes.filter(t => 
    prevNominees.some(nom => (nom.id !== undefined ? nom.id : nom) === t.id)
  );

  // Obtener los grupos del resto de concursantes
  const regularGroups = engine.generateGroupings();

  let html = `
    <!-- Canción Grupal -->
    <div class="sim-event-card">
      <div class="sim-event-text">
        Canción Grupal: <strong>"${groupSong.title}"</strong> de ${groupSong.artist}
      </div>
    </div>
  `;

  // 1. Actuaciones de los Nominados (Siempre en Solo)
  if (nomineeTributes.length > 0) {
    nomineeTributes.forEach(tribute => {
      const song = engine.getRandomSong();
      html += `
        <div class="sim-event-card" style="border-left: 4px solid #ff3333;">
          <div class="sim-event-photos">
            <div class="sim-photo-item">
              <img src="${tribute.img}" alt="${tribute.name}">
              <span style="color:#ff3333; font-weight:bold;">${tribute.name}</span>
            </div>
          </div>
          <div class="sim-event-text">
            Actuación de Nominado/a: <strong>"${song.title}"</strong> (${song.artist})
          </div>
        </div>
      `;
    });
  }

  // 2. Actuaciones del resto de grupos (Dúos, Tríos, etc.)
  regularGroups.forEach(g => {
    html += `
      <div class="sim-event-card">
        <div class="sim-event-photos">
          ${g.members.map(m => `
            <div class="sim-photo-item">
              <img src="${m.img}" alt="${m.name}">
              <span>${m.name}</span>
            </div>
          `).join('')}
        </div>
        <div class="sim-event-text">
          Interpretación en ${g.type}: <strong>"${g.song.title}"</strong> (${g.song.artist})
        </div>
      </div>
    `;
  });

  simContent.innerHTML = html;
}

// PASO 2: Renderizar favorito
// PASO 2: Renderizar Top 3 y Favorito
function renderFavoriteStep() {
  const simContent = document.getElementById('simulation-content');
  const favData = engine.selectFavorite();

  let immunityText = favData.isImmune 
    ? "¡Obtiene <strong>inmunidad</strong> en las nominaciones y voto de calidad en las salvaciones!" 
    : "Es el favorito de la audiencia. A partir de la Gala 9 no hay inmunidad, pero mantiene el voto de calidad.";

  simContent.innerHTML = `
    <!-- Los 3 más votados -->
    <div class="sim-event-card">
      <div class="sim-event-text">Los 3 concursantes más votados por el público son:</div>
      <div class="sim-event-photos" style="margin-top: 10px;">
        ${favData.top3.map(t => `
          <div class="sim-photo-item">
            <img src="${t.img}" alt="${t.name}">
            <span>${t.name}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- Anuncio del Favorito -->
    <div class="sim-event-card" style="border: 2px solid #ff9900;">
      <div class="sim-event-photos">
        <div class="sim-photo-item">
          <img src="${favData.favorite.img}" alt="${favData.favorite.name}" style="border: 2px solid #ff9900;">
          <span style="color: #ff9900; font-weight: bold;">${favData.favorite.name}</span>
        </div>
      </div>
      <div class="sim-event-text">
        ¡El público ha decidido que el <strong>FAVORITO DE LA SEMANA</strong> sea <strong>${favData.favorite.name}</strong>!<br>
        ${immunityText}
      </div>
    </div>
  `;
}


document.addEventListener('DOMContentLoaded', renderGrid);