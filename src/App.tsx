import React, { useState, useEffect, Suspense } from 'react';
import { NavigationHeader, SectionId } from './components/NavigationHeader';
import { HomePage } from './pages/HomePage';
import { DataAnalystThread } from './components/DataAnalystThread';
import { CustomCursor } from './components/CustomCursor';
import { SectionProgressIndicator } from './components/SectionProgressIndicator';
import { IntroSignature } from './components/IntroSignature';

const loadWorkPage = () => import('./pages/WorkPage');
const loadProjectsPage = () => import('./pages/ProjectsPage');
const loadSkillsPage = () => import('./pages/SkillsPage');
const loadAboutPage = () => import('./pages/AboutPage');
const loadSqlConsolePage = () => import('./pages/SqlConsolePage');
const loadContactSection = () => import('./components/ContactSection');
const loadContactModal = () => import('./components/ContactModal');

const WorkPage = React.lazy(() => loadWorkPage().then((m) => ({ default: m.WorkPage })));
const ProjectsPage = React.lazy(() => loadProjectsPage().then((m) => ({ default: m.ProjectsPage })));
const SkillsPage = React.lazy(() => loadSkillsPage().then((m) => ({ default: m.SkillsPage })));
const AboutPage = React.lazy(() => loadAboutPage().then((m) => ({ default: m.AboutPage })));
const SqlConsolePage = React.lazy(() => loadSqlConsolePage().then((m) => ({ default: m.SqlConsolePage })));
const ContactSection = React.lazy(() => loadContactSection().then((m) => ({ default: m.ContactSection })));
const ContactModal = React.lazy(() => loadContactModal().then((m) => ({ default: m.ContactModal })));

const DarkSectionFallback: React.FC = () => (
  <div className="min-h-[100dvh] w-full bg-[#0c0d0f]" aria-hidden="true" />
);

const LightSectionFallback: React.FC = () => (
  <div className="min-h-[100dvh] w-full bg-[#f4f1ea]" aria-hidden="true" />
);

interface LazySectionProps {
  id: string;
  forced?: boolean;
  fallback: React.ReactNode;
  children: React.ReactNode;
}

const MountedNotifier: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    window.dispatchEvent(new Event('thread:section-mounted'));
  }, []);
  return <>{children}</>;
};

const LazySection: React.FC<LazySectionProps> = ({ id, forced = false, fallback, children }) => {
  const [shouldRender, setShouldRender] = useState(forced);
  const hostRef = React.useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (forced) {
      setShouldRender(true);
    }
  }, [forced]);

  useEffect(() => {
    if (shouldRender) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldRender(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldRender(true);
            io.disconnect();
            break;
          }
        }
      },
      { rootMargin: '250% 0px 250% 0px', threshold: 0 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shouldRender]);

  return (
    <section ref={hostRef} id={id} className="snap-start relative">
      {shouldRender ? (
        <Suspense fallback={fallback}>
          <MountedNotifier>{children}</MountedNotifier>
        </Suspense>
      ) : (
        fallback
      )}
    </section>
  );
};

const SHOW_THREAD = true;

