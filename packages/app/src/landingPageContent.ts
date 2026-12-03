export const landingPageContent = {
  metadata: {
    title: 'Discover the VOC archives · GLOBALISE',
    description: 'Explore the VOC archives with GLOBALISE. Built for researchers, educators and curious audiences worldwide.',
  },
  hero: {
    titleLines: ['Discover the', 'VOC archives'],
    introduction: 'Built for researchers, educators and curious audiences worldwide.',
    searchLabel: 'Search the archive',
  },
  cards: {
    featuredLabel: 'Featured',
    researchGuideLabel: 'Research guide',
  },
  sections: {
    title: 'Explore GLOBALISE',
    cards: [
      {
        source: 'pages/explore/index.md',
        heading: 'Explore',
        subtitle: 'Discover the archives',
        description: 'Explore collections and themes in the VOC archives.',
        color: 'parchment',
      },
      {
        source: 'pages/learn-get-started/index.md',
        heading: 'Learn & get started',
        subtitle: 'Using the portal',
        description: 'Find guidance on searching, browsing and working with the portal.',
        color: 'vermilion',
      },
      {
        source: 'pages/about/index.md',
        heading: 'About GLOBALISE',
        subtitle: 'The project',
        description: 'Learn about the people, ambitions and methods behind GLOBALISE.',
        color: 'turquoise',
      },
      {
        source: 'pages/research-responsibly/index.md',
        heading: 'Research responsibly',
        subtitle: 'Context and data',
        description: 'Consider the historical context, ethics and limitations of the data.',
        color: 'mint',
      },
    ],
  },
  footer: {
    label: 'Website information',
    copyright: 'GLOBALISE 2026',
    informationLabel: 'Website policies and information — coming soon',
  },
} as const;
