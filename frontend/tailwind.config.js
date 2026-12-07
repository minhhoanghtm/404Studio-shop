/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "var(--bg)",
          alt: "var(--bg-alt)",
          sage: "var(--bg-sage-tint)",
        },
        surface: "var(--surface)",
        heading: "var(--text-heading)",
        text: {
          DEFAULT: "var(--text)",
          heading: "var(--text-heading)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        border: "var(--border)",
        sage: {
          light: "var(--color-sage-light)",
          fresh: "var(--color-sage-fresh)",
          soft: "var(--bg-sage-tint)",
          DEFAULT: "var(--accent)",
          hover: "var(--color-accent-hover)",
          deep: "var(--text-heading)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          contrast: "var(--accent-contrast)",
          hover: "var(--color-accent-hover)",
          light: "var(--color-accent-light)",
          dark: "var(--color-accent-dark)",
          glow: "var(--color-accent-glow)",
          soft: "var(--color-sage-light)",
        },
        "inverse-bg": "var(--inverse-bg)",
        "inverse-text": "var(--inverse-text)",
        status: {
          success: "var(--status-success)",
          error: "var(--status-error)",
          warning: "var(--status-warning)",
        },
        noir: {
          950: "#0D120F",
          900: "#121714",
          850: "#161E19",
          800: "#1C2520",
          700: "#243029",
          600: "#34483B",
        },
        ivory: {
          50: "var(--bg)",
          100: "var(--bg-alt)",
          200: "var(--border)",
          300: "#DCE8DC",
          400: "#A8BFA9",
        },
        champagne: {
          light: "var(--color-accent-light)",
          DEFAULT: "var(--color-accent)",
          hover: "var(--color-accent-hover)",
          dark: "var(--color-accent-dark)",
          glow: "var(--color-accent-glow)",
        },
        platinum: {
          light: "var(--surface)",
          DEFAULT: "var(--border)",
          dark: "var(--text-muted)",
        },
        crimson: {
          DEFAULT: "var(--status-error)",
          light: "#C94B4B",
        }
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        heading: ['"Manrope"', 'Arial', 'sans-serif'],
        sans: ['"Manrope"', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      zIndex: {
        'base': '0',
        'sticky': '50',
        'dropdown': '60',
        'tooltip': '60',
        'drawer-overlay': '90',
        'drawer': '100',
        'modal-overlay': '110',
        'modal': '120',
        'chat': '130',
        'toast': '200',
        'page-transition': '300',
      },
      letterSpacing: {
        editorial: "0.22em",
        ultra: "0.35em",
        widest: "0.25em",
      },
      transitionTimingFunction: {
        luxury: "cubic-bezier(0.16, 1, 0.3, 1)",
        editorial: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
      },
      animation: {
        'fade-in': 'fadeIn 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'float-slow': 'floatSlow 7s ease-in-out infinite',
        'shimmer': 'shimmer 2.2s infinite',
        'pulse-subtle': 'pulseSubtle 4s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        pulseSubtle: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.8' },
        }
      }
    },
  },
  plugins: [],
};
