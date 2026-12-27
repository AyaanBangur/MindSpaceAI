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
      type_own: 'Type it out',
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

  /* ---- strings for the tools added later: mood history, safety plan, tell someone, calm sounds ---- */
  Object.assign(S.en.tiles, {
    mood: ['📈', 'My mood', 'how the week has gone'],
    plan: ['🛟', 'My safety plan', 'steps for hard moments'],
    tell: ['🗣️', 'Tell someone', 'words for a hard talk'],
    calm: ['🎧', 'Calm sounds', 'rain, ocean, fan'],
  });
  Object.assign(S.en, {
    op_label: 'How are you doing today?',
    op_say: ['Really rough.', 'Not great.', 'Okay.', 'Pretty good.', 'Great!'],
    op_bot: [
      'I’m sorry it’s been that rough, and I’m glad you said it. What’s been going on? You can type it out, or tap one if that’s easier.',
      'That sounds like a heavy one. What’s been making it feel that way? Type it out, or tap one if that’s easier.',
      'Okay is okay. Is something on your mind, or is it more of a blah kind of day?',
      'Good to hear. What’s been going well?',
      'Love that! What’s making today a good one?',
    ],
    op_chips: {
      low: [['School', 'School has been really hard lately.'], ['Friends', 'Things with my friends have been hard.'], ['Family', 'Things at home have been hard.'], ['Feeling anxious', 'I’ve been feeling anxious.'], ['Feeling down', 'I’ve been feeling down.'], ['Not sure why', 'I’m not sure why, I just feel off.']],
      mid: [['Something’s bugging me', 'Something small has been bugging me.'], ['Just tired', 'I’m just tired.'], ['Bored', 'I’m kind of bored.'], ['Just want to chat', 'I just want to chat.']],
      good: [['School', 'Something went well at school.'], ['Friends or family', 'I’ve been spending good time with people I care about.'], ['Something I’m into', 'I’ve been into something I really enjoy.'], ['Just a good day', 'It’s just a good day.']],
    },
    md_title: 'My mood', md_signedout: 'Your mood history is saved with a free account, so you can see how the days and weeks are going. Without one, a check-in still works; it just isn’t kept.',
    md_signup: 'Create a free account', md_loading: 'Loading…', md_error: 'Couldn’t load your history just now.',
    md_empty: 'No check-ins yet. Do one and it will show up here.', md_checkin: 'Check in', md_saved: 'Saved to your mood history.', md_see: 'See my mood',
    md_summary: '{n} check-ins in the last 2 weeks · usually {avg}', md_often: 'Most often: {list}',
    md_trend_up: 'A bit brighter than the week before.', md_trend_down: 'A bit heavier than the week before. Be kind to yourself.', md_trend_same: 'About the same as the week before.',
    md_private: 'Only you can see this.', md_clear: 'Clear history', md_clear_confirm: 'Delete your whole mood history? This can’t be undone.', md_cleared: 'Mood history cleared.',
    sp_title: 'My safety plan',
    sp_intro: 'A safety plan is a few steps, in your own words, for the moments when things get really hard. It works best when you make it on a calmer day. It takes about five minutes.',
    sp_start: 'Build my plan', sp_edit: 'Edit', sp_add: '+ Add another', sp_back: 'Back', sp_step: '{n} of {total}', sp_next: 'Next', sp_save: 'Save plan',
    sp_saved: 'Saved to your account. Only you can see it.', sp_unsaved: 'Not saved. Create a free account to keep it, or download it now.', sp_unsaved_link: 'Create a free account',
    sp_save_failed: 'Couldn’t save just now.', sp_retry: 'Try saving again', sp_copy: 'Copy', sp_copied: 'Copied', sp_download: 'Download',
    sp_delete: 'Delete my plan', sp_delete_confirm: 'Delete your safety plan? This can’t be undone.', sp_loading: 'Loading…', sp_empty: 'Add at least one thing first.',
    sp_help_h: 'If you are in danger or can’t keep yourself safe:',
    sp_help: [['Call or text 988 (Suicide & Crisis Lifeline)', 'tel:988'], ['Text HOME to 741741 (Crisis Text Line)', 'sms:741741&body=HOME'], ['Emergency: call 911', 'tel:911']],
    sp_file_title: 'My safety plan',
    sp_sec: [
      { key: 'warning', h: 'My warning signs', q: 'What do I notice when things start getting hard?', hint: 'Thoughts, feelings, or things I do (or stop doing).', ph: 'e.g. I stop answering messages' },
      { key: 'coping', h: 'Things I can do on my own', q: 'What helps me get through a rough hour, even a little?', hint: 'Small things count.', ph: 'e.g. a walk, music, a shower' },
      { key: 'people_places', h: 'People and places that help me feel okay', q: 'Who or where helps, even if I don’t talk about it?', hint: 'Being around others can help.', ph: 'e.g. my cousin, the library' },
      { key: 'contacts', h: 'People I can ask for help', q: 'Who can I reach out to if it gets bigger? Name and how to reach them.', hint: 'An adult I trust is a good one to include.', ph: 'e.g. Aunt Rosa, 555-0100' },
      { key: 'safer_space', h: 'Making my space safer', q: 'Is there anything I can put out of reach, or ask someone to keep for a while?', hint: 'This one is optional but it matters.', ph: 'e.g. ask Mum to keep my medicines' },
      { key: 'reasons', h: 'What matters to me', q: 'What is one reason to keep going, big or small?', hint: 'A person, a pet, a goal, a song.', ph: 'e.g. my little brother, my dog' },
    ],
    tl_title: 'Tell someone', tl_q1: 'Who do you want to tell?',
    tl_who: [['parent', 'A parent or carer'], ['school', 'A teacher or counselor'], ['friend', 'A friend'], ['doctor', 'A doctor']],
    tl_q2: 'What do you want them to know? Tap any that fit.',
    tl_topics: [['low', 'I’ve been feeling really low'], ['anxious', 'I’ve been anxious a lot'], ['happened', 'Something happened'], ['bullied', 'I’m being bullied'], ['coping', 'I’m not coping well'], ['talk', 'I just need to talk']],
    tl_q3: 'How will you tell them?', tl_how: [['text', 'Text or message'], ['person', 'In person']],
    tl_result: 'Here’s a draft. Change it so it sounds like you.',
    tl_open_text: { parent: 'Hey, can we talk later? There’s something I’ve been wanting to tell you.', school: 'Hi, could we find a few minutes to talk privately? There’s something I’d like some help with.', friend: 'Hey, are you free to talk? I’ve been wanting to tell you something.', doctor: 'Hello, I’d like to talk about something at my next appointment.' },
    tl_open_person: 'There’s something hard I want to tell you, and it’s a bit scary to say.',
    tl_body: { low: 'I’ve been feeling really low', anxious: 'I’ve been anxious a lot', happened: 'something happened that’s been on my mind', bullied: 'I’m being bullied and it’s getting to me', coping: 'I’m not coping very well', talk: 'I just need someone to talk to' },
    tl_lately: 'Lately, {list}.', tl_lately_none: 'Lately things have been hard.', tl_and: ', and ',
    tl_ask: { parent: 'I’m not asking you to fix it. I just don’t want to deal with it alone.', school: 'I’d like to know what help is available.', friend: 'I could really use a friend right now.', doctor: 'I’d like to find out what help is available.' },
    tl_copy: 'Copy', tl_copied: 'Copied', tl_redo: 'Start over',
    tl_tips: ['Pick a calm moment, not the middle of something else.', 'You don’t have to explain everything. Starting is enough.', 'If they don’t react how you hoped, that says something about them, not you. Try someone else.'],
    tl_safe: 'If you’re in danger right now, don’t wait: call or text 988.', tl_nerves: 'Talk it through with {name}',
    tl_say: 'I want to tell someone how I’m feeling, but I’m nervous about it.',
    cm_title: 'Calm sounds', cm_hint: 'Pick a sound. Headphones help.',
    cm_sounds: [['rain', '🌧️', 'Rain'], ['ocean', '🌊', 'Ocean'], ['fan', '🌀', 'Soft fan']],
    cm_vol: 'Volume', cm_timer: 'Stop after', cm_t: [[10, '10 min'], [30, '30 min'], [0, 'I’ll stop it']],
    cm_stop: 'Stop sound', cm_playing: 'Playing: {sound}', cm_ended: 'The sound has finished.', cm_nosupport: 'Sound isn’t available in this browser.',
  });

  Object.assign(S.es.tiles, {
    mood: ['📈', 'Mi ánimo', 'cómo va la semana'],
    plan: ['🛟', 'Mi plan de seguridad', 'pasos para momentos difíciles'],
    tell: ['🗣️', 'Contárselo a alguien', 'palabras para una charla difícil'],
    calm: ['🎧', 'Sonidos calmantes', 'lluvia, mar, ventilador'],
  });
  Object.assign(S.es, {
    op_label: '¿Cómo estás hoy?',
    type_own: 'Escribirlo',
    op_say: ['Muy mal.', 'No muy bien.', 'Normal.', 'Bastante bien.', '¡Muy bien!'],
    op_bot: [
      'Siento que haya sido tan difícil, y me alegra que lo digas. ¿Qué ha pasado? Puedes escribirlo, o tocar una opción si te resulta más fácil.',
      'Suena a algo pesado. ¿Qué lo está haciendo sentir así? Escríbelo, o toca una opción si te resulta más fácil.',
      'Normal está bien. ¿Hay algo en tu mente, o es más bien un día así, sin más?',
      'Qué bueno. ¿Qué ha ido bien?',
      '¡Me encanta! ¿Qué está haciendo que hoy sea un buen día?',
    ],
    op_chips: {
      low: [['Escuela', 'La escuela ha sido muy difícil últimamente.'], ['Amigos', 'Las cosas con mis amigos han estado difíciles.'], ['Familia', 'Las cosas en casa han estado difíciles.'], ['Ansiedad', 'He sentido ansiedad.'], ['Tristeza', 'Me he sentido decaído/a.'], ['No sé por qué', 'No sé por qué, solo me siento raro/a.']],
      mid: [['Algo me molesta', 'Algo pequeño me ha estado molestando.'], ['Solo cansancio', 'Solo estoy cansado/a.'], ['Aburrimiento', 'Estoy un poco aburrido/a.'], ['Solo charlar', 'Solo quiero charlar.']],
      good: [['Escuela', 'Algo salió bien en la escuela.'], ['Amigos o familia', 'He pasado buen tiempo con gente que quiero.'], ['Algo que me gusta', 'Me he metido en algo que disfruto mucho.'], ['Un buen día', 'Es simplemente un buen día.']],
    },
    md_title: 'Mi ánimo', md_signedout: 'Tu historial de ánimo se guarda con una cuenta gratis, para que veas cómo van los días y las semanas. Sin cuenta, el chequeo funciona igual; solo que no se guarda.',
    md_signup: 'Crear una cuenta gratis', md_loading: 'Cargando…', md_error: 'No pudimos cargar tu historial ahora.',
    md_empty: 'Aún no hay chequeos. Haz uno y aparecerá aquí.', md_checkin: 'Chequeo', md_saved: 'Guardado en tu historial de ánimo.', md_see: 'Ver mi ánimo',
    md_summary: '{n} chequeos en las últimas 2 semanas · normalmente {avg}', md_often: 'Lo más frecuente: {list}',
    md_trend_up: 'Un poco mejor que la semana anterior.', md_trend_down: 'Un poco más pesada que la semana anterior. Sé amable contigo.', md_trend_same: 'Parecida a la semana anterior.',
    md_private: 'Solo tú puedes verlo.', md_clear: 'Borrar historial', md_clear_confirm: '¿Borrar todo tu historial de ánimo? No se puede deshacer.', md_cleared: 'Historial de ánimo borrado.',
    sp_title: 'Mi plan de seguridad',
    sp_intro: 'Un plan de seguridad son unos pasos, con tus propias palabras, para los momentos en que todo se pone muy difícil. Funciona mejor si lo haces en un día más tranquilo. Lleva unos cinco minutos.',
    sp_start: 'Crear mi plan', sp_edit: 'Editar', sp_add: '+ Añadir otro', sp_back: 'Atrás', sp_step: '{n} de {total}', sp_next: 'Siguiente', sp_save: 'Guardar plan',
    sp_saved: 'Guardado en tu cuenta. Solo tú puedes verlo.', sp_unsaved: 'No guardado. Crea una cuenta gratis para conservarlo, o descárgalo ahora.', sp_unsaved_link: 'Crear una cuenta gratis',
    sp_save_failed: 'No se pudo guardar ahora.', sp_retry: 'Intentar guardar otra vez', sp_copy: 'Copiar', sp_copied: 'Copiado', sp_download: 'Descargar',
    sp_delete: 'Borrar mi plan', sp_delete_confirm: '¿Borrar tu plan de seguridad? No se puede deshacer.', sp_loading: 'Cargando…', sp_empty: 'Añade al menos una cosa primero.',
    sp_help_h: 'Si estás en peligro o no puedes mantenerte a salvo:',
    sp_help: [['Llama o escribe al 988 (Línea de Crisis y Suicidio, EE. UU.)', 'tel:988'], ['Envía HOME al 741741 (Crisis Text Line)', 'sms:741741&body=HOME'], ['Emergencia: llama al 911', 'tel:911']],
    sp_file_title: 'Mi plan de seguridad',
    sp_sec: [
      { key: 'warning', h: 'Mis señales de alerta', q: '¿Qué noto cuando las cosas empiezan a ponerse difíciles?', hint: 'Pensamientos, emociones, o cosas que hago (o dejo de hacer).', ph: 'p. ej. dejo de contestar mensajes' },
      { key: 'coping', h: 'Lo que puedo hacer yo solo/a', q: '¿Qué me ayuda a pasar una hora difícil, aunque sea un poco?', hint: 'Las cosas pequeñas cuentan.', ph: 'p. ej. caminar, música, una ducha' },
      { key: 'people_places', h: 'Personas y lugares que me hacen sentir mejor', q: '¿Quién o dónde me ayuda, aunque no hable del tema?', hint: 'Estar con otras personas puede ayudar.', ph: 'p. ej. mi primo, la biblioteca' },
      { key: 'contacts', h: 'Personas a quienes puedo pedir ayuda', q: '¿A quién puedo acudir si se hace más grande? Nombre y cómo contactarle.', hint: 'Un adulto de confianza es buena idea.', ph: 'p. ej. tía Rosa, 555-0100' },
      { key: 'safer_space', h: 'Hacer mi espacio más seguro', q: '¿Hay algo que pueda poner fuera de mi alcance o pedir a alguien que guarde un tiempo?', hint: 'Es opcional, pero importa.', ph: 'p. ej. pedir a mamá que guarde mis medicinas' },
      { key: 'reasons', h: 'Lo que me importa', q: '¿Cuál es una razón para seguir adelante, grande o pequeña?', hint: 'Una persona, una mascota, una meta, una canción.', ph: 'p. ej. mi hermanito, mi perro' },
    ],
    tl_title: 'Contárselo a alguien', tl_q1: '¿A quién quieres contárselo?',
    tl_who: [['parent', 'Mamá, papá o quien me cuida'], ['school', 'Un profesor o consejero'], ['friend', 'Un amigo o amiga'], ['doctor', 'Un médico']],
    tl_q2: '¿Qué quieres que sepa? Toca lo que encaje.',
    tl_topics: [['low', 'Me he sentido muy decaído/a'], ['anxious', 'Tengo mucha ansiedad'], ['happened', 'Pasó algo'], ['bullied', 'Me hacen bullying'], ['coping', 'No lo estoy llevando bien'], ['talk', 'Solo necesito hablar']],
    tl_q3: '¿Cómo se lo vas a decir?', tl_how: [['text', 'Mensaje de texto'], ['person', 'En persona']],
    tl_result: 'Aquí tienes un borrador. Cámbialo para que suene como tú.',
    tl_open_text: { parent: 'Hola, ¿podemos hablar más tarde? Hay algo que quería contarte.', school: 'Hola, ¿podríamos encontrar unos minutos para hablar en privado? Hay algo en lo que me gustaría recibir ayuda.', friend: 'Hola, ¿puedes hablar? Quería contarte algo.', doctor: 'Hola, me gustaría hablar de algo en mi próxima cita.' },
    tl_open_person: 'Hay algo difícil que quiero contarte, y da un poco de miedo decirlo.',
    tl_body: { low: 'me he sentido muy decaído/a', anxious: 'he tenido mucha ansiedad', happened: 'pasó algo que me da vueltas en la cabeza', bullied: 'me hacen bullying y me está afectando', coping: 'no lo estoy llevando muy bien', talk: 'solo necesito hablar con alguien' },
    tl_lately: 'Últimamente {list}.', tl_lately_none: 'Últimamente las cosas han sido difíciles.', tl_and: ', y ',
    tl_ask: { parent: 'No te pido que lo arregles. Solo no quiero pasar por esto solo/a.', school: 'Me gustaría saber qué ayuda hay disponible.', friend: 'Me vendría muy bien un amigo ahora mismo.', doctor: 'Me gustaría saber qué ayuda hay disponible.' },
    tl_copy: 'Copiar', tl_copied: 'Copiado', tl_redo: 'Empezar de nuevo',
    tl_tips: ['Elige un momento tranquilo, no en medio de otra cosa.', 'No tienes que explicarlo todo. Empezar ya es suficiente.', 'Si no reaccionan como esperabas, eso habla de ellos, no de ti. Prueba con otra persona.'],
    tl_safe: 'Si estás en peligro ahora mismo, no esperes: llama o escribe al 988.', tl_nerves: 'Habla de esto con {name}',
    tl_say: 'Quiero contarle a alguien cómo me siento, pero me da nervios.',
    cm_title: 'Sonidos calmantes', cm_hint: 'Elige un sonido. Con audífonos es mejor.',
    cm_sounds: [['rain', '🌧️', 'Lluvia'], ['ocean', '🌊', 'Mar'], ['fan', '🌀', 'Ventilador suave']],
    cm_vol: 'Volumen', cm_timer: 'Parar después de', cm_t: [[10, '10 min'], [30, '30 min'], [0, 'Lo paro yo']],
    cm_stop: 'Parar sonido', cm_playing: 'Sonando: {sound}', cm_ended: 'El sonido terminó.', cm_nosupport: 'El sonido no está disponible en este navegador.',
  });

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
          const A = canKeep();
          const savedNote = h('p', { class: 'tnote' });
          if (A) {
            nodes.push(savedNote);
            A.saveMood(state.score, state.feelings).then((r) => { if (r && r.ok) savedNote.textContent = tr('md_saved'); });
          }
          if (state.score === 1) {
            nodes.push(h('p', { class: 'tnote' }, tr('ci_help')),
              h('div', { class: 'tactions' },
                h('a', { class: 'tbtn primary', href: 'tel:988' }, opts.t('crisis2')),
                h('a', { class: 'tbtn ghost', href: 'sms:741741&body=HOME' }, opts.t('crisis3'))));
          }
          const talk = btn(tr('talk_about_it'), state.score === 1 ? 'ghost' : 'primary', () => {
            if (say(tr('ci_say', { mood }))) { talk.disabled = true; talk.textContent = tr('sent'); }
          });
          nodes.push(h('div', { class: 'tactions' }, talk, acct() ? btn(tr('md_see'), 'ghost', () => mood()) : null, btn(tr('try_tool'), 'ghost', () => { if (!pop) showTools(); })));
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

    // The signed-in account helper, or null. Tools that save things use it.
    const acct = () => (opts.getUser && opts.getUser() && opts.account) || null;
    // Mood entries are kept only when signed in and not in a temporary chat.
    const canKeep = () => (opts.isTemporary && opts.isTemporary() ? null : acct());
    const signupHref = () => 'account.html?mode=signup&lang=' + langKey;

    /* ------------------------------- mood history ------------------------------ */
    function mood() {
      return card('mood', '📈', tr('md_title'), (body, { el }) => {
        const A = acct();
        const faces = get('faces_say');
        if (!A) {
          setBody(body, [
            h('p', { class: 'tresult' }, tr('md_signedout')),
            h('div', { class: 'tactions' },
              h('a', { class: 'tbtn primary', href: signupHref() }, tr('md_signup')),
              btn(tr('md_checkin'), 'ghost', () => checkin())),
          ], el);
          return;
        }
        setBody(body, [h('p', { class: 'tnote' }, tr('md_loading'))], el);
        A.listMoods(14).then((list) => {
          if (!list) { setBody(body, [h('p', { class: 'tresult' }, tr('md_error'))], el); return; }
          if (!list.length) {
            setBody(body, [h('p', { class: 'tresult' }, tr('md_empty')), h('div', { class: 'tactions' }, btn(tr('md_checkin'), 'primary', () => checkin()))], el);
            return;
          }
          const icons = ['😣', '😕', '😐', '🙂', '😄'];
          const dayKey = (d) => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
          const byDay = new Map();
          list.forEach((m) => { const k = dayKey(new Date(m.at * 1000)); (byDay.get(k) || byDay.set(k, []).get(k)).push(m.score); });
          let weekday;
          try { const f = new Intl.DateTimeFormat(opts.lang, { weekday: 'narrow' }); weekday = (d) => f.format(d); } catch (e) { weekday = (d) => ['S', 'M', 'T', 'W', 'T', 'F', 'S'][d.getDay()]; }
          const cols = [];
          for (let i = 13; i >= 0; i--) {
            const d = new Date(); d.setDate(d.getDate() - i);
            const scores = byDay.get(dayKey(d)) || [];
            const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
            const r = Math.round(avg);
            cols.push(h('div', { class: 'mcol', role: 'img', 'aria-label': weekday(d) + ': ' + (r ? faces[r - 1] : '–') },
              h('span', { class: 'memo', 'aria-hidden': 'true' }, r ? icons[r - 1] : ''),
              h('div', { class: 'mbar ' + (r ? 's' + r : 'empty'), style: 'height:' + (r ? (avg / 5) * 100 : 6) + '%' }),
              h('span', { class: 'mday', 'aria-hidden': 'true' }, weekday(d))));
          }
          const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
          const overall = mean(list.map((m) => m.score));
          const cut = Date.now() / 1000 - 7 * 86400;
          const recent = list.filter((m) => m.at >= cut).map((m) => m.score);
          const before = list.filter((m) => m.at < cut).map((m) => m.score);
          const counts = {};
          list.forEach((m) => m.feelings.forEach((f) => { counts[f] = (counts[f] || 0) + 1; }));
          const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 3);
          const nodes = [
            h('div', { class: 'mood-chart' }, cols),
            h('p', { class: 'tresult small' }, tr('md_summary', { n: list.length, avg: faces[Math.round(overall) - 1] })),
          ];
          if (top.length) nodes.push(h('p', { class: 'tnote' }, tr('md_often', { list: top.join(', ').toLowerCase() })));
          if (recent.length && before.length) {
            const diff = mean(recent) - mean(before);
            nodes.push(h('p', { class: 'tresult small' }, tr(diff > 0.4 ? 'md_trend_up' : diff < -0.4 ? 'md_trend_down' : 'md_trend_same')));
          }
          nodes.push(h('p', { class: 'tnote' }, tr('md_private')),
            h('div', { class: 'tactions' },
              btn(tr('md_checkin'), 'primary', () => checkin()),
              btn(tr('md_clear'), 'ghost', async () => {
                if (!window.confirm(tr('md_clear_confirm'))) return;
                await A.clearMoods();
                setBody(body, [h('p', { class: 'tresult' }, tr('md_cleared'))], el);
              })));
          setBody(body, nodes, el);
        });
      });
    }

    /* ------------------------------- safety plan ------------------------------- */
    function plan() {
      return card('plan', '🛟', tr('sp_title'), (body, { el }) => {
        const A = acct();
        const sections = get('sp_sec');
        let data = {};
        sections.forEach((s) => { data[s.key] = []; });
        let saved = false;
        const hasAny = () => sections.some((s) => data[s.key].length);

        const plainText = () => {
          const lines = [tr('sp_file_title'), ''];
          sections.forEach((s) => { if (data[s.key].length) { lines.push(s.h); data[s.key].forEach((i) => lines.push('- ' + i)); lines.push(''); } });
          lines.push(tr('sp_help_h'));
          get('sp_help').forEach(([label]) => lines.push('- ' + label));
          return lines.join('\n') + '\n';
        };

        function intro() {
          setBody(body, [
            h('p', { class: 'tresult' }, tr('sp_intro')),
            h('div', { class: 'tactions' }, btn(tr('sp_start'), 'primary', () => editStep(0))),
          ], el);
        }

        function editStep(i) {
          const sec = sections[i];
          const last = i === sections.length - 1;
          const rows = h('div', { class: 'sp-rows' });
          const inputs = [];
          const addRow = (val, focus) => {
            if (inputs.length >= 8) return null;
            const inp = h('input', { class: 'sp-input', type: 'text', maxlength: '200', placeholder: sec.ph, 'aria-label': sec.h });
            inp.value = val || '';
            inp.addEventListener('keydown', (e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              const at = inputs.indexOf(inp);
              if (at === inputs.length - 1) { if (inp.value.trim()) addRow('', true); } else inputs[at + 1].focus();
            });
            inputs.push(inp);
            rows.append(inp);
            if (focus) inp.focus();
            return inp;
          };
          (data[sec.key].length ? data[sec.key] : ['']).forEach((v) => addRow(v, false));
          const collect = () => { data[sec.key] = inputs.map((x) => x.value.trim()).filter(Boolean); };
          const error = h('p', { class: 'terror', role: 'alert' });
          const nodes = [
            h('p', { class: 'gr-prog' }, tr('sp_step', { n: i + 1, total: sections.length })),
            h('p', { class: 'tq' }, sec.q), h('p', { class: 'tnote' }, sec.hint), rows,
            h('div', { class: 'tactions' }, btn(tr('sp_add'), 'ghost', () => addRow('', true))),
            error,
            h('div', { class: 'tactions' },
              i > 0 ? btn(tr('sp_back'), 'ghost', () => { collect(); editStep(i - 1); }) : null,
              btn(last ? tr('sp_save') : tr('sp_next'), 'primary', async () => {
                collect();
                if (!last) { editStep(i + 1); return; }
                if (!hasAny()) { error.textContent = tr('sp_empty'); return; }
                await save();
              })),
          ];
          setBody(body, nodes, el);
          if (inputs[0]) inputs[0].focus();
        }

        async function save() {
          saved = false;
          if (!A) { view(false); return; }
          setBody(body, [h('p', { class: 'tnote' }, tr('sp_loading'))], el);
          const r = await A.saveSafetyPlan(data);
          if (r.ok) { data = Object.assign(data, r.data.safetyPlan.plan); saved = true; view(false); } else view(true);
        }

        function view(failed) {
          const nodes = [];
          sections.forEach((s) => {
            if (!data[s.key].length) return;
            nodes.push(h('div', { class: 'sp-sec' }, h('h3', { class: 'sp-h' }, s.h), h('ul', { class: 'sp-list' }, data[s.key].map((i) => h('li', {}, i)))));
          });
          nodes.push(h('div', { class: 'sp-help' }, h('p', { class: 'tq' }, tr('sp_help_h')),
            h('div', { class: 'tactions' }, get('sp_help').map(([label, href], n) => h('a', { class: 'tbtn ' + (n === 0 ? 'primary' : 'ghost'), href }, label)))));
          const note = h('p', { class: 'tnote' });
          if (saved) note.textContent = tr('sp_saved');
          else if (A) note.textContent = tr('sp_save_failed');
          else note.append(tr('sp_unsaved') + ' ', h('a', { href: signupHref() }, tr('sp_unsaved_link')));
          nodes.push(note);
          const copy = btn(tr('sp_copy'), 'ghost', async () => {
            try { await navigator.clipboard.writeText(plainText()); copy.textContent = tr('sp_copied'); } catch (e) { /* blocked */ }
          });
          const actions = [
            btn(tr('sp_download'), 'primary', () => {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([plainText()], { type: 'text/plain' }));
              a.download = 'mindspace-safety-plan.txt';
              document.body.append(a); a.click(); a.remove();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }),
            copy, btn(tr('sp_edit'), 'ghost', () => editStep(0)),
          ];
          if (failed) actions.unshift(btn(tr('sp_retry'), 'primary', () => save()));
          if (saved) actions.push(btn(tr('sp_delete'), 'ghost', async () => {
            if (!window.confirm(tr('sp_delete_confirm'))) return;
            await A.deleteSafetyPlan();
            sections.forEach((s) => { data[s.key] = []; });
            saved = false;
            intro();
          }));
          nodes.push(h('div', { class: 'tactions' }, actions));
          setBody(body, nodes, el);
        }

        if (A) {
          setBody(body, [h('p', { class: 'tnote' }, tr('sp_loading'))], el);
          A.getSafetyPlan().then((got) => {
            if (got && got.plan) { Object.assign(data, got.plan); saved = true; view(false); } else intro();
          });
        } else intro();
      });
    }

    /* ------------------------------ tell someone ------------------------------ */
    function tell() {
      return card('tell', '🗣️', tr('tl_title'), (body, { el }) => {
        const state = { who: null, topics: [], how: null };

        function stepWho() {
          setBody(body, [
            h('p', { class: 'tq' }, tr('tl_q1')),
            h('div', { class: 'chips wrap' }, get('tl_who').map(([id, label]) => h('button', { class: 'chip big', type: 'button', onclick: () => { state.who = id; stepTopics(); } }, label))),
          ], el);
        }

        function stepTopics() {
          const chosen = new Set(state.topics);
          const chips = get('tl_topics').map(([id, label]) => {
            const b = h('button', { class: 'chip toggle', type: 'button', 'aria-pressed': String(chosen.has(id)) }, label);
            b.addEventListener('click', () => { const on = !chosen.has(id); if (on) chosen.add(id); else chosen.delete(id); b.setAttribute('aria-pressed', String(on)); });
            return b;
          });
          const go = () => { state.topics = Array.from(chosen); stepHow(); };
          setBody(body, [
            h('p', { class: 'tq' }, tr('tl_q2')), h('div', { class: 'chips wrap' }, chips),
            h('div', { class: 'tactions' }, btn(tr('next'), 'primary', go), btn(tr('skip'), 'ghost', go)),
          ], el);
        }

        function stepHow() {
          setBody(body, [
            h('p', { class: 'tq' }, tr('tl_q3')),
            h('div', { class: 'chips wrap' }, get('tl_how').map(([id, label]) => h('button', { class: 'chip big', type: 'button', onclick: () => { state.how = id; result(); } }, label))),
          ], el);
        }

        function draft() {
          const parts = state.topics.map((id) => get('tl_body')[id]).filter(Boolean);
          const open = state.how === 'person' ? tr('tl_open_person') : get('tl_open_text')[state.who];
          const middle = parts.length ? tr('tl_lately', { list: parts.join(tr('tl_and')) }) : tr('tl_lately_none');
          return [open, middle, get('tl_ask')[state.who]].join(' ');
        }

        function result() {
          const area = h('textarea', { class: 'tl-draft', rows: '6', 'aria-label': tr('tl_result') });
          area.value = draft();
          const copy = btn(tr('tl_copy'), 'primary', async () => {
            try { await navigator.clipboard.writeText(area.value); copy.textContent = tr('tl_copied'); } catch (e) { area.select(); }
          });
          setBody(body, [
            h('p', { class: 'tresult' }, tr('tl_result')), area,
            h('ul', { class: 'tl-tips' }, get('tl_tips').map((x) => h('li', {}, x))),
            h('p', { class: 'tnote' }, tr('tl_safe')),
            h('div', { class: 'tactions' }, copy,
              btn(tr('tl_nerves', { name }), 'ghost', () => { say(tr('tl_say')); }),
              btn(tr('tl_redo'), 'ghost', () => { state.who = null; state.topics = []; state.how = null; stepWho(); })),
          ], el);
        }

        stepWho();
      });
    }

    /* ------------------------------ calm sounds ------------------------------ */
    // Generated in the browser with the Web Audio API (filtered noise), so there
    // are no audio files to load and nothing leaves the device.
    function calm() {
      return card('calm', '🎧', tr('cm_title'), (body, { cleanup, el }) => {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) { setBody(body, [h('p', { class: 'tresult' }, tr('cm_nosupport'))], el); return; }
        let ctx = null, master = null, nodes = [], current = null, timer = null, minutes = 30, volume = 0.5;
        const status = h('p', { class: 'tresult small', 'aria-live': 'polite' }, '');

        function teardown(fade) {
          clearTimeout(timer); timer = null;
          const old = nodes; nodes = [];
          if (master && fade) { try { master.gain.setTargetAtTime(0, ctx.currentTime, 0.25); } catch (e) { /* closed */ } }
          setTimeout(() => old.forEach((n) => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) { /* already stopped */ } }), fade ? 900 : 0);
        }

        function level() { return 0.02 + volume * volume * 0.5; } // gentle curve, never loud

        function play(id) {
          teardown(false);
          if (!ctx) { ctx = new Ctx(); master = ctx.createGain(); master.connect(ctx.destination); }
          if (ctx.state === 'suspended') ctx.resume();
          const len = ctx.sampleRate * 4;
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
          const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
          const filters = [];
          const bq = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; filters.push(n); return n; };
          let chain;
          const extra = [];
          if (id === 'rain') chain = [bq('highpass', 500), bq('lowpass', 7000)];
          else if (id === 'fan') chain = [bq('lowpass', 900), bq('peaking', 220, 0.8)];
          else {
            chain = [bq('lowpass', 520)];
            const swell = ctx.createGain(); swell.gain.value = 0.55; filters.push(swell); chain.push(swell);
            const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
            const depth = ctx.createGain(); depth.gain.value = 0.4;
            lfo.connect(depth); depth.connect(swell.gain); lfo.start(); extra.push(lfo, depth);
          }
          let last = src;
          chain.forEach((n) => { last.connect(n); last = n; });
          last.connect(master);
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.setValueAtTime(0, ctx.currentTime);
          master.gain.setTargetAtTime(level(), ctx.currentTime, 0.4);
          src.start();
          nodes = [src, ...filters, ...extra];
          current = id;
          const label = get('cm_sounds').find((s) => s[0] === id)[2];
          status.textContent = tr('cm_playing', { sound: label });
          clearTimeout(timer);
          if (minutes > 0) timer = setTimeout(() => { teardown(true); current = null; status.textContent = tr('cm_ended'); refresh(); }, minutes * 60000);
          refresh();
        }

        function stop() { teardown(true); current = null; status.textContent = ''; refresh(); }
        cleanup(() => { teardown(false); if (ctx) { const c = ctx; ctx = null; setTimeout(() => { try { c.close(); } catch (e) { /* closed */ } }, 50); } });

        const soundBtns = get('cm_sounds').map(([id, icon, label]) => {
          const b = h('button', { class: 'chip big', type: 'button', 'aria-pressed': 'false', onclick: () => play(id) }, h('span', { 'aria-hidden': 'true' }, icon), ' ' + label);
          b.dataset.id = id;
          return b;
        });
        const timerBtns = get('cm_t').map(([mins, label]) => {
          const b = h('button', { class: 'chip toggle', type: 'button', 'aria-pressed': String(mins === minutes), onclick: () => {
            minutes = mins; timerBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            if (current) play(current);
          } }, label);
          return b;
        });
        const vol = h('input', { class: 'cm-vol', type: 'range', min: '0', max: '1', step: '0.05', value: String(volume), 'aria-label': tr('cm_vol') });
        vol.addEventListener('input', () => { volume = Number(vol.value); if (ctx && master && current) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.1); });
        const stopBtn = btn(tr('cm_stop'), 'ghost', stop);
        function refresh() {
          soundBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === current)));
          stopBtn.disabled = !current;
        }
        refresh();
        setBody(body, [
          h('p', { class: 'tq' }, tr('cm_hint')),
          h('div', { class: 'chips wrap' }, soundBtns),
          h('p', { class: 'tnote' }, tr('cm_vol')), vol,
          h('p', { class: 'tnote' }, tr('cm_timer')), h('div', { class: 'chips wrap' }, timerBtns),
          status, h('div', { class: 'tactions' }, stopBtn),
        ], el);
      });
    }

    /* ------------------- tools popover / suggestions / follow-ups ------------------ */
    // One entry point for the tools: a "+" button beside the message box that
    // opens a compact list (the same pattern chat apps use for attachments and
    // tools). No big menu card in the conversation, no duplicate chip row.
    const TOOL_FNS = { checkin, mood, plan, breathe, calm, ground, write, untangle, tell, wins, distract };
    const TOOL_ORDER = ['checkin', 'mood', 'plan', 'breathe', 'calm', 'ground', 'write', 'untangle', 'tell', 'wins', 'distract'];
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

    // Always last in a row of preset replies: opens the big message box.
    function typeChip() {
      return h('button', { class: 'qchip type-own', type: 'button', onclick: () => opts.expandInput() }, '✍️ ' + tr('type_own'));
    }

    function clearFollowups() {
      thread.querySelectorAll('.followups, .suggest').forEach((n) => n.remove());
    }

    // The opening question. Sol asks "How are you doing today?" and five faces
    // sit under it. A tap is the person's answer: it appears as their message and
    // Sol's follow-up (asking what is behind a low answer, what is going well
    // for a good one) is written here, so it works with no AI call and uses no
    // quota. Tappable starters then lead into the real conversation. Typing an
    // answer instead goes to the model as usual.
    const OPEN_ICONS = ['😣', '😕', '😐', '🙂', '😄'];
    function suggestions() {
      clearFollowups();
      const faces = get('faces');
      const row = h('div', { class: 'suggest opening', role: 'group', 'aria-label': tr('op_label') },
        ...faces.map((label, i) => h('button', { class: 'qchip mood', type: 'button', onclick: () => answerOpening(i + 1) }, OPEN_ICONS[i] + ' ' + label)));
      thread.append(row);
      opts.scroll(row);
      return row;
    }

    function answerOpening(score) {
      clearFollowups();
      opts.localTurn(get('op_say')[score - 1], get('op_bot')[score - 1]);
      const starters = get('op_chips')[score <= 2 ? 'low' : score === 3 ? 'mid' : 'good'];
      const rows = [h('div', { class: 'followups', role: 'group' },
        ...starters.map(([label, text]) => h('button', { class: 'qchip', type: 'button', onclick: () => { if (say(text)) clearFollowups(); } }, label)), typeChip())];
      if (score === 1) {
        rows.push(h('div', { class: 'followups' },
          h('span', { class: 'tnote' }, tr('ci_help')),
          h('a', { class: 'qchip', href: 'tel:988' }, opts.t('crisis2')),
          h('a', { class: 'qchip', href: 'sms:741741&body=HOME' }, opts.t('crisis3'))));
      }
      const A = canKeep();
      if (A) {
        const note = h('p', { class: 'tnote' });
        rows.push(h('div', { class: 'followups' }, note));
        A.saveMood(score, []).then((r) => { if (r && r.ok) note.textContent = tr('md_saved'); else note.parentNode.remove(); });
      }
      rows.forEach((r) => thread.append(r));
      opts.scroll(rows[0]);
    }

    function followups() {
      clearFollowups();
      const row = h('div', { class: 'followups', role: 'group' },
        ...get('fu').map(([label, text]) => h('button', { class: 'qchip', type: 'button', onclick: () => { if (say(text)) clearFollowups(); } }, label)), typeChip());
      thread.append(row);
      return row;
    }

    return { open, mountTools, suggestions, followups, clearFollowups, showTools };
  }

  window.MindspaceToolkit = { create, _strings: S };
})();
