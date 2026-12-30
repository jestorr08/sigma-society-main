import { ImageIcon } from 'lucide-react';
import Reveal from '@/components/Reveal';
import { ORG } from '@/lib/config';

export const metadata = { title: 'About | SIGMA Society' };

const CARDS = [
  { id: 'mission', title: 'Mission', img: '/1.png', delay: 100 },
  { id: 'vision', title: 'Vision', img: '/2.png', delay: 200 },
  { id: 'objectives', title: 'Objectives', img: '/3.png', delay: 100 },
];

export default function About() {
  const { image, caption } = ORG.accreditation;
  return (
    <div className="wrap section about">
      <Reveal as="h1" className="page-title">About SIGMA</Reveal>
      <Reveal as="p" className="muted about-lead" delay={100}>{ORG.full}</Reveal>

      <div className="about-grid">
        {CARDS.map((c) => (
          <Reveal key={c.id} id={c.id} className="mvo-card" delay={c.delay}>
            <a href={c.img} className="mvo-img" aria-label={`View ${c.title} full size`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.img} alt={`SIGMA ${c.title}`} className="mvo-poster" />
            </a>
          </Reveal>
        ))}
      </div>

      <Reveal as="section" id="accreditation" className="accr-panel">
        <h2>Accreditation</h2>
        {caption && <p>{caption}</p>}
        <div className="mvo-card accr-card">
          {image ? (
            <a href={image} className="mvo-img" aria-label="View accreditation full size">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="SIGMA Society accreditation" className="mvo-poster" />
            </a>
          ) : (
            <div className="accr-ph">
              <ImageIcon size={40} />
              <span>Accreditation photo</span>
            </div>
          )}
        </div>
      </Reveal>
    </div>
  );
}