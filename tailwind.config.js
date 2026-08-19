/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 深酒红、暖米白、少量金色
        wine: {
          900: '#3a0d14',
          800: '#4a1119',
          700: '#5e1620',
          600: '#7a1f2b',
          500: '#96303c',
          400: '#b34a54',
        },
        cream: {
          50: '#fbf7f0',
          100: '#f5eee2',
          200: '#ece0cc',
          300: '#ddcaa9',
        },
        gold: {
          400: '#d9b772',
          500: '#c9a24b',
          600: '#a9823a',
        },
      },
      fontFamily: {
        serif: ['"Noto Serif SC"', 'Georgia', 'serif'],
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.92)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'card-flip': {
          '0%': { transform: 'rotateY(90deg)', opacity: '0' },
          '100%': { transform: 'rotateY(0deg)', opacity: '1' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.5s ease-out both',
        'scale-in': 'scale-in 0.45s ease-out both',
        'card-flip': 'card-flip 0.6s ease-out both',
        'pulse-soft': 'pulse-soft 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
