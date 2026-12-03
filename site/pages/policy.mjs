import { page, stars, SITE } from '../layout.mjs';

const mail = `<a href="mailto:${SITE.contact}">${SITE.contact}</a>`;

export default page({
  path: '/privacy-policy/',
  title: 'Privacy policy',
  description: 'Hearth’s full privacy policy: what the app keeps on your phone, the few things that leave it and only when you choose, children’s privacy, how long things are kept, and how to delete them.',
  body: `
<section class="page-hero night">
  ${stars(30)}
  <div class="wrap">
    <span class="eyebrow">Privacy policy</span>
    <h1>Hearth privacy policy</h1>
    <p class="lead">This is the full version. For the short version in plain words, see <a href="/privacy/">Privacy</a>.</p>
  </div>
</section>

<section class="band paper" aria-labelledby="polTitle">
  <div class="wrap">
    <div class="stack prose policy">
      <p class="small muted">Effective 3 December 2026. Applies to the Hearth app (on the web, on Android from Google Play and on iPhone from the App Store) and to this website.</p>

      <h2 id="polTitle">1. Who we are</h2>
      <p>Hearth is a reading coach for parents who find reading hard. In this policy, “Hearth”, “we” and “us” mean the team that makes Hearth. If you have a question about your privacy, write to ${mail}. We reply within three working days.</p>

      <h2>2. The short version</h2>
      <ul>
        <li>Hearth has no accounts. We don’t ask for your name, email address or phone number.</li>
        <li>What you put into Hearth (your child’s first name, your progress, your recordings) is kept on your phone. We can’t see it.</li>
        <li>A few things leave your phone, and only when you choose. They’re listed in section 4.</li>
        <li>No ads, no tracking, no analytics, and we never sell or share data for advertising.</li>
        <li>You can delete everything Hearth keeps about you, at any time, from Settings.</li>
      </ul>

      <h2>3. What Hearth keeps on your phone</h2>
      <p>The app stores these in your phone’s own storage for the app (for the web version, your browser’s storage for this site). They don’t leave your phone unless you send them yourself.</p>
      <ul>
        <li><b>About your family:</b> your child’s first name and age range, what your child calls you, how your family looks in the pictures, and what your child likes. These are used only to put your family into the stories.</li>
        <li><b>Your reading:</b> which sounds and words you know, which stories you’ve read, words to warm up with, stickers, your settings, and how many nights you’ve read.</li>
        <li><b>Recordings</b> of you reading stories, if you make them. If your child talks while you read, their voice is on the recording too.</li>
        <li><b>The speech pack</b>, if you download it: Hearth’s on-device speech recogniser. It’s the same for everyone and contains nothing about you.</li>
      </ul>

      <h2>4. What leaves your phone, and when</h2>
      <ul>
        <li><b>Your voice, while you practise.</b> With private listening (Hearth’s speech pack, or your browser’s own on-device recogniser), your voice is turned into words on your phone and is never sent anywhere. On the web, on a device that can’t listen privately, Hearth only uses your browser’s online speech service if you say yes to it. That service may send the sound of your voice to the company that makes your browser, under that company’s privacy policy. You can turn it off in Settings. The iPhone app never uses an online speech service. Hearth never records or keeps what it hears while you practise.</li>
        <li><b>Asking for a new story.</b> If you ask Hearth to write a new story, we send your reading step and the topics your child likes to our story service, which uses an AI model from Anthropic to write it. We never send names: the story comes back with blanks, and your phone fills in the names. We don’t keep these requests.</li>
        <li><b>Downloading the speech pack.</b> Your phone downloads it from our website. Nothing about you is sent.</li>
        <li><b>Things you choose to send:</b> feedback, tester check-ins, voice messages, a sound file of a recording, a backup file, or a certificate picture. They go where you send them, through your phone’s share menu or email, and you see them first. Feedback includes the app version, your phone type and browser, and how Hearth was listening. It never includes your child’s name unless you type it. If we receive a voice message, we write down what it says and then delete the audio.</li>
        <li><b>Using the website and app.</b> Like any website, our hosting provider receives basic technical details when your phone loads Hearth: your IP address, the page asked for, the time, and your browser type. They keep these in their normal server logs for a short time, for security and to keep the service running. We don’t use these details to identify or follow you.</li>
      </ul>

      <h2>5. Permissions the app asks for</h2>
      <ul>
        <li><b>Microphone:</b> to follow you while you read, to record story time, and to record a voice message for feedback. Only while you’re doing one of those things. You can say no and tap words instead.</li>
        <li><b>Notifications (iPhone app):</b> only if you turn on the daily bedtime reminder. The reminder is scheduled on your phone; nothing is sent to us.</li>
      </ul>

      <h2>6. Children</h2>
      <p>Hearth is made for adults: parents and caregivers. Children don’t use Hearth on their own, and we don’t knowingly collect personal information from children. Your child’s first name stays on your phone. If a recording captures your child’s voice, it stays on your phone unless you choose to send it. If you think we have received information about a child, write to ${mail} and we’ll delete it.</p>

      <h2>7. How long things are kept</h2>
      <ul>
        <li>On your phone: until you delete them (see section 8).</li>
        <li>Feedback and check-ins you send us: until we’ve finished learning from that round of testing, and no longer than 12 months. Voice messages: deleted as soon as we’ve written down what they say.</li>
        <li>Story requests: not kept.</li>
        <li>Hosting logs: our hosting provider’s standard period.</li>
      </ul>

      <h2>8. Your choices, and deleting your information</h2>
      <ul>
        <li><b>Start over</b> (Settings) deletes your names, progress and recordings from the phone.</li>
        <li><b>Delete recordings:</b> one story at a time, or all of them at once in Settings.</li>
        <li><b>Remove the speech pack</b> in Settings.</li>
        <li><b>Uninstalling the app</b> (or clearing this site’s data in your browser) removes everything it kept.</li>
        <li>To ask about, correct or delete anything you’ve sent us, write to ${mail}. Because we don’t hold accounts or files about you, there is usually nothing on our side to delete.</li>
      </ul>
      <p>Depending on where you live, you may have rights to access, correct, delete or move your personal information, and to complain to a data protection authority. Write to us and we’ll help.</p>

      <h2>9. What we never do</h2>
      <ul>
        <li>We don’t show ads, and we don’t use advertising or tracking tools.</li>
        <li>We don’t sell personal information, or share it for advertising.</li>
        <li>We don’t send names to AI services.</li>
      </ul>

      <h2>10. Security</h2>
      <p>The app loads only our own code. Connections are encrypted (HTTPS). The speech engine runs in a sealed-off part of the app that can only reach our own website, and your phone checks every part of the speech pack before using it. We keep a written security policy and review it every six months. If something ever went wrong, we would tell the families and programs affected as soon as we could. To report a security problem, write to ${mail}.</p>

      <h2>11. Services we use</h2>
      <ul>
        <li>Our website hosting provider (Vercel or Cloudflare), to deliver the website and app.</li>
        <li>Anthropic, only when you ask for a new story, to write it (no names).</li>
        <li>Google Play and the App Store, to distribute the apps. They have their own privacy policies for your store accounts.</li>
      </ul>
      <p>These providers may process technical details in the United States or other countries, under their own safeguards.</p>

      <h2>12. Programs and partners</h2>
      <p>If you join Hearth through a school, library or family program, they don’t see your practice. Today the app shares nothing with programs. If we later let you share a short summary with your program (nights read and sounds learned, never recordings or the words you found hard), it will be off unless you turn it on, and this policy will be updated first.</p>

      <h2>13. Changes to this policy</h2>
      <p>If we change this policy, we’ll update the date at the top, and for anything important we’ll tell you in the app before it takes effect.</p>

      <h2>14. Contact</h2>
      <p>${mail}</p>
    </div>
  </div>
</section>
`,
});
