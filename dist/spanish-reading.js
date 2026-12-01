// Each round gives fiction, an explainer, and reporting equal room.
const spanishReadingRounds = [
  [
    ['Cuento', 'Continuidad de los parques', 'Julio Cortázar · Ciudad Seva', '2–3', 'https://ciudadseva.com/texto/continuidad-de-los-parques/'],
    ['Artículo', 'Manija', 'El Gato y La Caja', '7–10', 'https://elgatoylacaja.com/notas/manija'],
    ['Crónica', 'El verdadero peso del mate', 'Revista Anfibia', '5–8', 'https://www.revistaanfibia.com/el-verdadero-peso-del-mate/'],
  ],
  [
    ['Cuento', 'El cautivo', 'Jorge Luis Borges · Ciudad Seva', '1–2', 'https://ciudadseva.com/texto/el-cautivo/'],
    ['Explicador', 'Tormenta de Santa Rosa: mito y realidad', 'Chequeado', '3–5', 'https://chequeado.com/el-explicador/tormenta-de-santa-rosa-entre-el-mito-y-la-realidad-que-dicen-los-datos/'],
    ['Transcripción', 'Las reglas del juego', 'Radio Ambulante', '15–20', 'https://radioambulante.org/transcripcion/las-reglas-del-juego-transcripcion'],
  ],
  [
    ['Cuento', 'Las medias de los flamencos', 'Horacio Quiroga · Ciudad Seva', '5–7', 'https://ciudadseva.com/texto/las-medias-de-los-flamencos/'],
    ['Explicador', 'Por qué se producen los incendios en el Delta', 'Chequeado', '4–6', 'https://chequeado.com/el-explicador/incendios-en-el-delta-por-que-se-producen-y-cuales-son-los-principales-factores-que-influyen/'],
    ['Artículo', 'Tita Merello, artista fundamental de nuestra cultura', 'Secretaría de Cultura', '3–5', 'https://www.argentina.gob.ar/noticias/tita-merello-artista-fundamental-de-nuestra-cultura-0'],
  ],
  [
    ['Cuento', 'Casa tomada', 'Julio Cortázar · Ciudad Seva', '6–9', 'https://ciudadseva.com/texto/casa-tomada/'],
    ['Explicador', 'Boleta única: qué es y dónde se usa', 'Chequeado', '5–7', 'https://chequeado.com/el-explicador/boleta-unica-que-es-que-pros-y-contras-se-le-atribuyen-y-donde-se-usa/'],
    ['Crónica', 'Rosario, aquella noche que ya fue', 'Revista Anfibia', '8–12', 'https://www.revistaanfibia.com/rosario-aquella-noche-que-ya-fue/'],
  ],
  [
    ['Cuento', 'La soga', 'Silvina Ocampo · Ciudad Seva', '2–3', 'https://ciudadseva.com/texto/la-soga/'],
    ['Artículo', 'El mate', 'Argentina.gob.ar', '2–4', 'https://www.argentina.gob.ar/pais/mate'],
    ['Transcripción', 'A seis mil metros de altura', 'Radio Ambulante', '15–20', 'https://radioambulante.org/transcripcion/a-seis-mil-metros-de-altura-transcripcion'],
  ],
  [
    ['Cuento', 'Postrimerías', 'Adolfo Bioy Casares · Ciudad Seva', '1–2', 'https://ciudadseva.com/texto/postrimerias/'],
    ['Artículo', 'Día de los Ferrocarriles', 'Argentina.gob.ar', '2–4', 'https://www.argentina.gob.ar/noticias/30-de-agosto-de-1857-dia-de-los-ferrocarriles'],
    ['Artículo', 'El arte hecho cuerpo', 'Cenital', '6–10', 'https://cenital.com/el-arte-hecho-cuerpo/'],
  ],
  [
    ['Cuento', 'El loro pelado', 'Horacio Quiroga · Ciudad Seva', '5–7', 'https://ciudadseva.com/texto/el-loro-pelado/'],
    ['Ensayo', 'Creencias y emociones', 'El Gato y La Caja', '5–8', 'https://elgatoylacaja.com/libros/pensar-con-otros/tenemos-creencias-y-emocionestenemos-creencias-y-emociones'],
    ['Artículo', 'Astor Piazzolla: el tango como lenguaje universal', 'Secretaría de Cultura', '3–5', 'https://www.argentina.gob.ar/noticias/astor-piazzolla-el-tango-como-lenguaje-universal'],
  ],
  [
    ['Cuento', 'La voz', 'Silvina Ocampo · Ciudad Seva', '3–5', 'https://ciudadseva.com/texto/la-voz-ocampo/'],
    ['Explicador', 'Voto afirmativo, en blanco, nulo y recurrido', 'Chequeado', '4–6', 'https://chequeado.com/el-explicador/elecciones-2025-que-se-considera-voto-afirmativo-en-blanco-nulo-y-recurrido-con-la-boleta-unica-de-papel/'],
    ['Crónica', 'Tony Montana flota en el Paraná', 'Revista Anfibia', '10–15', 'https://www.revistaanfibia.com/rosario-tony-montana-flota-en-el-parana/'],
  ],
];

