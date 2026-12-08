import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, BookOpen, Braces, ChartNoAxesCombined, GraduationCap, Layers3, Repeat2, Target } from 'lucide-react';

const steps = [
  { number: '01', name: 'Build your foundations', detail: 'Topic-based coding practice', icon: Braces },
  { number: '02', name: 'Understand your gaps', detail: 'Personalized DSA insights', icon: ChartNoAxesCombined },
  { number: '03', name: 'Make progress stick', detail: 'Smart, spaced revision', icon: Repeat2 },
  { number: '04', name: 'Prepare for the moment', detail: 'Placement-style assessments', icon: Target },
];

const pillars = [
  { icon: BookOpen, label: 'PRACTICE', title: 'A stronger foundation.', text: 'Build confidence across DSA topics with a focused problem library and clear feedback.' },
  { icon: ChartNoAxesCombined, label: 'PERSONALIZE', title: 'Know your next move.', text: 'Turn practice patterns into a clearer picture of your strengths and areas to revisit.' },
  { icon: GraduationCap, label: 'PREPARE', title: 'Bring it all together.', text: 'Connect revision, company-style tracks, and college assessments in one preparation journey.' },
];

export function LandingPage() {
  return (
    <div className="page-container">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="eyebrow"><span className="small-line" /> MADE FOR YOUR NEXT CHAPTER</div>
          <h1 id="hero-title">Practice with purpose.<br /><span>Prepare with confidence.</span></h1>
          <p className="hero-description">Your placement journey deserves a plan. CodeCampus is bringing coding practice, personal insights, and college preparation into one connected space.</p>
          <div className="hero-actions">
            <Link className="button-primary" to="/roadmap">Explore the roadmap <ArrowRight size={17} aria-hidden="true" /></Link>
            <a className="button-text" href="#platform">Meet CodeCampus <ArrowDown size={16} aria-hidden="true" /></a>
          </div>
          <p className="release-note"><span className="status-dot" aria-hidden="true" /> A platform in progress. The foundation is here; practice tools are next.</p>
        </div>
        <div className="journey-card">
          <div className="journey-card-top"><span><Layers3 size={17} aria-hidden="true" /> THE BIG PICTURE</span><span className="outline-badge">Planned experience</span></div>
          <h2>A little more direction.<br />A lot more possibility.</h2>
          <div className="journey-steps">
            {steps.map(({ number, name, detail, icon: Icon }) => (
              <div className="journey-step" key={number}>
                <span className="step-number">{number}</span>
                <span className="step-content"><strong>{name}</strong><span>{detail}</span></span>
                <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
              </div>
            ))}
          </div>
          <div className="journey-card-bottom"><span className="status-dot" aria-hidden="true" /> Your journey, connected.</div>
        </div>
      </section>

      <section id="platform" className="platform-section" aria-labelledby="platform-title">
        <div className="section-heading"><div><div className="eyebrow">ONE CAMPUS. EVERY POSSIBILITY.</div><h2 id="platform-title">More direction for every student.</h2></div><span className="section-note">Coming in future phases</span></div>
        <div className="pillar-grid">
          {pillars.map(({ icon: Icon, label, title, text }) => (
            <article className="pillar-card" key={label}>
              <div className="pillar-top"><span className="pillar-icon"><Icon size={21} aria-hidden="true" /></span><span>{label}</span></div>
              <h3>{title}</h3><p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="campus-banner" aria-label="College preparation vision">
        <div className="campus-icon"><GraduationCap size={27} aria-hidden="true" /></div>
        <div><h2>Individual growth. A stronger campus.</h2><p>Designed for students, placement coordinators, and the opportunities ahead.</p></div>
        <Link to="/roadmap">See what’s ahead <ArrowUpRightIcon /></Link>
      </section>
    </div>
  );
}

function ArrowUpRightIcon() {
  return <ArrowRight size={17} className="diagonal-arrow" aria-hidden="true" />;
}
