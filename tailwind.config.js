import PrimeUI from 'tailwindcss-primeui'

/** @type {import('tailwindcss').Config} */
export default {
  // ธีมมืด = class app-dark บน <html> (ตรงกับ darkModeSelector ของ PrimeVue)
  darkMode: ['selector', '[class*="app-dark"]'],
  content: ['./index.html', './src/**/*.{vue,ts}'],
  plugins: [PrimeUI],
  theme: {
    screens: { sm: '576px', md: '768px', lg: '992px', xl: '1200px', '2xl': '1920px' },
  },
}
