/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        paper: {
          canvas: '#FAF8F4',
          sidebar: '#F3F0E9',
          surface: '#FFFFFF',
          muted: '#ECE8DF',
        },
        obsidian: {
          canvas: '#101113',
          sidebar: '#0C0D0F',
          surface: '#16171B',
          elevated: '#1E2026',
          muted: '#23252C',
        },
        terracotta: {
          DEFAULT: '#C2410C',
          ember: '#EA7A45',
        },
        sepia: {
          bg: '#F4ECD8',
          ink: '#2C2218',
        },
      },
      borderRadius: {
        card: '14px',
        sheet: '16px',
      },
    },
  },
  plugins: [],
};
