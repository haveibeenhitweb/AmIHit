import { pinnedKeys } from '../feed.ts';
import { External, Page } from '../ui.tsx';
import { DeleteAll } from './Watch.tsx';

export function Protected() {
  return (
    <Page title="How this is protected" lead={<p>Two promises: your choices stay with you, and nobody can alter an alert on its way to you without being noticed. Here is how, and where each one stops.</p>}>
      <div class="prose">
        <h2>Your choices stay on your device</h2>
        <p>Every visitor downloads the same alert feed. Your browser compares it with your watchlist, so we never learn what you follow. There are no accounts, cookies, analytics or outside scripts.</p>
        <p>GitHub hosts the site and can see visitors&rsquo; IP addresses, as any web host does. If you use the password check, Have I Been Pwned sees your IP address too.</p>
        <DeleteAll />
        <h2>Every feed carries two signatures</h2>
        <p>Each feed is signed with ML-DSA-65, a post-quantum method standardised by NIST as <External href="https://csrc.nist.gov/pubs/fips/204/final">FIPS 204</External>, and with Ed25519, a widely used method. Your browser needs both to pass. If one method or its software turns out to be flawed, the other still stands.</p>
        <p>The feed is public, so it is signed and not hidden. It also carries a number and an expiry time, so an old feed cannot be passed off as new. If a check fails, you keep the last good alerts and see a warning.</p>
        <h2>What this cannot do</h2>
        <ul class="dots">
          <li>Someone who took over the GitHub account could replace the site and the keys built into it.</li>
          <li>A signature proves where the feed came from, not that a news story is true.</li>
          <li>The post-quantum library we use, noble-post-quantum, has not been independently audited.</li>
          <li>GitHub controls the site&rsquo;s HTTPS connection. We do not claim that connection is post-quantum.</li>
          <li>Country and sector feeds for feed readers are not signed.</li>
        </ul>
        <h2>Check it yourself</h2>
        <p>The code includes a command that checks the live feed from your own computer, using a public key you supply:</p>
        <pre class="mono">npm run verify-feed -- https://haveibeenhitweb.github.io/AmIHit trust/public-keys.json</pre>
        <p>Keys built into this copy of the site:</p>
        <ul class="mono keys">{pinnedKeys.map((k) => <li key={k.id}>{k.id}<br />Ed25519 {k.ed25519}<br />ML-DSA-65 {k.mldsa65.slice(0, 44)}&hellip;</li>)}</ul>
      </div>
    </Page>
  );
}
