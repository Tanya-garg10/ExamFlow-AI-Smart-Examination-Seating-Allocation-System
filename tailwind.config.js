/** @type {import('tailwindcss').Config} */
export default {
  content: ['./client/index.html', './client/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Light theme: legacy dark-theme token names are remapped so every page inherits the new look.
        white: 'rgb(var(--fg) / <alpha-value>)',
        snow: '#FFFFFF',
        ink: {
          950: '#FAF8F5',
          900: '#F5F2EC',
          850: '#FFFFFF',
          800: '#F8F6F2',
          750: '#F0EDE6',
          700: '#E7E3DA',
          600: '#D9D4C9',
          500: '#BDB7AA',
        },
        lav: { 50: '#F6F3FF', 100: '#EEE9FF', 200: '#DDD4FF' },
        violet: {
          300: '#7C62E8',
          400: '#5B3FD9',
          500: '#5B45E0',
          600: '#4B34C7',
        },
        cyan: { 300: '#0E7490', 400: '#0891B2', 500: '#0E7490' },
        mint: { 400: '#047857', 500: '#10B981' },
        amber: { 400: '#B45309' },
        rose: { 400: '#DC2626', 500: '#E11D48' },
        mist: {
          100: '#17171C',
          200: '#2B2B33',
          300: '#50505C',
          400: '#6B6B78',
          500: '#8A8A96',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Sora', 'Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(91,69,224,0.2), 0 18px 40px -18px rgba(91,69,224,0.4)',
        panel: '0 1px 2px rgba(23,23,28,0.04), 0 8px 24px -12px rgba(23,23,28,0.08)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-600px 0' },
          '100%': { backgroundPosition: '600px 0' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(34,211,238,0.35)' },
          '70%': { boxShadow: '0 0 0 12px rgba(34,211,238,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(34,211,238,0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.4s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.3s ease-out both',
        shimmer: 'shimmer 1.6s linear infinite',
        'pulse-ring': 'pulse-ring 2s ease-out infinite',
      },
    },
  },
  plugins: [],
};
