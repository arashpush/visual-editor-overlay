const path = require('path');

module.exports = {
  content: [
    path.resolve(__dirname, '../src/components/VisualEditorOverlay.jsx'),
    path.resolve(__dirname, './overlay-entry.jsx'),
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
