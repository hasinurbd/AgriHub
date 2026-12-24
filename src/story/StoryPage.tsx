import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Footer from '../components/public/Footer';
import { usePageTitle } from '../ui/hooks';
import { useLanguage } from '../context/LanguageContext';
import StoryNav from './StoryNav';
import Hero from './Hero';
import Field from './Field';
import Scattered from './Scattered';
import OneRecord from './OneRecord';
import Market from './Market';
import Cold from './Cold';
import Price from './Price';
import People from './People';
import Loop from './Loop';
import Season from './Season';
import Finale from './Finale';

export default function StoryPage() {
  const { tr } = useLanguage();
  usePageTitle('');

  // A link such as /#cold: land on the chapter once it is laid out, and again when fonts have settled.
  useEffect(() => {
    const land = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' });
    };
    if (!location.hash) return;
    let moved = false;
    const stop = () => (moved = true);
    addEventListener('wheel', stop, { once: true, passive: true });
    addEventListener('touchstart', stop, { once: true, passive: true });
    const raf = requestAnimationFrame(land);
    const late = setTimeout(() => !moved && land(), 450);
    document.fonts?.ready.then(() => !moved && land());
    return () => {
      moved = true;
      cancelAnimationFrame(raf);
      clearTimeout(late);
      removeEventListener('wheel', stop);
      removeEventListener('touchstart', stop);
    };
  }, []);

  return (
    <div className="bg-canvas text-ink">
      <Link to="/marketplace" className="skip-link">{tr('Skip the story, go to the market', 'গল্প বাদ দিয়ে বাজারে যান')}</Link>
      <StoryNav />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <Field />
        <Scattered />
        <OneRecord />
        <Market />
        <Cold />
        <Price />
        <People />
        <Loop />
        <Season />
        <Finale />
      </main>
      <Footer />
    </div>
  );
}
