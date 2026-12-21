// MindSpace — shared guide roster.
// Used by index.html (picker) and chat.html (conversation). Keep this file
// as the single source of truth for guide id/color/voice tuning so the two
// pages never drift out of sync.
(function () {
  const GUIDES = [
    {
      id: 'sol', color: '#FFB84D', pitch: 1.2, rate: 1.0, gender: 'female',
      name: { en: 'Sol', es: 'Sol', fr: 'Sol', hi: 'सोल', zh: '索尔' },
      vibe: {
        en: 'warm and encouraging', es: 'cálido/a y alentador/a', fr: 'chaleureux et encourageant',
        hi: 'गर्मजोश और उत्साहवर्धक', zh: '温暖而鼓励人心',
      },
    },
  ];

  function getGuide(id) {
    return GUIDES.find((g) => g.id === id) || GUIDES[0];
  }

  window.MindspaceGuides = { GUIDES, getGuide };
})();
