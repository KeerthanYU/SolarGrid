/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          850: '#131d33',
          900: '#0f172a',
          950: '#090f1d',
        },
        solar: {
          green: '#16a34a',
          amber: '#f59e0b',
          blue: '#2563eb',
        },
      },
    },
  },
  plugins: [],
};
