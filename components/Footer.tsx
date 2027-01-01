'use client';
import { useEffect, useRef, useState, FormEvent } from 'react';
import Link from 'next/link';
import Logo from './Logo';
import { ORG } from '@/lib/config';
import { Check, LogOut, SendHorizontal } from 'lucide-react';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';

type TokenClient = { requestAccessToken: (opts?: { prompt?: string }) => void };

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          disableAutoSelect: () => void;
        };
        oauth2: {
          initTokenClient: (opts: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => TokenClient;
          revoke: (token: string, cb?: () => void) => void;
        };
      };
    };
  }
}

function FacebookIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5h1.65V3.65c-.29-.04-1.3-.13-2.48-.13-2.45 0-4.13 1.5-4.13 4.25v2.37H7.3V13h2.79v8z" />
    </svg>
  );
}

function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M21.805 10.023h-9.79v3.955h5.627c-.243 1.3-.984 2.403-2.097 3.141v2.613h3.39c1.985-1.827 3.13-4.52 3.13-7.732 0-.745-.067-1.462-.19-2.145z" />
      <path fill="#34A853" d="M12.015 22c2.835 0 5.213-.94 6.95-2.543l-3.39-2.613c-.94.63-2.143 1.003-3.56 1.003-2.738 0-5.056-1.849-5.884-4.333H2.62v2.697A9.996 9.996 0 0 0 12.015 22z" />
      <path fill="#FBBC05" d="M6.131 13.514A6.01 6.01 0 0 1 5.817 12c0-.525.09-1.034.314-1.514V7.789H2.62A9.996 9.996 0 0 0 1.56 12c0 1.614.386 3.141 1.06 4.211l3.511-2.697z" />
      <path fill="#EA4335" d="M12.015 5.958c1.542 0 2.926.53 4.015 1.569l3.013-3.013C17.223 2.787 14.845 1.75 12.015 1.75A9.996 9.996 0 0 0 2.62 7.789l3.511 2.697c.828-2.484 3.146-4.528 5.884-4.528z" />
    </svg>
  );
}

async function fetchGoogleEmail(accessToken: string): Promise<string> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (!res.ok) return '';
    const data = await res.json();
    return typeof data.email === 'string' ? data.email : '';
  } catch {
    return '';
  }
}

