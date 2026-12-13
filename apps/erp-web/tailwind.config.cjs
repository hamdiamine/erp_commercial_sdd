/* eslint-disable @typescript-eslint/no-require-imports */
const uiPreset = require("@repo/ui/tailwind-preset");

/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [uiPreset],
  content: [
    "./index.html",
    "./src/**/*.{ts,tsx}",
    "../../packages/ui/src/**/*.{ts,tsx}"
  ]
};
