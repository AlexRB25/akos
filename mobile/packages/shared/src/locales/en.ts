// Inglés del código compartido (español → inglés). Las apps tienen su propio archivo en src/locales/en.ts.
export const en: Record<string, string> = {
  // language.tsx
  Automático: "Automatic",
  "Idioma del teléfono: {idioma}": "Phone language: {idioma}",
  Idioma: "Language",

  // format.ts: WEEKDAYS y WEEKDAYS_SHORT
  Domingo: "Sunday",
  Lunes: "Monday",
  Martes: "Tuesday",
  Miércoles: "Wednesday",
  Jueves: "Thursday",
  Viernes: "Friday",
  Sábado: "Saturday",
  Dom: "Sun",
  Lun: "Mon",
  Mar: "Tue",
  Mié: "Wed",
  Jue: "Thu",
  Vie: "Fri",
  Sáb: "Sat",

  // format.ts: STATUS_LABEL
  "Esperando respuesta": "Awaiting response",
  Confirmada: "Confirmed",
  "No aceptada": "Declined",
  Cancelada: "Canceled",
  "Sin respuesta": "No response",
  Terminada: "Completed",
  "No asistió": "No-show",

  // format.ts: MODE_LABEL
  "En su local": "At their place",
  "A domicilio": "House call",
  "En línea": "Online",

  // format.ts
  "A cotizar": "Quote on request",
  "Desde {precio}": "From {precio}",

  // plan.ts
  "{usados} de {limite}": "{usados} of {limite}",
  "{beneficio}: ilimitado": "{beneficio}: unlimited",

  // push.ts
  Avisos: "Notifications",

  // location.ts
  "Permite el acceso a tu ubicación o escribe una dirección.": "Allow location access or enter an address.",
  "Mi ubicación": "My location",
  "Escribe calle, colonia o ciudad.": "Enter a street, neighborhood or city.",
  "No encontramos esa dirección. Prueba con colonia y ciudad.": "We couldn't find that address. Try adding the neighborhood and city.",

  // address.tsx
  "Calle, colonia, ciudad": "Street, neighborhood, city",
  "Buscar dirección": "Search address",
  "Usar mi ubicación": "Use my location",
  "Toca el mapa o arrastra el marcador para ajustar el punto exacto.": "Tap the map or drag the pin to set the exact spot.",

  // referral.tsx
  "¿Te invitó alguien?": "Did someone invite you?",
  "Escribe el código de la persona que te recomendó Akos y ella gana créditos.":
    "Enter the code of the person who recommended Akos to you and they'll earn credits.",
  "Ej.: 3FA9C1": "E.g. 3FA9C1",
  "Usar código": "Use code",
  "Ese es tu propio código.": "That's your own code.",
  "Ese código no existe o ya no se puede usar.": "That code doesn't exist or can no longer be used.",
  "¡Listo! Gracias por venir de parte de {nombre}.": "All set! Thanks for coming on behalf of {nombre}.",

  // supabase.ts
  "No tienes permiso para hacer esto.": "You don't have permission to do this.",
  "No se pudo conectar con el servidor. Revisa tu conexión.": "Couldn't connect to the server. Check your connection.",
  "Eso ya existe.": "That already exists.",
  "Correo o contraseña incorrectos.": "Incorrect email or password.",
  "Ya existe una cuenta con ese correo.": "An account with that email already exists.",
  "La contraseña es demasiado débil. Usa al menos 8 caracteres.": "That password is too weak. Use at least 8 characters.",
  "Confirma tu correo con el enlace que te enviamos antes de entrar.": "Confirm your email with the link we sent you before signing in.",
  "Demasiados intentos. Espera un momento y vuelve a probar.": "Too many attempts. Wait a moment and try again.",
  "Ese correo no parece válido.": "That email doesn't look valid.",
  "Algo salió mal: {error}": "Something went wrong: {error}",
  "Algo salió mal. Intenta de nuevo.": "Something went wrong. Please try again.",

  // screens.tsx
  "Bienvenido a Akos": "Welcome to Akos",
  "Falta configurar Supabase en el archivo .env.": "Supabase isn't configured in the .env file.",
  Correo: "Email",
  Contraseña: "Password",
  Entrar: "Sign in",
  "Olvidé mi contraseña": "I forgot my password",
  "Escribe tu correo primero.": "Enter your email first.",
  "Te enviamos un enlace para cambiar tu contraseña.": "We sent you a link to change your password.",
  "¿No tienes cuenta? Crear cuenta": "Don't have an account? Sign up",
  "Revisa tu correo": "Check your email",
  "Te enviamos un enlace a {correo} para confirmar tu cuenta. Después vuelve y entra.":
    "We sent a link to {correo} to confirm your account. Then come back and sign in.",
  "Ir a entrar": "Go to sign in",
  "Crear cuenta": "Sign up",
  Nombre: "Name",
  Teléfono: "Phone",
  "Acepto los": "I accept the",
  términos: "terms",
  "y el": "and the",
  "aviso de privacidad": "privacy notice",
  "Acepta los términos para continuar.": "Accept the terms to continue.",
  "La contraseña debe tener al menos 8 caracteres.": "Your password must be at least 8 characters.",
  "¿Ya tienes cuenta? Entrar": "Already have an account? Sign in",
  "No tienes notificaciones": "You have no notifications",
  "Tu cuenta": "Your account",
  "Cambiar foto": "Change photo",
  "Sin nombre": "No name",
  Guardar: "Save",
  Listo: "Done",
  "Datos guardados.": "Your details were saved.",
  Notificaciones: "Notifications",
  Términos: "Terms",
  Privacidad: "Privacy",
  Salir: "Sign out",
  "Borrar mi cuenta": "Delete my account",
  "Borrar cuenta": "Delete account",
  "Se borran tu perfil, tus citas y, si eres profesional, tu perfil profesional. No se puede deshacer.":
    "This deletes your profile, your appointments and, if you're a professional, your professional profile. It can't be undone.",
  Cancelar: "Cancel",
  Borrar: "Delete",
  "No se pudo borrar": "Couldn't delete",
  Traducido: "Translated",
  Original: "Original",
  "Ver original": "See original",
  "Ver traducción": "See translation",
};