export default function Footer() {
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [hint, setHint] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [signedInEmail, setSignedInEmail] = useState('');

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tokenClient = useRef<TokenClient | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  useEffect(() => {
    const isGsiNoise = (args: unknown[]) =>
      args.some((a) => typeof a === 'string' && a.includes('[GSI_LOGGER]'));
    const origError = console.error;
    const origWarn = console.warn;
    console.error = (...args: unknown[]) => { if (!isGsiNoise(args)) origError.apply(console, args); };
    console.warn = (...args: unknown[]) => { if (!isGsiNoise(args)) origWarn.apply(console, args); };
    return () => { console.error = origError; console.warn = origWarn; };
  }, []);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const existing = document.querySelector<HTMLScriptElement>('script[data-gis]');
    const init = () => {
      if (!window.google?.accounts?.oauth2) return;
      tokenClient.current = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        callback: async (resp) => {
          if (resp.error || !resp.access_token) {
            flash('error', 'Google sign-in was cancelled or failed. Please try again.');
            return;
          }
          setAccessToken(resp.access_token);
          setSignedInEmail(await fetchGoogleEmail(resp.access_token));
        },
      });
    };
    if (existing) {
      if (window.google?.accounts?.oauth2) init();
      else existing.addEventListener('load', init, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.gis = '1';
      script.onload = init;
      document.head.appendChild(script);
    }
    return () => { existing?.removeEventListener('load', init); };
  }, []);

  function manualGoogleSignIn() {
    if (accessToken || !GOOGLE_CLIENT_ID) return;
    if (!tokenClient.current) {
      flash('error', 'Google sign-in is still loading. Please try again.');
      return;
    }
    tokenClient.current.requestAccessToken({ prompt: 'select_account' });
  }

  function flash(next: 'sent' | 'error', text: string) {
    setStatus(next);
    setHint(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setStatus('idle'); setHint(''); }, 5000);
  }

  function signOut() {
    const token = accessToken;
    setAccessToken('');
    setSignedInEmail('');
    if (token && window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(token, () => {});
    }
    flash('error', 'You have signed out. Sign in with Google to send a message.');
  }

  async function send(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!accessToken) {
      return flash('error', GOOGLE_CLIENT_ID
        ? 'Please sign in with Google, then press send again.'
        : 'Messaging is not configured yet (missing Google client ID).');
    }
    const text = message.trim();
    if (text.length < 3) return flash('error', 'Please type your message first.');
    setStatus('sending');
    try {
      const res = await fetch('/api/suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, accessToken }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) return flash('error', data?.error || 'Could not send. Please try again.');
      setMessage('');
      flash('sent', `Sent to SIGMA Society as ${signedInEmail || 'your Google account'}. Thank you!`);
    } catch {
      flash('error', 'Could not send. Please check your connection.');
    }
  }

  return (
    <footer className="footer">
      <div className="wrap foot-in">
        <div className="foot-brand">
          <div className="foot-brand-head"><Logo light /></div>
          <p>{ORG.full}</p>
        </div>

        <div className="foot-right">
          <div className="foot-cols">
            <nav className="foot-links">
              <Link href="/">Home</Link>
              <Link href="/about">About</Link>
              <Link href="/events">Events</Link>
              <Link href="/membership">Membership</Link>
            </nav>
            <nav className="foot-links">
              <Link href="/about#mission">Foundational Statements</Link>
              <Link href="/about#accreditation">Accreditation</Link>
            </nav>
          </div>

          <div className="foot-feedback">
            <div className="feedback-account">
              {accessToken ? (
                <div className="feedback-signed">
                  <span>Sending as <b>{signedInEmail || 'your Google account'}</b></span>
                  <button type="button" className="feedback-signout" onClick={signOut} title="Sign out">
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              ) : (
                !GOOGLE_CLIENT_ID && <span className="feedback-hint err">Google sign-in is not configured yet.</span>
              )}
            </div>

            <div className="feedback-row">
              <form className="feedback-box" onSubmit={send}>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Suggestions or messages..."
                  aria-label="Your suggestion or message"
                  rows={1}
                  maxLength={2000}
                />
                <button
                  type="submit"
                  className="feedback-send"
                  aria-label="Send message to SIGMA Society"
                  title="Send"
                  disabled={status === 'sending'}
                >
                  {status === 'sent' ? <Check size={16} /> : <SendHorizontal size={16} />}
                </button>
              </form>
              <div className="feedback-actions">
                {!accessToken && GOOGLE_CLIENT_ID && (
                  <button
                    type="button"
                    className="feedback-icon feedback-google"
                    aria-label="Sign in with Google"
                    title="Sign in with Google to send a message"
                    onClick={manualGoogleSignIn}
                  >
                    <GoogleIcon size={18} />
                  </button>
                )}
                {ORG.facebook && (
                  <a
                    href={ORG.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="feedback-icon"
                    aria-label="SIGMA Society on Facebook"
                    title="Visit our Facebook page"
                  >
                    <FacebookIcon size={18} />
                  </a>
                )}
              </div>
            </div>
            {hint && <p className={status === 'error' ? 'feedback-hint err' : 'feedback-hint'}>{hint}</p>}
          </div>
        </div>
      </div>

      <div className="wrap foot-bottom">
        <nav className="foot-legal">
          <Link href="/legal#privacy">Privacy Policy</Link>
          <Link href="/legal#terms">Terms &amp; Conditions</Link>
          <Link href="/legal#disclaimer">Disclaimer</Link>
          <Link href="/legal#cookies">Cookies</Link>
        </nav>
        <div className="copy">© {new Date().getFullYear()} {ORG.short}. All rights reserved.</div>
      </div>
    </footer>
  );
}
