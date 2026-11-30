/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['DM Sans', 'sans-serif'],
        display: ['Manrope', 'sans-serif'],
      },
      colors: {
        ink: '#17251f',
        muted: '#718078',
        forest: '#1e7653',
        mint: '#e8f4ec',
        canvas: '#f5f7f4',
      },
      boxShadow: {
        soft: '0 12px 40px rgba(31, 54, 43, .07)',
      },
    },
  },
  plugins: [],
};