export const App: React.FC = () => {
  const [activeSection, setActiveSection] = useState<SectionId>('home');
  const [isContactOpen, setIsContactOpen] = useState<boolean>(false);
  const [activeQuery, setActiveQuery] = useState<string>('SELECT * FROM perfil;');
  const [forcedSections, setForcedSections] = useState<Record<string, boolean>>({});
  const [showIntro, setShowIntro] = useState<boolean>(true);

  // Preload & quietly mount offscreen sections after intro finishes so scrolling never stalls or overshoots Skills
  useEffect(() => {
    if (showIntro) return;
    const order = [
      'work-section',
      'projects-section',
      'skills-section',
      'about-section',
      'sql-section',
      'contact-section',
    ];
    let idx = 0;
    let timer = 0;
    let cancelled = false;

    const mountNext = () => {
      if (cancelled || idx >= order.length) return;
      const id = order[idx++];
      setForcedSections((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
      timer = window.setTimeout(mountNext, 180);
    };

    timer = window.setTimeout(mountNext, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [showIntro]);

  // Preload offscreen section chunks when within 1 viewport or on first user interaction
  useEffect(() => {
    const preloaders: Record<string, () => Promise<unknown>> = {
      'work-section': loadWorkPage,
      'projects-section': loadProjectsPage,
      'skills-section': loadSkillsPage,
      'about-section': loadAboutPage,
      'sql-section': loadSqlConsolePage,
      'contact-section': () => Promise.all([loadContactSection(), loadContactModal()]),
    };
    const loaded = new Set<string>();
    const triggerPreload = (id: string) => {
      if (loaded.has(id)) return;
      loaded.add(id);
      preloaders[id]?.().catch(() => {});
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              triggerPreload(entry.target.id);
              io?.unobserve(entry.target);
            }
          }
        },
        { rootMargin: '100% 0px 100% 0px', threshold: 0 }
      );
      Object.keys(preloaders).forEach((id) => {
        const el = document.getElementById(id);
        if (el) io?.observe(el);
      });
    }

    const onFirstInteraction = () => {
      Object.keys(preloaders).forEach(triggerPreload);
      window.removeEventListener('scroll', onFirstInteraction);
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onFirstInteraction);
    };
    window.addEventListener('scroll', onFirstInteraction, { passive: true, once: true });
    window.addEventListener('pointerdown', onFirstInteraction, { passive: true, once: true });
    window.addEventListener('keydown', onFirstInteraction, { passive: true, once: true });

    return () => {
      io?.disconnect();
      window.removeEventListener('scroll', onFirstInteraction);
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onFirstInteraction);
    };
  }, []);

  // ScrollSpy via IntersectionObserver (no layout reads on every scroll event):
  // the active section is the one covering the middle band of the viewport.
  useEffect(() => {
    const sectionIds: { id: SectionId; elementId: string }[] = [
      { id: 'home', elementId: 'hero-section' },
      { id: 'work', elementId: 'work-section' },
      { id: 'projects', elementId: 'projects-section' },
      { id: 'skills', elementId: 'skills-section' },
      { id: 'about', elementId: 'about-section' },
      { id: 'sql', elementId: 'sql-section' },
      { id: 'contact', elementId: 'contact-section' },
    ];

    if (typeof IntersectionObserver === 'undefined') {
      const sectionTops = new Map<SectionId, number>();
      const measureSectionTops = () => {
        sectionTops.clear();
        sectionIds.forEach(({ id, elementId }) => {
          const el = document.getElementById(elementId);
          if (el) {
            sectionTops.set(id, window.scrollY + el.getBoundingClientRect().top);
          }
        });
      };
      let resizeTimer = 0;
      const handleResize = () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(measureSectionTops, 150);
      };
      const handleScrollSpy = () => {
        const scrollPos = window.scrollY + window.innerHeight * 0.5;
        for (let i = sectionIds.length - 1; i >= 0; i--) {
          const sectionTop = sectionTops.get(sectionIds[i].id);
          if (sectionTop !== undefined && scrollPos >= sectionTop) {
            setActiveSection(sectionIds[i].id);
            break;
          }
        }
      };
      measureSectionTops();
      window.addEventListener('scroll', handleScrollSpy, { passive: true });
      window.addEventListener('resize', handleResize, { passive: true });
      handleScrollSpy();
      return () => {
        window.clearTimeout(resizeTimer);
        window.removeEventListener('scroll', handleScrollSpy);
        window.removeEventListener('resize', handleResize);
      };
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const match = sectionIds.find((s) => s.elementId === entry.target.id);
            if (match) setActiveSection(match.id);
          }
        }
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 }
    );

    sectionIds.forEach((s) => {
      const el = document.getElementById(s.elementId);
      if (el) io.observe(el);
    });

    return () => io.disconnect();
  }, []);

  // Smooth scroll to a section by ID
  const handleScrollToSection = (sectionId: SectionId | string) => {
    const targetElementId = sectionId === 'home' ? 'hero-section' : `${sectionId}-section`;
    if (sectionId !== 'home') {
      setForcedSections((prev) => (prev[targetElementId] ? prev : { ...prev, [targetElementId]: true }));
    }
    const el = document.getElementById(targetElementId);
    if (el) {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth';
      el.scrollIntoView({ behavior });
    }
  };

  // Open SQL Console and execute query
  const handleOpenQuery = (query: string) => {
    setForcedSections((prev) => (prev['sql-section'] ? prev : { ...prev, 'sql-section': true }));
    setActiveQuery(query);
    setTimeout(() => {
      handleScrollToSection('sql');
    }, 160);
  };

  return (
    <div className="relative min-h-screen bg-[#0c0d0f] text-[#141517] font-sans selection:bg-[#ff3e00] selection:text-white flex flex-col justify-between overflow-x-clip">
      {/* 1. Intro Animation with Signature (Runs once per session) */}
      {showIntro && (
        <IntroSignature onComplete={() => setShowIntro(false)} />
      )}

      {/* 2. Custom Cursor with high-contrast inversion over vermillion buttons and modal support */}
      <CustomCursor />

      {/* 3. The Continuous Data Analyst SVG Thread (draws itself on section change) */}
      {SHOW_THREAD && <DataAnalystThread activeSection={activeSection} introDone={!showIntro} />}

      {/* 4. Discrete 01-06 Section Progress Tracker */}
      <SectionProgressIndicator
        activeSection={activeSection}
        onNavigateSection={handleScrollToSection}
      />

      {/* 5. Sticky Navigation Header with Dark/Light theme switching & ScrollSpy */}
      <NavigationHeader
        activeSection={activeSection}
        onNavigateSection={handleScrollToSection}
      />

      {/* 6. Single Continuous Page Content */}
      <main className="relative flex-1">
        {/* Section 00: HOME HERO */}
        <section id="hero-section" className="snap-start relative">
          <HomePage
            onScrollToSection={handleScrollToSection}
            onOpenQuery={handleOpenQuery}
            introDone={!showIntro}
          />
        </section>

        {/* Section 01: WORK & AUDITS (Dark Theme Background) */}
        <LazySection id="work-section" forced={forcedSections['work-section']} fallback={<DarkSectionFallback />}>
          <WorkPage
            onOpenQuery={handleOpenQuery}
            onScrollToSection={handleScrollToSection}
          />
        </LazySection>

        {/* Section 02: PROJECTS & BI (Editorial List, 100dvh) */}
        <LazySection id="projects-section" forced={forcedSections['projects-section']} fallback={<LightSectionFallback />}>
          <ProjectsPage
            onOpenQuery={handleOpenQuery}
          />
        </LazySection>

        {/* Section 03: SKILLS & STACK (Dark Theme Background) */}
        <LazySection id="skills-section" forced={forcedSections['skills-section']} fallback={<DarkSectionFallback />}>
          <SkillsPage
            onOpenQuery={handleOpenQuery}
          />
        </LazySection>

        {/* Section 04: ABOUT & CERTIFICATIONS (Linen/Light Theme Background) */}
        <LazySection id="about-section" forced={forcedSections['about-section']} fallback={<LightSectionFallback />}>
          <AboutPage
            onOpenQuery={handleOpenQuery}
          />
        </LazySection>

        {/* Section 05: SQL ENGINE (Deep Dark Terminal Background) */}
        <LazySection id="sql-section" forced={forcedSections['sql-section']} fallback={<DarkSectionFallback />}>
          <SqlConsolePage
            initialQuery={activeQuery}
            onOpenContact={() => setIsContactOpen(true)}
          />
        </LazySection>

        {/* Section 06: CONTACT (Final screen with integrated footer) */}
        <LazySection id="contact-section" forced={forcedSections['contact-section']} fallback={<DarkSectionFallback />}>
          <ContactSection
            onOpenContact={() => setIsContactOpen(true)}
            onScrollToHome={() => handleScrollToSection('home')}
          />
        </LazySection>
      </main>

      {/* Contact Modal (SQL Transaction Terminal Interface) */}
      {isContactOpen && (
        <Suspense fallback={null}>
          <ContactModal
            isOpen={isContactOpen}
            onClose={() => setIsContactOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};

export default App;
