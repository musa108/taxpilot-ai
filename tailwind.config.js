/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        darkBg: "#0d0e12",
        darkCard: "rgba(30, 41, 59, 0.4)",
        glassBorder: "rgba(255, 255, 255, 0.08)",
        glassText: "rgba(241, 245, 249, 0.9)",
        accentPrimary: "#3b82f6",
        accentSecondary: "#8b5cf6",
        firsTeal: "#0d9488",
        lirsRed: "#e11d48",
      },
      backdropBlur: {
        xs: "2px",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [],
};
