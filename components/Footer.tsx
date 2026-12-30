'use client';
import { useEffect, useRef, useState, FormEvent } from 'react';
import Link from 'next/link';
import Logo from './Logo';
import { ORG } from '@/lib/config';
import { Mail, Check, LogOut } from 'lucide-react';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (opts: Record<string, unknown>) => void;
          renderButton: (parent: HTMLElement, opts: Record<string, unknown>) => void;
          disableAutoSelect: () => void;
          prompt: (cb?: (notification: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean }) => void) => void;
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

function decodeEmail(credential: string): string {
  try {
    const payload = JSON.parse(atob(credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.email === 'string' ? payload.email : '';
  } catch {
    return '';
  }
}

export default function Footer() {
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [hint, setHint] = useState('');
  const [credential, setCredential] = useState('');
  const [signedInEmail, setSignedInEmail] = useState('');

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prompting = useRef(false);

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

  function askGoogleSignIn() {
    if (prompting.current || credential || !GOOGLE_CLIENT_ID || !window.google) return;
    prompting.current = true;
    window.google.accounts.id.prompt(() => { prompting.current = false; });
  }

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const existing = document.querySelector<HTMLScriptElement>('script[data-gis]');
    const init = () => {
      if (!window.google) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        auto_select: true,
        itp_support: true,
        callback: (resp: { credential?: string }) => {
          const token = resp.credential ?? '';
          setCredential(token);
          setSignedInEmail(decodeEmail(token));
        },
      });
      askGoogleSignIn();
    };
    if (existing) {
      if (window.google) init();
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

  function flash(next: 'sent' | 'error', text: string) {
    setStatus(next);
    setHint(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setStatus('idle'); setHint(''); }, 5000);
  }

  function signOut() {
    window.google?.accounts.id.disableAutoSelect();
    setCredential('');
    setSignedInEmail('');
    flash('error', 'You have signed out. Sign in with Google to send a message.');
  }

  async function send(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!credential) {
      return flash('error', GOOGLE_CLIENT_ID
        ? 'Please sign in using the Google notification, then press send again.'
        : 'Messaging is not configured yet (missing Google client ID).');
    }
    const text = message.trim();
    if (text.length < 3) return flash('error', 'Please type your message first.');
    setStatus('sending');
    try {
      const res = await fetch('/api/suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, credential }),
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
              {credential ? (
                <div className="feedback-signed">
                  <span>Sending as <b>{signedInEmail}</b></span>
                  <button type="button" className="feedback-signout" onClick={signOut} title="Sign out">
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              ) : (
                !GOOGLE_CLIENT_ID && <span className="feedback-hint err">Google sign-in is not configured yet.</span>
              )}
            </div>

            <form className="feedback-box" onSubmit={send}>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Suggestions or messages..."
                aria-label="Your suggestion or message"
                rows={1}
                maxLength={2000}
              />
              <div className="feedback-actions">
                <button
                  type="submit"
                  className="feedback-icon"
                  aria-label="Send message to SIGMA Society email"
                  title="Send to our email"
                  disabled={status === 'sending'}
                >
                  {status === 'sent' ? <Check size={18} /> : <Mail size={18} />}
                </button>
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
            </form>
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
