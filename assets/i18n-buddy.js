// MindSpace — strings for the desktop buddy (buddy.html).
//
// English and Spanish only, AI-drafted and NOT reviewed by a fluent speaker.
// French, Hindi and Chinese fall back to English (see t() in i18n.js).
// The notification texts are deliberately plain: they can show on a lock
// screen or a shared screen, so they never say anything about mental health,
// moods or what was talked about.
(function () {
  const add = {
    b_sub: { en: 'your buddy', es: 'tu compañera' },
    b_menu_h: { en: 'Hi, I’m Sol.', es: 'Hola, soy Sol.' },
    b_menu_p: { en: 'I’m here whenever you want to talk, or just check in.', es: 'Estoy aquí cuando quieras hablar, o solo saludar.' },
    b_talk: { en: 'Talk now', es: 'Hablar ahora' },
    b_talk_sub: { en: 'A quick chat right here', es: 'Una charla rápida, aquí mismo' },
    b_new: { en: 'New conversation', es: 'Nueva conversación' },
    b_new_sub: { en: 'Start fresh with Sol', es: 'Empieza de cero con Sol' },
    b_web: { en: 'Open MindSpace in my browser', es: 'Abrir MindSpace en mi navegador' },
    b_web_sub: { en: 'A new chat, on the website', es: 'Un chat nuevo, en el sitio web' },
    b_settings: { en: 'Settings', es: 'Ajustes' },
    b_min: { en: 'Minimize', es: 'Minimizar' },
    b_back: { en: 'Back', es: 'Volver' },
    b_orb: { en: 'Talk to Sol', es: 'Hablar con Sol' },

    b_signin_h: { en: 'Sign in to use your buddy', es: 'Inicia sesión para usar tu compañera' },
    b_signin_p: {
      en: 'The buddy checks in with you and keeps your chats in your account. It works only when you’re signed in.',
      es: 'La compañera te saluda y guarda tus chats en tu cuenta. Solo funciona con la sesión iniciada.',
    },
    b_login: { en: 'Log in', es: 'Iniciar sesión' },
    b_signup: { en: 'Create an account', es: 'Crear una cuenta' },
    b_offline: {
      en: 'I can’t reach MindSpace right now. I’ll keep trying, and check-ins wait until it’s back.',
      es: 'No puedo conectar con MindSpace ahora. Seguiré intentándolo; los saludos esperan hasta que vuelva.',
    },

    b_set_h: { en: 'Settings', es: 'Ajustes' },
    b_setup_h: { en: 'Set up your buddy', es: 'Configura tu compañera' },
    b_setup_p: {
      en: 'Choose how and when Sol checks in. Nothing starts until you press Save, and you can change this any time.',
      es: 'Elige cómo y cuándo te saluda Sol. Nada empieza hasta que pulses Guardar, y puedes cambiarlo cuando quieras.',
    },
    b_set_startup: { en: 'Ask how I’m doing when I start my computer', es: 'Preguntarme cómo estoy al encender el ordenador' },
    b_set_nudges: { en: 'Check in during the day', es: 'Saludarme durante el día' },
    b_set_every: { en: 'Every', es: 'Cada' },
    b_hours: { en: '{n} hours', es: '{n} horas' },
    b_set_rough: {
      en: 'If the day starts rough, I’ll check in a little more often.',
      es: 'Si el día empieza difícil, te saludaré un poco más seguido.',
    },
    b_set_quiet: { en: 'Quiet hours', es: 'Horas de silencio' },
    b_to: { en: 'to', es: 'a' },
    b_set_auto: { en: 'Open the buddy when I turn on my computer', es: 'Abrir la compañera al encender el ordenador' },
    b_save: { en: 'Save', es: 'Guardar' },
    b_saved: { en: 'Saved.', es: 'Guardado.' },
    b_notnow: { en: 'Not now (no check-ins)', es: 'Ahora no (sin saludos)' },
    b_pause_1h: { en: 'Pause for 1 hour', es: 'Pausar 1 hora' },
    b_pause_today: { en: 'Pause until tomorrow', es: 'Pausar hasta mañana' },
    b_resume: { en: 'Resume check-ins', es: 'Reanudar saludos' },
    b_paused_until: { en: 'Paused until {time}', es: 'En pausa hasta las {time}' },
    b_test: { en: 'Send a test check-in', es: 'Enviar un saludo de prueba' },
    b_test_blocked: {
      en: 'Notifications are blocked for this app. Allow them in your system settings to get check-ins.',
      es: 'Las notificaciones están bloqueadas para esta app. Actívalas en los ajustes del sistema para recibir saludos.',
    },
    b_hide: { en: 'Hide the buddy', es: 'Ocultar la compañera' },
    b_hide_note: { en: 'Use the tray icon to bring it back.', es: 'Usa el icono de la bandeja para volver a mostrarla.' },
    b_logout: { en: 'Sign out', es: 'Cerrar sesión' },
    b_privacy: {
      en: 'Notifications are quiet and just say hello. They never show what you talked about.',
      es: 'Las notificaciones son discretas y solo saludan. Nunca muestran de qué hablaste.',
    },
    b_webnote: {
      en: 'You’re viewing this in a browser tab. The desktop app adds the floating buddy, check-ins while the browser is closed, and starting with your computer.',
      es: 'Estás viendo esto en una pestaña del navegador. La app de escritorio añade la compañera flotante, saludos con el navegador cerrado y el inicio con el ordenador.',
    },

    b_n_title: { en: 'Sol', es: 'Sol' },
    b_bubble_daily: { en: 'Hey, how are you doing today?', es: 'Hola, ¿cómo estás hoy?' },
    b_peek_x: { en: 'Dismiss', es: 'Cerrar' },
    b_n_normal: { en: 'Hey, just checking in. How’s your day going?', es: 'Hola, solo paso a saludar. ¿Cómo va tu día?' },
    b_n_rough: { en: 'Thinking of you. Want to talk, or just tap how it’s going?', es: 'Pensando en ti. ¿Quieres hablar, o solo tocar cómo vas?' },
  };
  Object.assign(window.MindspaceI18n.I18N, add);
})();
