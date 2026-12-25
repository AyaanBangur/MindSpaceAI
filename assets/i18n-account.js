// MindSpace — strings for the home page layout, accounts and the chat sidebar.
//
// English and Spanish only, AI-drafted and NOT reviewed by a fluent speaker.
// French, Hindi and Chinese fall back to English (see t() in i18n.js), and
// their pages already carry the "beta translation" note.
(function () {
  const add = {
    // ---- nav / signed-in state
    nav_login: { en: 'Log in', es: 'Iniciar sesión' },
    nav_signup: { en: 'Sign up', es: 'Crear cuenta' },
    nav_chats: { en: 'My chats', es: 'Mis chats' },
    nav_logout: { en: 'Log out', es: 'Cerrar sesión' },

    // ---- home page
    mission_eyebrow: { en: 'Our mission', es: 'Nuestra misión' },
    mission_p: {
      en: 'No teenager should have to carry a hard day alone. MindSpace is a calm, private place to say what’s going on, at any hour, with a guide who listens, never judges, and is always honest that it’s an AI. And when it matters, a real person is one tap away.',
      es: 'Ningún adolescente debería cargar solo con un día difícil. MindSpace es un lugar tranquilo y privado para contar lo que pasa, a cualquier hora, con una guía que escucha, nunca juzga y siempre es honesta sobre ser una IA. Y cuando importa, una persona real está a un toque de distancia.',
    },
    cta_account: { en: 'Create a free account', es: 'Crear una cuenta gratis' },
    hero_note: {
      en: 'No account needed to talk. Accounts are only for saving your chats.',
      es: 'No necesitas cuenta para hablar. Las cuentas son solo para guardar tus chats.',
    },
    p1_h: { en: 'Private by default', es: 'Privado por defecto' },
    p1_p: { en: 'Talk without an account. Nothing is saved unless you choose to.', es: 'Habla sin cuenta. No se guarda nada a menos que tú lo elijas.' },
    p2_h: { en: 'Honest about what it is', es: 'Honesta sobre lo que es' },
    p2_p: { en: 'An AI guide, not a therapist or a doctor, and it always says so.', es: 'Una guía de IA, no una terapeuta ni una doctora, y siempre lo dice.' },
    p3_h: { en: 'A real person, one tap away', es: 'Una persona real, a un toque' },
    p3_p: { en: '988 and the Crisis Text Line stay at the top of every page.', es: 'El 988 y la Línea de Texto de Crisis están arriba en cada página.' },
    ways_h: { en: 'Two ways to use MindSpace', es: 'Dos formas de usar MindSpace' },
    way1_h: { en: 'Just talk', es: 'Solo hablar' },
    way1_p: {
      en: 'No account, no sign-up. Nothing is saved: when you close the tab, the conversation is gone.',
      es: 'Sin cuenta ni registro. No se guarda nada: al cerrar la pestaña, la conversación desaparece.',
    },
    way2_badge: { en: 'Best for saving your chats', es: 'Lo mejor para guardar tus chats' },
    way2_h: { en: 'With a free account', es: 'Con una cuenta gratis' },
    way2_li1: { en: 'Every chat is saved and named for you automatically', es: 'Cada chat se guarda y se nombra solo' },
    way2_li2: { en: 'Pick up any conversation later from the sidebar', es: 'Retoma cualquier conversación después desde la barra lateral' },
    way2_li3: { en: 'Rename or delete a chat, or your whole account, any time', es: 'Cambia el nombre o borra un chat, o toda tu cuenta, cuando quieras' },
    way2_li4: { en: 'No email needed: just a username and a password', es: 'Sin correo: solo un nombre de usuario y una contraseña' },
    way2_cta: { en: 'Create an account', es: 'Crear una cuenta' },
    way2_login: { en: 'Already have one? Log in', es: '¿Ya tienes una? Inicia sesión' },
    signedin_p: { en: 'You’re signed in as {name}. Your chats are saved to your account.', es: 'Iniciaste sesión como {name}. Tus chats se guardan en tu cuenta.' },
    cta_chats: { en: 'Open my chats →', es: 'Abrir mis chats →' },

    // ---- account page
    acct_login_h: { en: 'Welcome back', es: 'Qué bueno verte de nuevo' },
    acct_signup_h: { en: 'Create a free account', es: 'Crea una cuenta gratis' },
    label_username: { en: 'Username', es: 'Nombre de usuario' },
    label_password: { en: 'Password', es: 'Contraseña' },
    pw_show: { en: 'Show', es: 'Mostrar' },
    pw_hide: { en: 'Hide', es: 'Ocultar' },
    btn_login: { en: 'Log in', es: 'Iniciar sesión' },
    btn_signup: { en: 'Create account', es: 'Crear cuenta' },
    signup_note: {
      en: 'No email needed. Pick a username that isn’t your real name. Next you’ll get a recovery code: it’s the only way to reset a forgotten password.',
      es: 'No necesitas correo. Elige un nombre de usuario que no sea tu nombre real. A continuación recibirás un código de recuperación: es la única forma de restablecer una contraseña olvidada.',
    },
    signup_store: {
      en: 'We store your username, a scrambled version of your password, and the chats you have while signed in. You can delete any chat, or your whole account, at any time.',
      es: 'Guardamos tu nombre de usuario, una versión codificada de tu contraseña y los chats que tengas con la sesión iniciada. Puedes borrar cualquier chat, o toda tu cuenta, cuando quieras.',
    },
    back_anon: { en: 'Rather not? Talk without an account →', es: '¿Prefieres no hacerlo? Habla sin cuenta →' },
    err_username_invalid: { en: 'Usernames are 3 to 24 letters, numbers, dots, dashes or underscores.', es: 'Los nombres de usuario tienen de 3 a 24 letras, números, puntos, guiones o guiones bajos.' },
    err_password_short: { en: 'Passwords need at least 8 characters.', es: 'Las contraseñas necesitan al menos 8 caracteres.' },
    err_password_weak: { en: 'That password is too easy to guess. Try a longer one.', es: 'Esa contraseña es muy fácil de adivinar. Prueba una más larga.' },
    err_password_long: { en: 'That password is too long (128 characters at most).', es: 'Esa contraseña es demasiado larga (máximo 128 caracteres).' },
    err_username_taken: { en: 'That username is taken. Try another.', es: 'Ese nombre de usuario ya existe. Prueba otro.' },
    err_bad_credentials: { en: 'Wrong username or password.', es: 'Nombre de usuario o contraseña incorrectos.' },
    err_too_many_attempts: { en: 'Too many tries. Please wait a few minutes and try again.', es: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' },
    err_network: { en: 'Couldn’t reach the server. Is the backend running?', es: 'No se pudo conectar con el servidor. ¿Está corriendo el backend?' },
    err_generic: { en: 'Something went wrong. Please try again.', es: 'Algo salió mal. Inténtalo de nuevo.' },

    // ---- chat page: sidebar
    side_toggle: { en: 'Your chats', es: 'Tus chats' },
    side_new: { en: 'New chat', es: 'Nuevo chat' },
    side_empty: { en: 'Your chats will show up here.', es: 'Tus chats aparecerán aquí.' },
    grp_today: { en: 'Today', es: 'Hoy' },
    grp_yesterday: { en: 'Yesterday', es: 'Ayer' },
    grp_week: { en: 'Previous 7 days', es: 'Últimos 7 días' },
    grp_older: { en: 'Older', es: 'Anteriores' },
    chat_fallback: { en: 'Chat · {date}', es: 'Chat · {date}' },
    chat_rename: { en: 'Rename chat', es: 'Cambiar nombre' },
    chat_rename_label: { en: 'Chat name', es: 'Nombre del chat' },
    chat_delete: { en: 'Delete chat', es: 'Borrar chat' },
    chat_delete_confirm: { en: 'Delete this chat? This can’t be undone.', es: '¿Borrar este chat? No se puede deshacer.' },
    side_loadfail: { en: 'Couldn’t load your chats.', es: 'No se pudieron cargar tus chats.' },
    side_logout: { en: 'Log out', es: 'Cerrar sesión' },
    side_delete_acct: { en: 'Delete account', es: 'Borrar cuenta' },
    del_h: { en: 'Delete your account?', es: '¿Borrar tu cuenta?' },
    del_p: {
      en: 'This permanently deletes your account and every saved chat. Enter your password to confirm.',
      es: 'Esto borra para siempre tu cuenta y todos tus chats guardados. Escribe tu contraseña para confirmar.',
    },
    del_confirm: { en: 'Delete everything', es: 'Borrar todo' },
    del_cancel: { en: 'Cancel', es: 'Cancelar' },
    not_saved: {
      en: 'That message wasn’t saved to your account (chat limit reached). Your chat still works.',
      es: 'Ese mensaje no se guardó en tu cuenta (límite de chats alcanzado). Tu chat sigue funcionando.',
    },
    acct_nudge: { en: 'Want to keep your chats? Create a free account', es: '¿Quieres conservar tus chats? Crea una cuenta gratis' },
    composer_placeholder_acct: { en: 'Type anything. This chat is saved to your account.', es: 'Escribe lo que sea. Este chat se guarda en tu cuenta.' },
    composer_note_acct: {
      en: 'Signed in as {name} · chats saved to your account · not a replacement for 988 or a real person',
      es: 'Sesión iniciada como {name} · chats guardados en tu cuenta · no reemplaza al 988 ni a una persona real',
    },

    // ---- chat upgrades
    side_search: { en: 'Search chats', es: 'Buscar chats' },
    side_nomatch: { en: 'No chats match that.', es: 'Ningún chat coincide.' },
    temp_btn: { en: 'Temporary chat: not saved', es: 'Chat temporal: no se guarda' },
    temp_on: { en: 'Temporary chat is on. New messages here are not saved to your account.', es: 'El chat temporal está activado. Los mensajes nuevos no se guardan en tu cuenta.' },
    temp_off: { en: 'Temporary chat is off. Your next message starts a new saved chat.', es: 'El chat temporal está desactivado. Tu próximo mensaje empieza un chat guardado.' },
    composer_placeholder_temp: { en: 'Temporary chat: this is not saved.', es: 'Chat temporal: esto no se guarda.' },
    copy_msg: { en: 'Copy message', es: 'Copiar mensaje' },
    copied_msg: { en: 'Copied', es: 'Copiado' },
    export_btn: { en: 'Download this chat', es: 'Descargar este chat' },
    export_you: { en: 'You', es: 'Tú' },
    export_head: { en: 'MindSpace chat with {name}', es: 'Chat de MindSpace con {name}' },
    export_foot: { en: 'MindSpace is an AI guide, not therapy or medical care. In crisis: call or text 988 (US).', es: 'MindSpace es una guía de IA, no terapia ni atención médica. En crisis: llama o escribe al 988 (EE. UU.).' },
    // ---- recovery code (shown once; the only way back in without email)
    rc_h: { en: 'Save your recovery code', es: 'Guarda tu código de recuperación' },
    rc_p: {
      en: 'If you forget your password, this code is the only way back into your account. We can’t look it up or email it, and it is only shown this once. Keep it somewhere safe, like a notes app or a screenshot only you can see.',
      es: 'Si olvidas tu contraseña, este código es la única forma de volver a entrar en tu cuenta. No podemos buscarlo ni enviarlo por correo, y solo se muestra esta vez. Guárdalo en un lugar seguro, como una app de notas o una captura que solo tú veas.',
    },
    rc_after_reset: {
      en: 'Your password is changed. Here is your new recovery code (the old one no longer works). Keep it somewhere safe.',
      es: 'Tu contraseña ha cambiado. Este es tu nuevo código de recuperación (el anterior ya no funciona). Guárdalo en un lugar seguro.',
    },
    rc_copy: { en: 'Copy', es: 'Copiar' },
    rc_copied: { en: 'Copied', es: 'Copiado' },
    rc_download: { en: 'Download', es: 'Descargar' },
    rc_saved: { en: 'I’ve saved my recovery code', es: 'He guardado mi código de recuperación' },
    rc_continue: { en: 'Continue to my chats', es: 'Continuar a mis chats' },
    rc_done: { en: 'Done', es: 'Listo' },
    rc_file: {
      en: 'MindSpace recovery code\nUsername: {name}\nRecovery code: {code}\n\nAnyone with your username and this code can reset your password, so keep it private. Using it once gives you a new code.\n',
      es: 'Código de recuperación de MindSpace\nUsuario: {name}\nCódigo de recuperación: {code}\n\nQuien tenga tu usuario y este código puede restablecer tu contraseña, así que mantenlo en privado. Al usarlo una vez recibes un código nuevo.\n',
    },
    // ---- forgot password
    forgot_link: { en: 'Forgot your password?', es: '¿Olvidaste tu contraseña?' },
    forgot_h: { en: 'Reset your password', es: 'Restablece tu contraseña' },
    forgot_p: {
      en: 'Enter your username, the recovery code you saved when you signed up, and a new password.',
      es: 'Escribe tu nombre de usuario, el código de recuperación que guardaste al registrarte y una contraseña nueva.',
    },
    forgot_lost: {
      en: 'No code? Then there is no way to recover the account, but you can always create a new one.',
      es: '¿Sin código? Entonces no hay forma de recuperar la cuenta, pero siempre puedes crear una nueva.',
    },
    label_code: { en: 'Recovery code', es: 'Código de recuperación' },
    label_newpw: { en: 'New password', es: 'Contraseña nueva' },
    btn_reset: { en: 'Reset password', es: 'Restablecer contraseña' },
    back_login: { en: 'Back to log in', es: 'Volver a iniciar sesión' },
    err_bad_recovery: { en: 'That username and recovery code don’t match.', es: 'Ese nombre de usuario y ese código de recuperación no coinciden.' },
    // ---- sidebar: get a new code while signed in
    side_newcode: { en: 'New recovery code', es: 'Nuevo código de recuperación' },
    rcn_h: { en: 'Get a new recovery code', es: 'Obtén un nuevo código de recuperación' },
    rcn_p: {
      en: 'This replaces your old code, which will stop working. Enter your password to continue.',
      es: 'Esto reemplaza tu código anterior, que dejará de funcionar. Escribe tu contraseña para continuar.',
    },
    rcn_confirm: { en: 'Get new code', es: 'Obtener nuevo código' },
    rcn_shown: {
      en: 'Here is your new recovery code. Save it now: it is only shown once.',
      es: 'Este es tu nuevo código de recuperación. Guárdalo ahora: solo se muestra una vez.',
    },
  };
  Object.assign(window.MindspaceI18n.I18N, add);
})();
