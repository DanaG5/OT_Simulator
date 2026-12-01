const { ipcRenderer } = require('electron');

let currentSlots = [];
let currentJury = [];

ipcRenderer.on('load-cast-data', (event, data) => {
  currentSlots = data.slots;
  currentJury = data.jury;
  
  const editList = document.getElementById('edit-list');
  
  let html = `<h3 style="color:#ff9900; margin-bottom:5px;">Tributos (Participantes)</h3>`;
  
  html += currentSlots.map((slot, i) => `
    <div class="edit-item">
      <label>Tributo ${slot.id}:</label>
      <input type="text" id="edit-tribute-name-${i}" value="${slot.name}" placeholder="Nombre del tributo">
      <input type="file" id="edit-tribute-img-${i}" accept="image/*">
    </div>
  `).join('');

  html += `<h3 style="color:#ff9900; margin: 20px 0 5px 0;">Jurado</h3>`;

  html += currentJury.map((judge, i) => `
    <div class="edit-item">
      <label>Jurado ${judge.id}:</label>
      <input type="text" id="edit-jury-name-${i}" value="${judge.name}" placeholder="Nombre del juez">
      <input type="file" id="edit-jury-img-${i}" accept="image/*">
    </div>
  `).join('');

  editList.innerHTML = html;
});

// Cancelar
document.getElementById('btn-cancel-cast').addEventListener('click', () => {
  ipcRenderer.send('close-edit-window');
});

// Guardar
document.getElementById('btn-save-cast').addEventListener('click', () => {
  try {
    // Guardar Tributos
    currentSlots.forEach((slot, i) => {
      const nameInput = document.getElementById(`edit-tribute-name-${i}`);
      const fileInput = document.getElementById(`edit-tribute-img-${i}`);

      if (nameInput && nameInput.value.trim() !== "") {
        slot.name = nameInput.value.trim();
      }
      if (fileInput && fileInput.files && fileInput.files[0]) {
        slot.img = URL.createObjectURL(fileInput.files[0]);
      }
    });

    // Guardar Jurado
    currentJury.forEach((judge, i) => {
      const nameInput = document.getElementById(`edit-jury-name-${i}`);
      const fileInput = document.getElementById(`edit-jury-img-${i}`);

      if (nameInput && nameInput.value.trim() !== "") {
        judge.name = nameInput.value.trim();
      }
      if (fileInput && fileInput.files && fileInput.files[0]) {
        judge.img = URL.createObjectURL(fileInput.files[0]);
      }
    });

    ipcRenderer.send('save-cast-data', { slots: currentSlots, jury: currentJury });
  } catch (error) {
    console.error("Error al guardar:", error);
  }
});