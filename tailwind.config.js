/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    screens: {
      sm: '360',
      md: '375',
      lg: '414',
      xl: '768',
    },
    fontFamily: {
      sans: ['Satoshi-Variable', 'Satoshi-Regular', 'system-ui', 'sans-serif'],
    },
    extend: {
      colors: {
        beige: '#FBD8A0',
      },
      fontFamily: {
        satoshi: ['Satoshi-Variable', 'Satoshi-Regular', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}