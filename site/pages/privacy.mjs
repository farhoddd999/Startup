import { page, stars, SITE } from '../layout.mjs';

export default page({
  path: '/privacy/',
  title: 'Privacy',
  description: 'How Hearth handles your information, in plain words: practice stays on your phone, nothing is sent without you choosing to, no ads, no selling data, and what this test version does differently.',
  body: `
<section class="page-hero night">
  ${stars(40)}
  <div class="wrap">
    <span class="eyebrow">Privacy</span>
    <h1>Your reading is your business.</h1>
    <p class="lead">Many parents who use Hearth have kept their reading to themselves for years. We built Hearth so it stays that way. Here’s exactly what happens to your information, including the parts of this early test version that aren’t finished yet.</p>
  </div>
</section>

<section class="band paper" aria-labelledby="promTitle">
  <div class="wrap">
    <div class="section-head"><span class="eyebrow">Our promises</span><h2 id="promTitle">Six things we’ll always do.</h2></div>
    <div class="grid3">
      <div class="card"><h3>Your practice stays on your phone</h3><p>Nobody sees which words you found hard. Not your child, not your program, not anyone at Hearth.</p></div>
      <div class="card"><h3>No ads, and we never sell data</h3><p>Not now, not ever. There are no tracking pixels and no advertising networks, in the app or on this website.</p></div>
      <div class="card"><h3>Nothing is sent without you</h3><p>Hearth doesn’t send anything about you on its own. Feedback only goes where you send it, and you see exactly what’s in it first.</p></div>
      <div class="card"><h3>Programs only see what you agree to</h3><p>Later, if you join through a program, you’ll be able to share a short summary with them: nights read, minutes practised and sounds learned. You can stop at any time and the app keeps working. In this test version nothing is shared at all.</p></div>
      <div class="card"><h3>Children aren’t users</h3><p>We don’t collect information from children. Your child’s first name stays on your phone and is only used to put them in the stories.</p></div>
      <div class="card"><h3>We never send names to AI</h3><p>When Hearth writes a new story, it only sends your reading step and the things your child loves. The story comes back with blanks where the names go, and your phone fills them in.</p></div>
    </div>
  </div>
</section>

<section class="band paper-2" aria-labelledby="invTitle">
  <div class="wrap">
    <div class="section-head"><span class="eyebrow">In detail</span><h2 id="invTitle">What’s kept, where, and for how long.</h2><p class="lead">This is how the test version works today.</p></div>
    <div class="table-wrap"><table class="t">
      <thead><tr><th>Information</th><th>Where it lives</th><th>Who can see it</th><th>How long</th></tr></thead>
      <tbody>
        <tr><td>Your child’s first name and age, what they call you, how your family looks in the pictures, and what your child loves</td><td>Your phone</td><td>You</td><td>Until you choose “Start over”</td></tr>
        <tr><td>Which sounds you know, what you’ve read, words to warm up with, your child’s stickers, and your reading settings</td><td>Your phone</td><td>You</td><td>Until you choose “Start over”</td></tr>
        <tr><td>A backup file, if you save one to move phones</td><td>Wherever you save it. It includes your child’s name and your progress, but not recordings.</td><td>Whoever has the file</td><td>Until you delete it</td></tr>
        <tr><td>A bedtime reminder, if you add one</td><td>Your phone’s calendar (no names are in it)</td><td>You, and your calendar provider</td><td>Until you delete it</td></tr>
        <tr><td>Your voice while you practise</td><td>With private listening: turned into words on your phone, and never sent anywhere. Without it, and only if you say yes: your browser’s speech service (see the note below). Hearth doesn’t record or keep it either way.</td><td>Private listening: nobody. The browser’s service: the company that makes your browser (see their policy).</td><td>Hearth keeps nothing</td></tr>
        <tr><td>Hearth’s speech pack, if you download it (no personal information: it’s the same for everyone)</td><td>Your phone</td><td>You</td><td>Until you remove it in Settings</td></tr>
        <tr><td>Recordings you make for your child. If your child talks while you read, their voice is on them too.</td><td>Your phone. Hearth never uploads them.</td><td>You</td><td>Until you delete them: one story at a time, all of them in Settings, or with “Start over”</td></tr>
        <tr><td>A sound file of a recording, if you choose “Send it or save it”</td><td>Made on your phone. It only leaves when you send it, to whoever you choose.</td><td>Whoever you send it to. They can keep it and pass it on.</td><td>As long as they keep it</td></tr>
        <tr><td>Stories written for you</td><td>Your phone. To write one, your step and your child’s interests (never names) go to our story writer, which uses an AI model from Anthropic.</td><td>You</td><td>We don’t keep them on our side</td></tr>
        <tr><td>Feedback and check-ins you choose to send, including a voice message if you record one (listen first: anything nearby, like your child’s voice, may be on it)</td><td>Wherever you send it: your email, a message app, or a copy you paste somewhere</td><td>The person you send it to</td><td>As long as they keep it. We delete voice messages once we’ve written down what they say.</td></tr>
        <tr><td>Basic technical details when you open the website or app, like your IP address</td><td>Our hosting provider’s normal server logs</td><td>Our hosting provider</td><td>Their standard log period</td></tr>
      </tbody>
    </table></div>
  </div>
</section>

<section class="band paper-2" aria-labelledby="safeTitle">
  <div class="wrap split top">
    <div class="stack"><span class="eyebrow">Security</span><h2 id="safeTitle">How we keep it safe.</h2></div>
    <div class="stack prose">
      <p><b>There’s very little to steal.</b> Hearth has no accounts and no passwords, and we don’t keep families’ information on our servers. What Hearth knows about you lives on your phone, in storage that only Hearth can read. Your phone’s screen lock protects it, so please use one. Hearth doesn’t add its own encryption yet. That’s on our list before the first pilot.</p>
      <p><b>Only our own code runs.</b> The app and this website load no ads, trackers or code from other companies. They only work over a secure connection, and other websites can’t show Hearth inside their pages. The speech pack’s engine runs in its own sealed-off space on your phone. It can’t see the rest of the app, and it can’t reach any website but ours.</p>
      <p><b>The story writer gets no names.</b> It only accepts requests from the Hearth app, limits how many each device can make, and keeps nothing afterwards.</p>
      <p><b>We have a written security policy.</b> It lists what we hold, who can reach it, how long we keep it, and what we do if something goes wrong. If something ever did go wrong, we’d tell the families and programs affected as soon as we could. We review the policy every six months, and whenever we change how information is handled.</p>
      <p><b>The speech pack is checked.</b> It’s built from open-source parts (Vosk, by Alpha Cephei), and we publish exactly how. Every part of it carries a fingerprint, and your phone refuses any part that doesn’t match.</p>
      <p><b>Hearth is made for grown-ups.</b> Children don’t use it on their own, and we don’t collect information from children. If a child’s voice ends up on a recording, it stays on your phone unless you send it.</p>
      <p>Found a security problem? Please write to <a href="mailto:${SITE.contact}">${SITE.contact}</a>. We’ll reply within three working days.</p>
    </div>
  </div>
</section>

<section class="band paper" aria-labelledby="protoTitle">
  <div class="wrap split top">
    <div class="stack"><span class="eyebrow">Listening</span><h2 id="protoTitle">How Hearth hears you, and where your voice goes.</h2></div>
    <div class="stack prose">
      <p><b>Private listening.</b> Hearth turns your voice into words on your phone, so the sound of your voice never leaves it. On most phones this needs a one-time download of Hearth’s speech pack (about 28 MB, best on Wi-Fi). It comes from our own website, and your phone checks every part of it before using it. After that it works even without internet. It holds nothing about you, and you can remove it in Settings. On a computer with Google Chrome, Hearth can use Chrome’s own private listening instead.</p>
      <p><b>To keep it fast and accurate</b>, Hearth only listens for the words on the page you’re reading. Hearth never records what it hears while you practise, and keeps none of it.</p>
      <p><b>If you’d rather not download it</b>, tap mode works without listening at all. On a phone that can’t run the speech pack, Hearth asks first before using your browser’s own speech service, which may send the sound of your voice to the company that makes the browser. You can change your answer in Settings at any time. Hearth never switches to an online service by itself.</p>
      <p>Saying your child’s name out loud during setup only works with the browser’s own private listening. Otherwise you type it, so a child’s name is never sent anywhere.</p>
      <p>This website doesn’t use cookies or analytics. The app saves its progress only on your device, and “Start over” in Settings deletes all of it.</p>
      <p>This page is a plain summary of our promises. The full version is our <a href="/privacy-policy/">privacy policy</a>. We’ll publish our data agreements with programs before the first pilot starts. If you have any questions, write to us at <a href="mailto:${SITE.contact}">${SITE.contact}</a>.</p>
      <p class="small muted">Last updated November 2026.</p>
    </div>
  </div>
</section>
`,
});
