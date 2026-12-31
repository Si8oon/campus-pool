import Link from 'next/link';
export const metadata = { title: 'Rules and how to play · Campus Pool' };

const Ball = ({ color, stripe, n, label }) => (
  <figure style={{ margin: 0, textAlign: 'center' }}>
    <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label={label}>
      <circle cx="28" cy="28" r="26" fill={stripe ? '#fff' : color} stroke="#fff6" />
      {stripe && <path d="M4 17H52A26 26 0 0 1 52 39H4A26 26 0 0 1 4 17Z" fill={color} />}
      <circle cx="28" cy="28" r="11" fill="#fff" />
      <text x="28" y="33" textAnchor="middle" fontSize="14" fontWeight="700" fill="#111">{n}</text>
    </svg>
    <figcaption>{label}</figcaption>
  </figure>
);

export default function Rules() {
  return (
    <article className="doc">
      <Link href="/">← Home</Link>
      <h1>How to play</h1>
      <p>Pot your seven balls, then call a pocket and pot the black 8-ball in it.</p>
      <div style={{ display: 'flex', gap: 20 }}>
        <Ball color="#f2b705" n="1" label="Solids 1–7" />
        <Ball color="#1d4ed8" stripe n="10" label="Stripes 9–15" />
        <Ball color="#111" n="8" label="The 8-ball" />
      </div>
      <h2>Controls</h2>
      <p>Drag back anywhere and let go to shoot. A longer drag is a harder shot. With ball in hand, drag the white ball to place it. When you are on the 8, tap a pocket before shooting.</p>
      <h2>Classic rules (based on WPA 8-ball)</h2>
      <ul>
        <li>A good break pots a ball or sends four object balls to a cushion. After a weak break, your opponent plays from there.</li>
        <li>If you scratch on the break, your opponent places the white behind the head line.</li>
        <li>The table is open until someone legally pots a ball after the break. Pot one of yours and shoot again.</li>
        <li>Fouls: potting the white, hitting nothing, hitting the wrong ball first, or no ball reaching a cushion or pocket after contact.</li>
        <li>A foul gives your opponent ball in hand.</li>
        <li>You lose if you pot the 8 early, in a pocket you did not call, or with a foul. An 8 potted on the break is put back.</li>
      </ul>
      <p>Simplified from official rules: only the 8-ball needs a called pocket, and there is no re-rack or push-out.</p>
      <h2>Arcade rules</h2>
      <p>No cushion rule or pocket calling, plus coins and combos. After 40 shots, fewer balls left wins and a tie is a draw.</p>
      <h2>Coins, fair play and terms</h2>
      <p>Coins are just for fun and cannot be bought or exchanged for money or prizes. Be respectful and do not cheat or harass anyone. This is a test version: games or coins may be lost.</p>
      <h2>Privacy</h2>
      <p>There are no accounts, and we do not ask for your name, email or phone number. Nickname, coins and stats stay in your browser. Online games and chat messages are stored in our database, so do not type private information. We estimate your country from your IP address to show your flag, and we do not store it. The hosting provider may log technical data.</p>
      <p><strong>Made by Simon.</strong></p>
    </article>
  );
}