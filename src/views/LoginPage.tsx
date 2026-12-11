import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertTriangle,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import kirahonTeamHd from '../assets/images/kirahon_team_hd_1796917920083.jpg';

const LOGIN_SLIDES = [
  {
    src: '/assets/aistudio/solar_panel_24057600.jpg',
    alt: 'Kirahon Solar Panel Power Plant Array',
    objectPosition: 'object-center',
    headline: 'Precision maintenance for utility-scale solar operations.',
    description:
      'Unified dispatch, equipment health history, spare parts tracking, and field issue coordination for engineering and maintenance crews.',
  },
  {
    src: '/assets/aistudio/image_4c882330.png',
    alt: 'Kirahon Solar Power Plant photovoltaic panel rows, inverter station, and transmission tower',
    objectPosition: 'object-center',
    headline: 'Real-time visibility across every inverter and array.',
    description:
      'Monitor asset performance, log spare parts usage atomically, and keep every substation operating at peak grid efficiency.',
  },
  {
    src: kirahonTeamHd,
    alt: 'Kirahon Solar Power Plant operations and engineering team in front of solar array',
    objectPosition: 'object-center',
    headline: 'Built for field engineers and maintenance crews.',
    description:
      'Streamlined work orders, thermal inspection photo verification, and seamless crew collaboration across the Kirahon facility.',
  },
];

const SLIDE_COUNT = LOGIN_SLIDES.length;
const TRACK_SLIDES = [...LOGIN_SLIDES, LOGIN_SLIDES[0]];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [trackIndex, setTrackIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(true);
  const activeSlide = trackIndex % SLIDE_COUNT;

  // Automatic 3-second slideshow timer (always advances forward)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setIsTransitioning(true);
      setTrackIndex((prev) => (prev >= SLIDE_COUNT ? 1 : prev + 1));
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeSlide]);

  // Silently snap from the cloned first slide back to index 0 after the forward animation completes
  const resetToFirstSlide = () => {
    setIsTransitioning(false);
    setTrackIndex(0);
  };

  useEffect(() => {
    if (trackIndex !== SLIDE_COUNT) return;
    const fallbackTimer = window.setTimeout(resetToFirstSlide, 750);
    return () => window.clearTimeout(fallbackTimer);
  }, [trackIndex]);

  // Re-enable smooth transition after the instant reset frame
  useEffect(() => {
    if (isTransitioning) return;
    let raf2: number;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setIsTransitioning(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [isTransitioning]);

  const handleSelectSlide = (idx: number) => {
    if (idx === activeSlide) return;
    setIsTransitioning(true);
    if (trackIndex === SLIDE_COUNT - 1 && idx === 0) {
      setTrackIndex(SLIDE_COUNT);
    } else {
      setTrackIndex(idx);
    }
  };

  // Sign In Form State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Handle Login
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login(username.trim(), password.trim());
    } catch (err: any) {
      setError(err.message || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] dark:bg-[#1A1917] text-[#191815] dark:text-[#F3F1EB] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Editorial Auth Column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-14 bg-[#FAF9F6] dark:bg-[#1A1917]">
        {/* Brand Top */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#191815] dark:bg-[#2A2825] border border-transparent dark:border-[#3A3731] flex items-center justify-center">
              <Sun className="w-4 h-4 text-[#F5B041]" />
            </div>
            <span className="font-serif font-semibold text-base tracking-tight text-[#191815] dark:text-[#F3F1EB]">
              Solar Panel Power Plant
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[#85827A] dark:text-[#8C877E] font-mono hidden sm:inline">PHT · UTC+8</span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#E2E0D8] dark:border-[#36342F] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#F5B041]" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Center Auth Form */}
        <div className="w-full max-w-[440px] mx-auto my-8">
          <div className="mb-7">
            <h1 className="font-serif text-3xl sm:text-[34px] font-semibold tracking-tight text-[#191815] dark:text-[#F3F1EB] leading-tight">
              Welcome back
            </h1>
            <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-2 leading-relaxed">
              Sign in to manage work orders, equipment records, and field maintenance operations.
            </p>
          </div>

          {/* Error Message Alert */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">{error}</span>
            </div>
          )}

          {/* Sign In Form */}
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Email, Employee ID, or Full Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#85827A] dark:text-[#8C877E]">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter email, EMP-TEC-101, or full name"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-xl text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-sm focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] focus:ring-2 focus:ring-[#191815]/10 dark:focus:ring-[#F3F1EB]/10 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#85827A] dark:text-[#8C877E]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-xl text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-sm focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] focus:ring-2 focus:ring-[#191815]/10 dark:focus:ring-[#F3F1EB]/10 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] transition-colors cursor-pointer"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 rounded-xl bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] active:scale-[0.99] disabled:opacity-50 text-white dark:text-[#191815] font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white dark:border-[#191815] border-t-transparent rounded-full animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Plant MMS</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between text-[11px] text-[#85827A] dark:text-[#8C877E] pt-4 border-t border-[#EFECE6] dark:border-[#2A2824]">
          <span>Kirahon, Misamis Oriental</span>
          <span>Authorized Plant Personnel Only</span>
        </div>
      </div>

      {/* Right Architectural Solar Photography Slideshow Panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-[#191815] m-3 rounded-3xl border border-transparent dark:border-[#302E2A]">
        {/* Sliding Image Track */}
        <div
          className={`absolute inset-0 flex w-full h-full ${
            isTransitioning
              ? 'transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]'
              : 'transition-none'
          }`}
          style={{ transform: `translateX(-${trackIndex * 100}%)` }}
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget && e.propertyName === 'transform' && trackIndex === SLIDE_COUNT) {
              resetToFirstSlide();
            }
          }}
        >
          {TRACK_SLIDES.map((slide, idx) => (
            <div key={idx} className="relative w-full h-full shrink-0 bg-[#191815]">
              <img
                src={slide.src}
                alt={slide.alt}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${slide.objectPosition}`}
              />
            </div>
          ))}
        </div>

        {/* Editorial Contrast Scrim (clear upper photo, dark bottom edge for caption legibility) */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#191815]/85 via-[#191815]/20 via-40% to-transparent pointer-events-none" />

        {/* Caption & Slide Indicators */}
        <div className="relative z-10 mt-auto p-10 xl:p-14 w-full flex flex-col justify-end text-white">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 text-xs font-medium text-white/80 mb-3">
              <MapPin className="w-3.5 h-3.5 text-[#F5B041]" />
              <span>Kirahon, Misamis Oriental, Philippines</span>
            </div>
            <h2 className="font-serif text-3xl xl:text-4xl font-medium tracking-tight leading-snug text-white">
              {LOGIN_SLIDES[activeSlide].headline}
            </h2>
            <p className="text-sm text-white/75 mt-3 leading-relaxed">
              {LOGIN_SLIDES[activeSlide].description}
            </p>
          </div>

          {/* Slide Navigation Indicators */}
          <div className="flex items-center gap-2 mt-7" role="tablist" aria-label="Facility slideshow">
            {LOGIN_SLIDES.map((slide, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={activeSlide === idx}
                aria-label={`View slide ${idx + 1}: ${slide.alt}`}
                onClick={() => handleSelectSlide(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  activeSlide === idx
                    ? 'w-8 bg-white'
                    : 'w-2.5 bg-white/35 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
