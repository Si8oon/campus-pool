import Link from 'next/link';
export const metadata = { title: 'Rules and terms · Campus Pool' };
 
export default function Rules() {
  return (
    <article className="doc">
      <Link href="/">← Home</Link>
      <h1>Rules, terms and privacy</h1>
      <h2>Game rules</h2>
      <ul>
        <li>Drag back and release to shoot. Player 1 breaks.</li>
        <li>The first legal pot after the break decides solids or stripes. Pot one of yours and you shoot again.</li>
        <li>Missing your own ball first, or potting the white, is a foul. Your opponent gets ball in hand.</li>
        <li>Clear your group, then pot the 8. Potting it early, or with a foul, loses the game.</li>
        <li>After 40 shots, fewer balls left wins. A tie is a draw.</li>
      </ul>
      <h2>Coins</h2>
      <p>Coins are just for fun. They cannot be bought, sold or exchanged for money or prizes.</p>
      <h2>Fair play and terms</h2>
      <p>Be respectful, do not cheat, and do not use the game to harass anyone. This is an early test version: it may break, and games or coins may be lost.</p>
      <h2>Privacy</h2>
      <p>There are no accounts, and the game does not ask for your name, email or phone number. Coins are saved in your browser. Friend games, including chat messages, are stored in our database. Do not put private information in the chat. The hosting provider may log technical data such as IP addresses.</p>
      <p><strong>Made by Simon.</strong></p>
    </article>
  );
}
 