const spanishReadings = spanishReadingRounds.flat();
const spanishReadingStart = Date.parse('2026-11-29');
const readingDayMs = 86_400_000;

function readingFor(card, date) {
  const {length} = card.items;
  if (!length) return undefined;
  const dayIndex = (Date.parse(date) - spanishReadingStart) / readingDayMs;
  const index = ((dayIndex + ((card.offset ?? 0) % length)) % length + length) % length;
  return card.items[index];
}

function readingMeta(item) {
  return [item.kind, item.source, item.minutes && `${item.minutes} min aprox.`].filter(Boolean).join(' · ');
}

function renderReadingCard(card, head) {
  const item = readingFor(card, day());
  const edit = `<button type="button" class="text-button" data-edit="reading-pool" data-card="${esc(card.id)}">Editar lecturas</button>`;
  if (!item) return `${head(edit)}<p class="empty">Todavía no hay lecturas.</p>`;
  return `${head(edit)}
    <div class="spanish-reading-content">
      <div class="spanish-reading-pick" aria-live="polite" aria-atomic="true">
        <h3 data-spanish-reading-pick>${esc(item.title)}</h3>
        <p data-spanish-reading-meta>${esc(readingMeta(item))}</p>
      </div>
      <div class="spanish-reading-actions">
        <a class="primary" data-spanish-reading-link href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Leer ↗</a>
        ${card.items.length > 1 ? `<button type="button" class="text-button" data-next-spanish-reading data-card="${esc(card.id)}">Otra lectura</button>` : ''}
      </div>
    </div>`;
}

function advanceSpanishReading(card, section) {
  if (!card || card.items.length < 2) return;
  card.offset = (((card.offset ?? 0) % card.items.length) + 1) % card.items.length;
  save();
  const item = readingFor(card, day());
  section.querySelector('[data-spanish-reading-pick]').textContent = item.title;
  section.querySelector('[data-spanish-reading-meta]').textContent = readingMeta(item);
  section.querySelector('[data-spanish-reading-link]').href = item.url;
}

function editReadingPool(card) {
  const editor = portalEditor('Editar lecturas', `<div lang="es-AR" class="reading-pool">
    <button type="button" class="text-button" data-edit-reading>+ Añadir lectura</button>
    ${card.items.length ? `<ul>${card.items.map(item => `<li>
      <span><strong>${esc(item.title)}</strong><small>${esc(readingMeta(item))}</small></span>
      <button type="button" class="text-button" data-edit-reading="${esc(item.id)}" aria-label="Editar ${esc(item.title)}">Editar</button>
    </li>`).join('')}</ul>` : ''}
  </div>`, () => {}, 'Listo');
  editor.querySelector('.reading-pool').addEventListener('click', event => {
    const button = event.target.closest('[data-edit-reading]');
    if (button) editReading(card, card.items.find(item => item.id === button.dataset.editReading));
  });
}

function editReading(card, item) {
  const returnToPool = () => { save(); render(); editReadingPool(card); };
  const editor = portalEditor(item ? 'Editar lectura' : 'Añadir lectura', `<div lang="es-AR">
    <button type="button" class="text-button" data-return-pool>← Lecturas</button>
    ${field('Título', 'readingTitle', item?.title)}
    ${field('Enlace', 'readingURL', item?.url)}
    ${optionalField('Fuente', 'readingSource', item?.source)}
    ${optionalField('Tipo', 'readingKind', item?.kind)}
    ${optionalField('Minutos aproximados', 'readingMinutes', item?.minutes)}
    ${item ? '<button type="button" class="text-button nyc-delete" data-remove-reading>Eliminar lectura</button>' : ''}
  </div>`, fields => {
    const title = fields.readingTitle.value.trim();
    const url = fields.readingURL.value.trim();
    if (!title || !safeURL(url)) {
      toast('Ingresá un título y un enlace válido.');
      return false;
    }
    const data = {id: item?.id ?? uid(), title, url, source: fields.readingSource.value.trim(),
      kind: fields.readingKind.value.trim(), minutes: fields.readingMinutes.value.trim()};
    if (item) Object.assign(item, data);
    else card.items.push(data);
    returnToPool();
    return false;
  }, 'Guardar');
  editor.querySelector('[data-return-pool]').addEventListener('click', () => editReadingPool(card));
  editor.querySelector('[data-remove-reading]')?.addEventListener('click', async () => {
    if (!await confirmHqAction('¿Eliminar esta lectura?', 'Eliminar')) return;
    card.items = card.items.filter(reading => reading !== item);
    returnToPool();
  });
}
