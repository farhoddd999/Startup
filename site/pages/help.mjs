import { page, stars, SITE } from '../layout.mjs';

const both = (en, es) => `<div data-lang="en">${en}</div><div data-lang="es" lang="es" hidden>${es}</div>`;
const mail = `<a href="mailto:${SITE.contact}">${SITE.contact}</a>`;
const qa = (q, a) => `<details><summary>${q}</summary><div class="prose">${a}</div></details>`;

export default page({
  path: '/help/',
  title: 'Help',
  description: 'Help with Hearth: getting started, the microphone, private listening, recordings, moving to a new phone, deleting your information, and how to reach us.',
  body: `
<section class="page-hero night">
  ${stars(30)}
  <div class="wrap">
    <span class="eyebrow">Help</span>
    ${both('<h1>How can we help?</h1><p class="lead">Answers to common questions. Still stuck? Write to us and a person will reply within three working days.</p>',
      '<h1>¿Cómo le podemos ayudar?</h1><p class="lead">Respuestas a preguntas comunes. ¿Sigue con dudas? Escríbanos y una persona le responderá en tres días hábiles.</p>')}
    <div class="lang-switch" role="group" aria-label="Language / Idioma"><button type="button" data-set-lang="en" aria-pressed="true">English</button><button type="button" data-set-lang="es" aria-pressed="false">Español</button></div>
  </div>
</section>

<section class="band paper" data-read aria-labelledby="faqTitle">
  <div class="wrap">
    <h2 id="faqTitle" class="sr-only">Questions</h2>
    <div class="faq">${both(`
      ${qa('How do I start?', '<p>Open Hearth and follow the questions. It asks for your child’s first name and what they love, then a short, private check of which sounds you know. Every screen can be read to you: press and hold any button.</p>')}
      ${qa('Does Hearth need the microphone?', '<p>No. With the microphone, Hearth follows you as you read and helps when you get stuck. Without it, you tap any word when you want help. You can change this any time in <b>Settings</b>.</p>')}
      ${qa('Is my voice sent anywhere?', '<p>With private listening, no: your voice is turned into words on your phone. Most phones need a one-time download of Hearth’s speech pack (about 28 MB, best on Wi-Fi). <b>Settings</b> shows how your phone is listening. See <a href="/privacy/">Privacy</a> for the details.</p>')}
      ${qa('Hearth isn’t hearing me.', '<p>Check that the microphone is allowed for Hearth in your phone’s settings. Read a little closer to the phone, somewhere quiet. If private listening is still getting ready, Hearth uses tapping until it’s done. If nothing works, choose tapping in <b>Settings</b> and tell us what happened.</p>')}
      ${qa('Can my child hear me read when I’m away?', '<p>Yes. At story time, tap the record button. Your child can play your reading later, and you can send it to family as one sound file, or put it on a Yoto card or Creative-Tonie. Recordings stay on your phone until you send or delete them.</p>')}
      ${qa('I have a new phone.', '<p>On the old phone, open <b>Settings</b> and tap <b>Save a backup</b>. Open that file in Hearth on the new phone (<b>Restore a backup</b>). Recordings stay on the old phone.</p>')}
      ${qa('How do I delete my information?', '<p><b>Settings → Start over</b> deletes your names, progress and recordings from the phone. You can also delete recordings one at a time, or remove the speech pack. Uninstalling the app removes everything. We don’t keep accounts or files about you.</p>')}
      ${qa('What does Hearth cost?', '<p>Nothing for families. Schools, libraries and family programs pay for Hearth. There are no ads and no in-app purchases.</p>')}
    `, `
      ${qa('¿Cómo empiezo?', '<p>Abra Hearth y siga las preguntas. Le pide el primer nombre de su hijo y lo que le gusta, y luego una prueba corta y privada de los sonidos que conoce. Cada pantalla se puede leer en voz alta: mantenga presionado cualquier botón.</p>')}
      ${qa('¿Hearth necesita el micrófono?', '<p>No. Con el micrófono, Hearth sigue su lectura y le ayuda cuando se traba. Sin él, usted toca cualquier palabra cuando quiere ayuda. Puede cambiarlo cuando quiera en <b>Ajustes</b>.</p>')}
      ${qa('¿Se envía mi voz a algún lado?', '<p>Con la escucha privada, no: su voz se convierte en palabras en su teléfono. La mayoría de los teléfonos necesitan una descarga de una sola vez del paquete de voz de Hearth (unos 28 MB, mejor con wifi). <b>Ajustes</b> muestra cómo escucha su teléfono.</p>')}
      ${qa('Hearth no me escucha.', '<p>Revise que el micrófono esté permitido para Hearth en los ajustes de su teléfono. Lea un poco más cerca del teléfono, en un lugar tranquilo. Si la escucha privada se está preparando, Hearth usa el modo de tocar hasta que esté lista. Si nada funciona, elija tocar en <b>Ajustes</b> y cuéntenos qué pasó.</p>')}
      ${qa('¿Mi hijo puede escucharme leer cuando no estoy?', '<p>Sí. En la hora del cuento, toque el botón de grabar. Su hijo puede escuchar su lectura después, y usted puede enviarla a su familia como un archivo de sonido, o ponerla en una tarjeta Yoto o un Creative-Tonie.</p>')}
      ${qa('Tengo un teléfono nuevo.', '<p>En el teléfono viejo, abra <b>Ajustes</b> y toque <b>Guardar una copia</b>. Abra ese archivo en Hearth en el teléfono nuevo (<b>Restaurar una copia</b>). Las grabaciones se quedan en el teléfono viejo.</p>')}
      ${qa('¿Cómo borro mi información?', '<p><b>Ajustes → Empezar de nuevo</b> borra sus nombres, su progreso y sus grabaciones del teléfono. También puede borrar grabaciones una por una o quitar el paquete de voz. Si desinstala la app, se borra todo.</p>')}
      ${qa('¿Cuánto cuesta Hearth?', '<p>Nada para las familias. Las escuelas, bibliotecas y programas familiares pagan Hearth. No hay anuncios ni compras dentro de la app.</p>')}
    `)}</div>
  </div>
</section>

<section class="band paper-2" aria-labelledby="contactTitle">
  <div class="wrap">
    ${both(`<h2 id="contactTitle">Contact us</h2><p class="lead">Email ${mail}. A person reads every message and replies within three working days, in English or Spanish. Found a security problem? Write to the same address.</p><p>More: <a href="/privacy/">Privacy</a> · <a href="/privacy-policy/">Privacy policy</a> · <a href="/testers/">Tester guide</a></p>`,
      `<h2>Contáctenos</h2><p class="lead">Escriba a ${mail}. Una persona lee cada mensaje y responde en tres días hábiles, en inglés o en español.</p><p>Más: <a href="/privacy/">Privacidad</a> · <a href="/privacy-policy/">Política de privacidad</a> · <a href="/testers/">Guía para probar</a></p>`)}
  </div>
</section>
`,
});
