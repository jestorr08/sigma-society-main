'use client';
import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import LanyardCard, { IdData } from '@/components/LanyardCard';
import Reveal from '@/components/Reveal';
import { useRouter } from 'next/navigation';
import { Camera, ChevronDown, Download } from 'lucide-react';
import { downloadId, generateIdPng } from '@/lib/idCard';
import PrivacyModal from '@/components/PrivacyModal';
import Link from 'next/link';
import Script from 'next/script';
import { supabase } from '@/lib/supabase';

const blank = { full_name: '', student_id: '', gender: '', program: '', year_level: '1st Year', section: '', phone: '', email: '' };
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

export default function Membership() {
  const [emailStatus, setEmailStatus] = useState<'sent' | 'failed' | ''>('');
  const [emailMsg, setEmailMsg] = useState('');
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [f, setF] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<IdData | null>(null);
  const [status, setStatus] = useState<'loading' | 'open' | 'closed'>('loading');
  const [closedMsg, setClosedMsg] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReady, setTurnstileReady] = useState(false);
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const websiteRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    supabase.from('site_settings').select('membership_open, closed_message').eq('id', 1).single()
      .then(({ data }) => {
        setStatus(data && data.membership_open === false ? 'closed' : 'open');
        setClosedMsg(data?.closed_message ?? '');
      });
  }, []);

  useEffect(() => {
    if (!agreed || !turnstileReady || !turnstileRef.current || !TURNSTILE_SITE_KEY || !window.turnstile) return;
    if (widgetId.current) {
      try { window.turnstile.reset(widgetId.current); } catch { /* widget may have been removed */ }
      return;
    }
    widgetId.current = window.turnstile.render(turnstileRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'auto',
      callback: (token: string) => setTurnstileToken(token),
      'expired-callback': () => setTurnstileToken(''),
      'error-callback': () => setTurnstileToken(''),
    });
  }, [agreed, turnstileReady]);

  useEffect(() => () => {
    if (widgetId.current && window.turnstile) {
      window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    }
  }, []);

  const set = (k: keyof typeof blank) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.value });

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const x = e.target.files?.[0];
    if (!x) return;
    if (!x.type.startsWith('image/')) { e.target.value = ''; return setErr('Please choose an image file.'); }
    if (x.size > 2 * 1024 * 1024) { e.target.value = ''; setFile(null); setPreview(''); return setErr('Photo must be 2MB or smaller.'); }
    setErr(''); setFile(x); setPreview(URL.createObjectURL(x));
  }

  function resetTurnstile() {
    setTurnstileToken('');
    if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return setErr('Please upload your photo.');
    if (TURNSTILE_SITE_KEY && !turnstileToken) return setErr('Please complete the spam protection check.');
    setBusy(true); setErr('');

    const body = new FormData();
    Object.entries(f).forEach(([k, v]) => body.append(k, v));
    body.append('photo', file);
    if (turnstileToken) body.append('turnstile_token', turnstileToken);
    body.append('website', websiteRef.current?.value || '');

    try {
      const res = await fetch('/api/register', { method: 'POST', body });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.member) {
        resetTurnstile();
        setBusy(false);
        return setErr(data?.error || 'Could not submit your registration. Please try again.');
      }
      // Registration is already saved in Supabase.
// Generate the actual personalized membership ID.
try {
  const idBlob = await generateIdPng(data.member);

  // Convert the generated PNG into a data URL.
  const idPngDataUrl = await new Promise<string>(
    (resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Could not read membership ID.'));
        }
      };

      reader.onerror = () => reject(
        new Error('Could not prepare membership ID.')
      );

      reader.readAsDataURL(idBlob);
    }
  );

  // Send the ID image and verification token to the server.
  const emailResponse = await fetch('/api/register/membership-email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      memberId: data.member.id,
      emailToken: data.email_token,
      idPngDataUrl,
    }),
  });

  if (!emailResponse.ok) {
    const err = await emailResponse.json().catch(() => null);
    throw new Error(err?.error || 'Email delivery failed.');
  }

  setEmailStatus('sent');

} catch (emailError) {
  console.error('Membership email error:', emailError);
  setEmailMsg(emailError instanceof Error ? emailError.message : 'Email delivery failed.');
  setEmailStatus('failed');
}

// Do not undo a successful registration if email delivery fails.
setBusy(false);

