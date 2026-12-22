// MindSpace — in-chat toolkit.
//
// Tap-based tools for people who don't want to type (or can't find the
// words): a mood check-in, paced breathing, 5-4-3-2-1 grounding, private
// writing prompts, a "spot the thinking trap" exercise, a little-wins
// checklist and a this-or-that brain break.
//
// Design rules, on purpose:
//  * Everything runs in the browser. No tool needs the server or an AI
//    model, so they keep working when the model is down or rate-limited.
//  * Nothing is stored. State lives in the card and disappears with it.
//  * Nothing leaves the card unless the person presses a "Share" / "Talk
//    about it" button. That text is then sent exactly like a typed message,
//    so it goes through the same risk screening as everything else.
//  * Built only with createElement/textContent, never innerHTML, so what a
//    person types into a tool can't turn into markup.
//
// Copy: English and Spanish are written out here; other languages fall back
// to English until they are translated and reviewed (same policy as the rest
// of the app, see assets/i18n.js).
(function () {
  const S = {
    en: {
      close: 'Close', done: 'Done', skip: 'Skip', next: 'Next', again: 'Again', start: 'Start', stop: 'Stop',
      talk_about_it: 'Talk about it', try_tool: 'Try a tool', share: 'Share with {name}', clear: 'Clear', sent: 'Sent',
      menu_title: 'What would help right now?',
      tools_all: 'Tools',
      tiles: {
        talk: ['💬', 'Just talk', "say what's on your mind"],
        checkin: ['😊', 'Check in', 'a 20-second mood check'],
        breathe: ['🌬️', 'Breathe', 'one slow minute'],
        ground: ['🖐️', 'Ground me', '5-4-3-2-1 senses'],
        write: ['✍️', 'Write it out', 'a private prompt'],
        untangle: ['🧩', 'Untangle a thought', 'spot the trap'],
        wins: ['⭐', 'Little wins', "tick what's true today"],
        distract: ['🎲', 'Distract me', 'a this-or-that break'],
      },
      ci_title: 'Quick check-in',
      ci_q1: 'How are you feeling right now?',
      ci_q2: 'Anything closer? Tap any that fit.',
      faces: ['Really rough', 'Not great', 'Okay', 'Pretty good', 'Great'],
      feelings: ['Stressed', 'Anxious', 'Sad', 'Angry', 'Lonely', 'Tired', 'Numb', 'Overwhelmed', 'Okay', 'Calm', 'Hopeful', 'Happy'],
      ci_r: [
        "That sounds really heavy, and I'm glad you said so. You don't have to carry it alone.",
        "\"Not great\" is a real answer. It's okay to say it out loud.",
        'Okay is okay. Sometimes that is enough for now.',
        'Good to hear. It can help to notice what is helping.',
        'Love that. Hold onto it for a minute.',
      ],
      ci_say: "Right now I'm feeling {mood}.",
      faces_say: ['really rough', 'not great', 'okay', 'pretty good', 'great'],
      ci_help: 'If it ever feels like too much:',
      br_title: 'One slow minute',
      br_intro: 'In through your nose, out slowly through your mouth. Follow the circle.',
      br_ready: 'Ready when you are',
      br_in: 'Breathe in…', br_out: 'Breathe out slowly…',
      br_cycle: 'Breath {n} of {total}',
      br_done: "That's a minute just for you. Notice how your shoulders feel.",
      gr_title: '5-4-3-2-1 grounding',
      gr_hint: 'Tap a dot each time you find one.',
      gr_steps: [
        ['5', 'Look around. Find 5 things you can see.'],
        ['4', 'Find 4 things you can feel: your feet on the floor, your sleeves, the chair.'],
        ['3', 'Listen. Find 3 things you can hear.'],
        ['2', 'Find 2 things you can smell, or 2 smells you like.'],
        ['1', 'Notice 1 thing you can taste.'],
      ],
      gr_done: "You're here, right now, in this room. That's grounding.",
      wr_title: 'Write it out',
      wr_note: 'Stays on this device. Nothing is sent unless you press the button below.',
      wr_placeholder: 'Start typing…',
      wr_another: 'Another prompt',
      wr_prompts: [
        "What's taking up the most space in your head right now?",
        'What would you say to a friend who felt exactly like this?',
        'One thing that went okay today, even if it was small:',
        'What do you need most right now?',
        "Is there something you're carrying that isn't all yours to carry?",
        'Finish the sentence: right now I feel ___ because ___.',
        'What has helped, even a little, the last time things felt like this?',
        'What would a gentler version of today look like?',
      ],
      wr_say: 'I wrote this just now: "{text}"',
      un_title: 'Untangle a thought',
      un_q1: "What's the thought that keeps looping?",
      un_ph1: 'e.g. I always mess everything up',
      un_q2: 'Does it sound like one of these?',
      un_traps: [
        ['All or nothing', 'Words like always, never, totally, ruined.'],
        ['Mind reading', 'Being sure you know what others think of you.'],
        ['Worst case', 'Jumping to the biggest, scariest ending.'],
        ["It's all on me", "Taking the blame for things that aren't only yours."],
        ['Feeling = fact', '"I feel stupid" turning into "I am stupid".'],
        ['Harsh shoulds', 'Rules like "I should be fine by now".'],
      ],
      un_none: 'None of these',
      un_trap_note: 'Thoughts like this are really common. Noticing the pattern loosens it a little.',
      un_q3: 'What would you say to a friend who had this exact thought?',
      un_ph3: 'Write it the way you would say it to them',
      un_thought: 'The thought', un_pattern: 'The pattern', un_kinder: 'A kinder take',
      un_say: 'A thought I keep getting stuck on: "{thought}". A kinder way to see it might be: "{kinder}"',
      wn_title: 'Little wins today',
      wn_sub: 'Tap everything that is true. Tiny counts.',
      wn_items: [
        ['💧', 'Drank some water'], ['🍎', 'Ate something'], ['🌤️', 'Got some fresh air'], ['🚶', 'Moved my body'],
        ['💬', 'Talked to someone'], ['😴', 'Rested a bit'], ['🎧', 'Did something I like'], ['🤝', 'Asked for help'],
        ['✨', 'Showed up, even tired'],
      ],
      wn_c0: 'Tap what is true for you today.',
      wn_c1: 'That counts. Small things are still things.',
      wn_c3: "That's a lot of looking after yourself. For real.",
      wn_say: 'Things I managed today: {list}.',
      ds_title: 'Brain break',
      ds_sub: 'This or that. No wrong answers.',
      ds_pairs: [
        ['Pizza', 'Tacos'], ['Beach', 'Mountains'], ['Rain', 'Sunshine'], ['Early bird', 'Night owl'],
        ['Movies', 'Music'], ['Dogs', 'Cats'], ['Sweet', 'Salty'], ['Hoodie', 'T-shirt'],
        ['Summer', 'Winter'], ['Books', 'Games'], ['Texting', 'Calling'], ['Road trip', 'Staycation'],
        ['Pancakes', 'Waffles'], ['Fly', 'Be invisible'], ['Quiet night in', 'Out with friends'], ['Window seat', 'Aisle seat'],
      ],
      ds_react: ['Nice pick.', 'Good choice.', 'Solid pick.', 'Fair enough.', 'Great one.'],
      ds_progress: '{n} of {total}',
      ds_done: 'Brain break done. Feel anything shift, even a little?',
      fu: [
        ['That helps', 'That helps, thanks.'],
        ['Not really', 'Not really.'],
        ["I don't know what to say", "I don't know what to say."],
      ],
    },

    es: {
      close: 'Cerrar', done: 'Listo', skip: 'Saltar', next: 'Siguiente', again: 'Otra vez', start: 'Empezar', stop: 'Parar',
      talk_about_it: 'Hablar de esto', try_tool: 'Probar una herramienta', share: 'Compartir con {name}', clear: 'Borrar', sent: 'Enviado',
      menu_title: '¿Qué te ayudaría ahora mismo?',
      tools_all: 'Herramientas',
      tiles: {
        talk: ['💬', 'Solo hablar', 'cuéntame lo que piensas'],
        checkin: ['😊', 'Cómo estoy', 'un chequeo de 20 segundos'],
        breathe: ['🌬️', 'Respirar', 'un minuto despacio'],
        ground: ['🖐️', 'Anclarme', 'los sentidos 5-4-3-2-1'],
        write: ['✍️', 'Escribirlo', 'una pregunta privada'],
        untangle: ['🧩', 'Desenredar un pensamiento', 'detecta la trampa'],
        wins: ['⭐', 'Pequeños logros', 'marca lo que fue cierto hoy'],
        distract: ['🎲', 'Distráeme', 'un descanso de elegir'],
      },
      ci_title: 'Chequeo rápido',
      ci_q1: '¿Cómo te sientes ahora mismo?',
      ci_q2: '¿Algo más cercano? Toca las que encajen.',
      faces: ['Muy mal', 'No muy bien', 'Normal', 'Bastante bien', 'Muy bien'],
      feelings: ['Estresado/a', 'Ansioso/a', 'Triste', 'Enojado/a', 'Solo/a', 'Cansado/a', 'Vacío/a', 'Abrumado/a', 'Normal', 'Tranquilo/a', 'Con esperanza', 'Contento/a'],
      ci_r: [
        'Suena muy pesado, y me alegra que lo digas. No tienes que cargarlo solo/a.',
        '"No muy bien" es una respuesta válida. Está bien decirlo en voz alta.',
        'Normal está bien. A veces es suficiente por ahora.',
        'Qué bueno. Puede ayudar fijarte en qué te está ayudando.',
        'Qué bien. Quédate con eso un momento.',
      ],
      ci_say: 'Ahora mismo me siento {mood}.',
      faces_say: ['muy mal', 'no muy bien', 'normal', 'bastante bien', 'muy bien'],
      ci_help: 'Si alguna vez se siente demasiado:',
      br_title: 'Un minuto despacio',
      br_intro: 'Inhala por la nariz y exhala despacio por la boca. Sigue el círculo.',
      br_ready: 'Cuando quieras',
      br_in: 'Inhala…', br_out: 'Exhala despacio…',
      br_cycle: 'Respiración {n} de {total}',
      br_done: 'Ese fue un minuto solo para ti. Fíjate cómo sientes los hombros.',
      gr_title: 'Anclaje 5-4-3-2-1',
      gr_hint: 'Toca un punto cada vez que encuentres uno.',
      gr_steps: [
        ['5', 'Mira a tu alrededor. Encuentra 5 cosas que puedas ver.'],
        ['4', 'Encuentra 4 cosas que puedas sentir: tus pies en el suelo, tus mangas, la silla.'],
        ['3', 'Escucha. Encuentra 3 cosas que puedas oír.'],
        ['2', 'Encuentra 2 cosas que puedas oler, o 2 olores que te gusten.'],
        ['1', 'Fíjate en 1 cosa que puedas saborear.'],
      ],
      gr_done: 'Estás aquí, ahora mismo, en este lugar. Eso es anclarse.',
      wr_title: 'Escribirlo',
      wr_note: 'Se queda en este dispositivo. No se envía nada a menos que pulses el botón de abajo.',
      wr_placeholder: 'Empieza a escribir…',
      wr_another: 'Otra pregunta',
      wr_prompts: [
        '¿Qué es lo que más espacio ocupa en tu cabeza ahora mismo?',
        '¿Qué le dirías a un amigo que se sintiera exactamente así?',
        'Una cosa que salió bien hoy, aunque sea pequeña:',
        '¿Qué necesitas más ahora mismo?',
        '¿Cargas con algo que no es todo tuyo?',
        'Completa la frase: ahora mismo me siento ___ porque ___.',
        '¿Qué te ayudó, aunque fuera un poco, la última vez que te sentiste así?',
        '¿Cómo sería una versión más amable de hoy?',
      ],
      wr_say: 'Acabo de escribir esto: "{text}"',
      un_title: 'Desenredar un pensamiento',
      un_q1: '¿Cuál es el pensamiento que da vueltas una y otra vez?',
      un_ph1: 'p. ej. Siempre lo arruino todo',
      un_q2: '¿Se parece a alguno de estos?',
      un_traps: [
        ['Todo o nada', 'Palabras como siempre, nunca, totalmente, arruinado.'],
        ['Leer la mente', 'Estar seguro/a de lo que los demás piensan de ti.'],
        ['Lo peor', 'Saltar al final más grande y más aterrador.'],
        ['Todo es culpa mía', 'Culparte de cosas que no son solo tuyas.'],
        ['Sentir = hecho', '"Me siento tonto/a" se convierte en "soy tonto/a".'],
        ['Deberías duros', 'Reglas como "ya debería estar bien".'],
      ],
      un_none: 'Ninguno de estos',
      un_trap_note: 'Pensamientos así son muy comunes. Notar el patrón lo afloja un poco.',
      un_q3: '¿Qué le dirías a un amigo que tuviera exactamente este pensamiento?',
      un_ph3: 'Escríbelo como se lo dirías a él o ella',
      un_thought: 'El pensamiento', un_pattern: 'El patrón', un_kinder: 'Una mirada más amable',
      un_say: 'Un pensamiento en el que me quedo atascado/a: "{thought}". Una forma más amable de verlo podría ser: "{kinder}"',
      wn_title: 'Pequeños logros de hoy',
      wn_sub: 'Toca todo lo que sea cierto. Lo pequeño cuenta.',
      wn_items: [
        ['💧', 'Bebí agua'], ['🍎', 'Comí algo'], ['🌤️', 'Tomé aire fresco'], ['🚶', 'Moví el cuerpo'],
        ['💬', 'Hablé con alguien'], ['😴', 'Descansé un poco'], ['🎧', 'Hice algo que me gusta'], ['🤝', 'Pedí ayuda'],
        ['✨', 'Aparecí, aun cansado/a'],
      ],
      wn_c0: 'Toca lo que fue cierto para ti hoy.',
      wn_c1: 'Eso cuenta. Las cosas pequeñas siguen siendo cosas.',
      wn_c3: 'Eso es mucho cuidarte. De verdad.',
      wn_say: 'Cosas que logré hoy: {list}.',
      ds_title: 'Descanso mental',
      ds_sub: 'Esto o aquello. No hay respuestas incorrectas.',
      ds_pairs: [
        ['Pizza', 'Tacos'], ['Playa', 'Montañas'], ['Lluvia', 'Sol'], ['Madrugador/a', 'Noctámbulo/a'],
        ['Películas', 'Música'], ['Perros', 'Gatos'], ['Dulce', 'Salado'], ['Sudadera', 'Camiseta'],
        ['Verano', 'Invierno'], ['Libros', 'Juegos'], ['Mensajes', 'Llamadas'], ['Viaje por carretera', 'Quedarme en casa'],
        ['Panqueques', 'Waffles'], ['Volar', 'Ser invisible'], ['Noche tranquila en casa', 'Salir con amigos'], ['Ventana', 'Pasillo'],
      ],
      ds_react: ['Buena elección.', 'Muy bien.', 'Elección sólida.', 'Justo.', 'Buena esa.'],
      ds_progress: '{n} de {total}',
      ds_done: 'Descanso terminado. ¿Cambió algo, aunque sea un poco?',
      fu: [
        ['Me ayuda', 'Me ayuda, gracias.'],
        ['No mucho', 'No mucho.'],
        ['No sé qué decir', 'No sé qué decir.'],
      ],
    },
  };

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  function shuffled(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function create(opts) {
    const langKey = S[opts.lang] ? opts.lang : 'en';
    const L = S[langKey];
    const E = S.en;
    const thread = opts.thread;
    const name = opts.guideName || 'Sol';
    const get = (k) => (L[k] !== undefined ? L[k] : E[k]);
    const tr = (k, vars) => {
      let s = String(get(k) !== undefined ? get(k) : k);
      if (vars) for (const key of Object.keys(vars)) s = s.split('{' + key + '}').join(vars[key]);
      return s;
    };
    const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const btn = (label, kind, onClick, extra) =>
      h('button', Object.assign({ class: 'tbtn ' + (kind || 'ghost'), type: 'button', onclick: onClick }, extra || {}), label);
    const setBody = (body, nodes, cardEl) => {
      body.replaceChildren(...nodes);
      body.classList.remove('swap');
      void body.offsetWidth; // restart the fade-in
      body.classList.add('swap');
      if (cardEl) opts.scroll(cardEl);
    };

    // Send text as if the person had typed it. Returns true if it was sent.
    const say = (text) => !!opts.say(text);

    /* ------------------------------ card shell ------------------------------ */
    function card(id, icon, title, build) {
      const prev = thread.querySelector('.tcard[data-tool="' + id + '"]');
      if (prev) { if (prev._destroy) prev._destroy(); prev.remove(); }
      const cleanups = [];
      const destroy = () => cleanups.splice(0).forEach((f) => f());
      const body = h('div', { class: 'tbody swap' });
      const el = h('section', { class: 'tcard', 'data-tool': id, 'aria-label': title },
        h('header', { class: 'thead' },
          h('span', { class: 'ticon', 'aria-hidden': 'true' }, icon),
          h('h2', { class: 'ttitle' }, title),
          h('button', { class: 'tclose', type: 'button', 'aria-label': tr('close'), title: tr('close'), onclick: () => { destroy(); el.remove(); } }, '✕')),
        body);
      el._destroy = destroy;
      thread.append(el);
      build(body, { cleanup: (f) => cleanups.push(f), el });
      opts.scroll(el);
      return el;
    }

    /* -------------------------------- check-in ------------------------------- */
    function checkin() {
      const icons = ['😣', '😕', '😐', '🙂', '😄'];
      return card('checkin', '😊', tr('ci_title'), (body, { el }) => {
        const state = { score: 0, feelings: [] };
        const faces = get('faces');

        function stepFace() {
          setBody(body, [
            h('p', { class: 'tq' }, tr('ci_q1')),
            h('div', { class: 'faces', role: 'group', 'aria-label': tr('ci_q1') },
              faces.map((label, i) => h('button', { class: 'face', type: 'button', onclick: () => { state.score = i + 1; stepFeel(); } },
                h('span', { class: 'fe', 'aria-hidden': 'true' }, icons[i]), h('span', { class: 'fl' }, label)))),
          ], el);
        }

        function stepFeel() {
          const chosen = new Set();
          const chips = get('feelings').map((label) => {
            const b = h('button', { class: 'chip toggle', type: 'button', 'aria-pressed': 'false' }, label);
            b.addEventListener('click', () => {
              const on = !chosen.has(label);
              if (on) chosen.add(label); else chosen.delete(label);
              b.setAttribute('aria-pressed', String(on));
            });
            return b;
          });
          const finish = () => { state.feelings = Array.from(chosen); stepResult(); };
          setBody(body, [
            h('p', { class: 'tq' }, tr('ci_q2')),
            h('div', { class: 'chips wrap' }, chips),
            h('div', { class: 'tactions' }, btn(tr('done'), 'primary', finish), btn(tr('skip'), 'ghost', finish)),
          ], el);
        }

        function stepResult() {
          const mood = get('faces_say')[state.score - 1] + (state.feelings.length ? ': ' + state.feelings.map((f) => f.toLowerCase()).join(', ') : '');
          const nodes = [h('p', { class: 'tresult' }, get('ci_r')[state.score - 1])];
          if (state.score === 1) {
            nodes.push(h('p', { class: 'tnote' }, tr('ci_help')),
              h('div', { class: 'tactions' },
                h('a', { class: 'tbtn primary', href: 'tel:988' }, opts.t('crisis2')),
                h('a', { class: 'tbtn ghost', href: 'sms:741741&body=HOME' }, opts.t('crisis3'))));
          }
          const talk = btn(tr('talk_about_it'), state.score === 1 ? 'ghost' : 'primary', () => {
            if (say(tr('ci_say', { mood }))) { talk.disabled = true; talk.textContent = tr('sent'); }
          });
          nodes.push(h('div', { class: 'tactions' }, talk, btn(tr('try_tool'), 'ghost', () => { if (!pop) showTools(); })));
          setBody(body, nodes, el);
        }

        stepFace();
      });
    }

    /* --------------------------------- breathe ------------------------------- */
    function breathe() {
      return card('breathe', '🌬️', tr('br_title'), (body, { cleanup, el }) => {
        const CYCLES = 5, IN = 4000, OUT = 6000;
        let timers = [];
        const stopTimers = () => { timers.forEach(clearTimeout); timers = []; };
        cleanup(stopTimers);

        const core = h('div', { class: 'orb-core' });
        const orb = h('div', { class: 'orb', 'data-phase': 'idle', 'aria-hidden': 'true' }, core);
        const label = h('p', { class: 'orb-label', 'aria-live': 'polite' }, tr('br_ready'));
        const count = h('p', { class: 'orb-count' }, '');
        const actions = h('div', { class: 'tactions center' });

        const phase = (kind) => {
          orb.dataset.phase = kind;
          orb.style.setProperty('--dur', (kind === 'in' ? IN : kind === 'out' ? OUT : 500) + 'ms');
        };

        function run(n) {
          if (n > CYCLES) return finish();
          count.textContent = tr('br_cycle', { n, total: CYCLES });
          label.textContent = tr('br_in'); phase('in');
          timers.push(setTimeout(() => {
            label.textContent = tr('br_out'); phase('out');
            timers.push(setTimeout(() => run(n + 1), OUT));
          }, IN));
        }

        function reset() {
          stopTimers(); phase('idle');
          label.textContent = tr('br_ready'); count.textContent = '';
          actions.replaceChildren(btn(tr('start'), 'primary', begin));
        }
        function begin() {
          actions.replaceChildren(btn(tr('stop'), 'ghost', reset));
          run(1);
        }
        function finish() {
          phase('idle');
          label.textContent = tr('br_done'); count.textContent = '';
          actions.replaceChildren(
            btn(tr('again'), 'primary', () => { reset(); begin(); }),
            btn(get('tiles').ground[1], 'ghost', () => ground()),
            btn(tr('talk_about_it'), 'ghost', () => opts.focusInput()));
          opts.scroll(el);
        }

        body.replaceChildren(h('p', { class: 'tq' }, tr('br_intro')), orb, label, count, actions);
        reset();
      });
    }

    /* --------------------------------- ground -------------------------------- */
    function ground() {
      return card('ground', '🖐️', tr('gr_title'), (body, { el }) => {
        const steps = get('gr_steps');
        let i = 0;
        function show() {
          if (i >= steps.length) {
            setBody(body, [
              h('p', { class: 'tresult' }, tr('gr_done')),
              h('div', { class: 'tactions' },
                btn(tr('again'), 'primary', () => { i = 0; show(); }),
                btn(get('tiles').breathe[1], 'ghost', () => breathe()),
                btn(tr('talk_about_it'), 'ghost', () => opts.focusInput())),
            ], el);
            return;
          }
          const [num, text] = steps[i];
          const total = Number(num);
          let found = 0;
          const nextBtn = btn(i === steps.length - 1 ? tr('done') : tr('next'), 'ghost', () => { i += 1; show(); });
          const dots = Array.from({ length: total }, (_, k) =>
            h('button', {
              class: 'dot', type: 'button', 'aria-pressed': 'false', 'aria-label': String(k + 1),
              onclick: (e) => {
                const d = e.currentTarget;
                if (d.getAttribute('aria-pressed') === 'true') return;
                d.setAttribute('aria-pressed', 'true'); found += 1;
                if (found >= total) { nextBtn.classList.remove('ghost'); nextBtn.classList.add('primary'); }
              },
            }));
          setBody(body, [
            h('div', { class: 'gr-top' }, h('span', { class: 'gr-num' }, num), h('span', { class: 'gr-prog' }, (i + 1) + ' / ' + steps.length)),
            h('p', { class: 'tq' }, text),
            h('div', { class: 'dots', role: 'group', 'aria-label': tr('gr_hint') }, dots),
            h('p', { class: 'tnote' }, tr('gr_hint')),
            h('div', { class: 'tactions' }, nextBtn),
          ], el);
        }
        show();
      });
    }

    /* ---------------------------------- write -------------------------------- */
    function write() {
      return card('write', '✍️', tr('wr_title'), (body, { el }) => {
        const prompts = shuffled(get('wr_prompts'));
        let p = 0;
        const promptEl = h('p', { class: 'tq' }, prompts[0]);
        const area = h('textarea', { class: 'tarea', rows: '5', maxlength: '1500', placeholder: tr('wr_placeholder'), 'aria-label': tr('wr_title') });
        const shareBtn = btn(tr('share', { name }), 'primary', () => {
          const text = area.value.trim();
          if (!text) { area.focus(); return; }
          if (say(tr('wr_say', { text }))) { shareBtn.disabled = true; shareBtn.textContent = tr('sent'); }
        });
        shareBtn.classList.add('share');
        body.replaceChildren(
          promptEl, area,
          h('p', { class: 'tnote' }, tr('wr_note')),
          h('div', { class: 'tactions' },
            shareBtn,
            btn(tr('wr_another'), 'ghost', () => { p = (p + 1) % prompts.length; promptEl.textContent = prompts[p]; area.focus(); }),
            btn(tr('clear'), 'ghost', () => { area.value = ''; shareBtn.disabled = false; shareBtn.textContent = tr('share', { name }); area.focus(); })));
        opts.scroll(el);
      });
    }

    /* --------------------------------- untangle ------------------------------ */
    function untangle() {
      return card('untangle', '🧩', tr('un_title'), (body, { el }) => {
        const state = { thought: '', trap: '', kinder: '' };

        function step1() {
          const area = h('textarea', { class: 'tarea', rows: '3', maxlength: '300', placeholder: tr('un_ph1'), 'aria-label': tr('un_q1') });
          area.value = state.thought;
          const go = () => { const v = area.value.trim(); if (!v) { area.focus(); return; } state.thought = v; step2(); };
          setBody(body, [h('p', { class: 'tq' }, tr('un_q1')), area, h('div', { class: 'tactions' }, btn(tr('next'), 'primary', go))], el);
        }

        function step2() {
          const traps = get('un_traps');
          const pick = (label) => { state.trap = label; step3(); };
          setBody(body, [
            h('p', { class: 'tq' }, tr('un_q2')),
            h('blockquote', { class: 'tquote' }, state.thought),
            h('div', { class: 'traps' }, traps.map(([label, blurb]) =>
              h('button', { class: 'trap', type: 'button', onclick: () => pick(label) }, h('strong', {}, label), h('span', {}, blurb)))),
            h('div', { class: 'tactions' }, btn(tr('un_none'), 'ghost', () => pick(''))),
          ], el);
        }

        function step3() {
          const area = h('textarea', { class: 'tarea', rows: '3', maxlength: '400', placeholder: tr('un_ph3'), 'aria-label': tr('un_q3') });
          area.value = state.kinder;
          const go = () => { const v = area.value.trim(); if (!v) { area.focus(); return; } state.kinder = v; step4(); };
          setBody(body, [
            state.trap ? h('p', { class: 'tnote' }, tr('un_trap_note')) : null,
            h('p', { class: 'tq' }, tr('un_q3')), area,
            h('div', { class: 'tactions' }, btn(tr('next'), 'primary', go)),
          ], el);
        }

        function step4() {
          const row = (k, v) => h('div', { class: 'sumrow' }, h('span', { class: 'sumk' }, k), h('span', { class: 'sumv' }, v));
          const shareBtn = btn(tr('share', { name }), 'primary', () => {
            if (say(tr('un_say', { thought: state.thought, kinder: state.kinder }))) { shareBtn.disabled = true; shareBtn.textContent = tr('sent'); }
          });
          setBody(body, [
            row(tr('un_thought'), state.thought),
            state.trap ? row(tr('un_pattern'), state.trap) : null,
            row(tr('un_kinder'), state.kinder),
            h('div', { class: 'tactions' }, shareBtn, btn(tr('again'), 'ghost', () => { state.thought = ''; state.trap = ''; state.kinder = ''; step1(); })),
          ], el);
        }

        step1();
      });
    }

    /* ----------------------------------- wins -------------------------------- */
    function wins() {
      return card('wins', '⭐', tr('wn_title'), (body, { el }) => {
        const items = get('wn_items');
        const chosen = new Set();
        const caption = h('p', { class: 'tresult small', 'aria-live': 'polite' }, tr('wn_c0'));
        const shareBtn = btn(tr('share', { name }), 'primary', () => {
          if (!chosen.size) return;
          const list = items.filter((_, i) => chosen.has(i)).map(([, label]) => label.toLowerCase()).join(', ');
          if (say(tr('wn_say', { list }))) { shareBtn.disabled = true; shareBtn.textContent = tr('sent'); }
        });
        shareBtn.disabled = true;
        const update = () => {
          caption.textContent = chosen.size === 0 ? tr('wn_c0') : chosen.size < 3 ? tr('wn_c1') : tr('wn_c3');
          shareBtn.disabled = chosen.size === 0;
          shareBtn.textContent = tr('share', { name });
        };
        const chips = items.map(([emoji, label], i) => {
          const b = h('button', { class: 'chip toggle big', type: 'button', 'aria-pressed': 'false' }, h('span', { 'aria-hidden': 'true' }, emoji), ' ' + label);
          b.addEventListener('click', () => {
            const on = !chosen.has(i);
            if (on) chosen.add(i); else chosen.delete(i);
            b.setAttribute('aria-pressed', String(on));
            update();
          });
          return b;
        });
        body.replaceChildren(h('p', { class: 'tq' }, tr('wn_sub')), h('div', { class: 'chips wrap' }, chips), caption, h('div', { class: 'tactions' }, shareBtn));
        opts.scroll(el);
      });
    }

    /* --------------------------------- distract ------------------------------ */
    function distract() {
      return card('distract', '🎲', tr('ds_title'), (body, { el }) => {
        const ROUNDS = 8;
        const pairs = shuffled(get('ds_pairs')).slice(0, ROUNDS);
        const reactions = get('ds_react');
        let i = 0;
        function show(reaction) {
          if (i >= pairs.length) {
            setBody(body, [
              h('p', { class: 'tresult' }, tr('ds_done')),
              h('div', { class: 'tactions' },
                btn(tr('again'), 'primary', () => distract()),
                btn(get('tiles').breathe[1], 'ghost', () => breathe()),
                btn(tr('talk_about_it'), 'ghost', () => opts.focusInput())),
            ], el);
            return;
          }
          const [a, b] = pairs[i];
          const choose = () => { i += 1; show(reactions[Math.floor(Math.random() * reactions.length)]); };
          setBody(body, [
            h('div', { class: 'ds-top' }, h('span', { class: 'tnote' }, reaction || tr('ds_sub')), h('span', { class: 'gr-prog' }, tr('ds_progress', { n: i + 1, total: pairs.length }))),
            h('div', { class: 'pairgrid' }, h('button', { class: 'pairbtn', type: 'button', onclick: choose }, a), h('span', { class: 'or', 'aria-hidden': 'true' }, '·'), h('button', { class: 'pairbtn', type: 'button', onclick: choose }, b)),
          ], el);
        }
        show();
      });
    }

    /* ------------------- tools popover / suggestions / follow-ups ------------------ */
    // One entry point for the tools: a "+" button beside the message box that
    // opens a compact list (the same pattern chat apps use for attachments and
    // tools). No big menu card in the conversation, no duplicate chip row.
    const TOOL_FNS = { checkin, breathe, ground, write, untangle, wins, distract };
    const TOOL_ORDER = ['checkin', 'breathe', 'ground', 'write', 'untangle', 'wins', 'distract'];
    const SUGGEST = ['checkin', 'breathe', 'talk'];
    let pop = null, trigger = null, onOutside = null, onKey = null;

    function open(id) {
      closeTools(false);
      clearFollowups();
      if (id === 'talk') { opts.focusInput(); return null; }
      const fn = TOOL_FNS[id];
      return fn ? fn() : null;
    }

    function closeTools(returnFocus) {
      if (!pop) return;
      pop.remove(); pop = null;
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onKey, true);
      if (trigger) {
        trigger.setAttribute('aria-expanded', 'false');
        if (returnFocus) trigger.focus();
      }
    }

    function showTools() {
      if (!trigger) return;
      if (pop) { closeTools(true); return; }
      const tiles = get('tiles');
      pop = h('div', { class: 'tpop', role: 'menu', 'aria-label': tr('menu_title') },
        h('p', { class: 'tpop-head' }, tr('tools_all')),
        ...TOOL_ORDER.map((id) => {
          const [icon, label, sub] = tiles[id];
          return h('button', { class: 'tpop-item', type: 'button', role: 'menuitem', onclick: () => open(id) },
            h('span', { class: 'tpop-icon', 'aria-hidden': 'true' }, icon),
            h('span', { class: 'tpop-text' }, h('span', { class: 'tpop-label' }, label), h('span', { class: 'tpop-sub' }, sub)));
        }));
      (opts.popoverHost || document.body).append(pop);
      trigger.setAttribute('aria-expanded', 'true');
      onOutside = (e) => { if (pop && !pop.contains(e.target) && !trigger.contains(e.target)) closeTools(false); };
      onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); closeTools(true); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const items = Array.from(pop.querySelectorAll('.tpop-item'));
          const i = items.indexOf(document.activeElement);
          const n = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
          items[n].focus();
        }
      };
      document.addEventListener('pointerdown', onOutside, true);
      document.addEventListener('keydown', onKey, true);
      pop.querySelector('.tpop-item').focus();
    }

    function mountTools(btn) {
      trigger = btn;
      btn.title = tr('tools_all');
      btn.setAttribute('aria-label', tr('tools_all'));
      btn.setAttribute('aria-haspopup', 'menu');
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', showTools);
    }

    function clearFollowups() {
      thread.querySelectorAll('.followups, .suggest').forEach((n) => n.remove());
    }

    // Three small pills under the greeting, like the quick replies in other
    // chat-based support apps. They disappear as soon as one is used or the
    // person sends anything, so they never pile up.
    function suggestions() {
      clearFollowups();
      const tiles = get('tiles');
      const row = h('div', { class: 'suggest', role: 'group' },
        ...SUGGEST.map((id) => h('button', { class: 'qchip', type: 'button', onclick: () => { clearFollowups(); open(id); } }, tiles[id][0] + ' ' + tiles[id][1])));
      thread.append(row);
      opts.scroll(row);
      return row;
    }

    function followups() {
      clearFollowups();
      const row = h('div', { class: 'followups', role: 'group' },
        ...get('fu').map(([label, text]) => h('button', { class: 'qchip', type: 'button', onclick: () => { if (say(text)) clearFollowups(); } }, label)));
      thread.append(row);
      return row;
    }

    return { open, mountTools, suggestions, followups, clearFollowups, showTools };
  }

  window.MindspaceToolkit = { create, _strings: S };
})();
