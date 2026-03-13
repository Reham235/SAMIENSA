module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'var(--primary-bg)',
          dark: 'var(--card-bg)'
        },
        secondary: {
          DEFAULT: 'var(--secondary-bg)',
          light: 'var(--hover-bg)',
          dark: 'var(--primary-bg)'
        },
        accent: {
          DEFAULT: 'var(--accent)',
          light: 'var(--accent)',
          dark: 'var(--accent)'
        },
        background: {
          DEFAULT: 'var(--primary-bg)',
          card: 'var(--card-bg)',
          hover: 'var(--hover-bg)'
        },
        text: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)'
        },
        border: {
          DEFAULT: 'var(--border-color)'
        }
      },
      fontFamily: {
        arabic: ['Cairo', 'Tajawal', 'sans-serif'],
        english: ['Inter', 'system-ui', 'sans-serif']
      }
    },
  },
  plugins: [],
}