setDone({
  ...data.member,
  photo_url: data.member.photo_url || preview,
});
    } catch {
      resetTurnstile();
      setBusy(false);
      setErr('Could not submit your registration. Please check your connection and try again.');
    }
  }

  if (done)
    return (
      <div className="wrap section center">
        <Reveal as="h1" className="page-title">Welcome to SIGMA, {done.full_name.split(' ')[0]}.</Reveal>
        <Reveal as="p" className="muted" delay={100}>Your membership ID is ready. Drag the card to give it a swing.</Reveal>
        <Reveal delay={200}><LanyardCard d={done} /></Reveal>
        {emailStatus === 'sent' && (
          <p className="muted">A copy of your responses and membership ID has been emailed to you. If not visible in your inbox, please check your Spam folder.</p>
        )}
        {emailStatus === 'failed' && (
          <p className="error">Registration saved, but the confirmation email could not be sent.{emailMsg ? ` ${emailMsg}` : ''}</p>
        )}
        <div className="row actions">
          <button className="btn" onClick={() => downloadId(done)}><Download size={16} /> Download ID</button>
          <button className="btn" onClick={() => router.push('/')}>Done</button>
          <button className="link-btn" onClick={() => { setDone(null); setF(blank); setFile(null); setPreview(''); setAgreed(false); setTurnstileToken(''); setErr(''); setEmailStatus(''); setEmailMsg(''); }}>Register another member</button>
        </div>
      </div>
    );

  if (status === 'loading') return <div className="wrap section narrow"><p className="muted">Loading…</p></div>;

  if (status === 'closed')
    return (
      <div className="wrap section narrow center">
        <Reveal as="h1" className="page-title">Registration is closed</Reveal>
        <Reveal as="p" className="muted" delay={100}>{closedMsg || 'Membership registration is not available right now. Please check back soon.'}</Reveal>
        <Reveal delay={200}><Link href="/" className="btn">Back to home</Link></Reveal>
      </div>
    );

  return (
    <div className="wrap section narrow">
      {TURNSTILE_SITE_KEY && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onLoad={() => setTurnstileReady(true)}
        />
      )}
      {!agreed && <PrivacyModal onAgree={() => setAgreed(true)} onDecline={() => router.push('/')} />}
      <Reveal as="h1" className="page-title">Become a member</Reveal>
      <Reveal as="p" className="muted" delay={100}>Fill in your details. Your ID is generated as soon as you submit.</Reveal>
      <Reveal delay={200}>
        <form onSubmit={submit} className="form">
          <label>Full name<input required maxLength={100} placeholder="John Doe" value={f.full_name} onChange={set('full_name')} /></label>
          <label>Student ID number<input required maxLength={40} placeholder="Ex. C2025-0054" value={f.student_id} onChange={set('student_id')} /></label>
          <label>Gender
            <span className="selwrap">
              <select required value={f.gender} onChange={set('gender')}>
                <option value="" disabled>Select</option>
                <option>Male</option>
                <option>Female</option>
                <option>Prefer not to say</option>
              </select>
              <ChevronDown size={18} />
            </span>
          </label>
          <label>Program / course<input required maxLength={120} placeholder="e.g. BSIT" value={f.program} onChange={set('program')} /></label>
          <div className="row2">
            <label>Year level
              <span className="selwrap">
                <select value={f.year_level} onChange={set('year_level')}>
                  {['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'].map((y) => <option key={y}>{y}</option>)}
                </select>
                <ChevronDown size={18} />
              </span>
            </label>
            <label>Section<input maxLength={30} placeholder="Ex. 1D, 2B, 3C" value={f.section} onChange={set('section')} /></label>
          </div>
          <label>Mobile number<input type="tel" maxLength={30} value={f.phone} onChange={set('phone')} /></label>
          <label>Email address<input type="email" required maxLength={120} value={f.email} onChange={set('email')} /></label>
          <div className="filepick">
            <span>Photo (max 2MB)</span>
            <label className="filebtn">
              <Camera size={20} />
              <span>{file ? file.name : 'Upload photo'}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={pick} />
            </label>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img className="thumb" src={preview} alt="Preview" />}

          <div className="hp-field" aria-hidden="true">
            <label>Website<input ref={websiteRef} type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>

          {TURNSTILE_SITE_KEY && (
            <div className="turnstile-wrap">
              <div ref={turnstileRef} className="turnstile-widget" />
            </div>
          )}

          {err && <p className="error">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Submitting…' : 'Submit and get my ID'}</button>
        </form>
      </Reveal>
    </div>
  );
}
