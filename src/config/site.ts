/**
 * All user-facing content lives here. Edit this file to personalise the site.
 * Menu entries can later point at a camera station (see stations.ts) via `station`.
 */

export type MenuId = 'projects' | 'certifications' | 'about' | 'contact' | 'radio';

export interface MenuEntry {
  id: MenuId;
  label: string;
  /** Camera station id to fly to once that part of the room exists. */
  station?: string;
  comingSoon: string;
}

export interface Credit {
  title: string;
  author: string;
  authorUrl?: string;
  license: string;
  licenseUrl?: string;
  sourceUrl?: string;
}

export interface SiteContent {
  name: string;
  tagline: string;
  prompt: string;
  menu: MenuEntry[];
  help: Record<string, string>;
  whoami: string;
  credits: Credit[];
  classicUrl: string;
}

export const site: SiteContent = {
  name: 'Yazan Mohammed',
  tagline: 'Software that touches the real world.',
  prompt: 'C:\\>',
  menu: [
    { id: 'projects', label: 'projects', station: 'shelf', comingSoon: 'Walking over to the bookshelf...' },
    { id: 'certifications', label: 'certifications', station: 'wall', comingSoon: 'Walking over to the wall...' },
    { id: 'about', label: 'about', station: 'about', comingSoon: 'Reaching for the disks...' },
    { id: 'contact', label: 'contact', station: 'contact', comingSoon: 'Reaching for the phone...' },
    { id: 'radio', label: 'radio', station: 'radio', comingSoon: 'Leaning over to the radio...' },
  ],
  help: {
    help: 'List the commands you can type',
    projects: 'Things I have built',
    certifications: 'Certificates and courses',
    about: 'Who I am',
    contact: 'How to reach me',
    radio: 'Walk over to the radio',
    music: 'Switch the music on or off',
    credits: 'Who made the things in this room',
    classic: 'Open the plain text version of this site',
    clear: 'Clear the screen',
    whoami: 'Print the current user',
    date: 'Print the current date',
  },
  whoami: 'guest',
  credits: [
    {
      title: 'Retro CRT Computer (1990s Desktop PC)',
      author: 'MadeByYeshe',
      authorUrl: 'https://sketchfab.com/MadeByYeshe',
      license: 'CC BY 4.0',
      licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
      sourceUrl:
        'https://sketchfab.com/3d-models/retro-crt-computer-1990s-desktop-pc-ea9faf1298d24497b916c27a4ea38636',
    },
    {
      title: 'Western Electric 500 Vintage Rotary Telephone',
      author: 'Skyice',
      authorUrl: 'https://sketchfab.com/vicky12218',
      license: 'CC BY 4.0',
      licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
      sourceUrl: 'https://sketchfab.com/3d-models/western-electric-500-vintage-rotary-telephone-4425a0d9629c420788cf6b0d072f4564',
    },
    {
      title: 'Kaweco Copper Pens',
      author: 'chemicalX',
      authorUrl: 'https://sketchfab.com/chemicalX3D',
      license: 'CC BY 4.0',
      licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
      sourceUrl: 'https://sketchfab.com/3d-models/kaweco-copper-pens-5727def143fd4e28bd885b49ee6e929e',
    },
    {
      title: '(Umamusume) Coffee mug',
      author: 'symbol aughhhh',
      authorUrl: 'https://sketchfab.com/yabadiba',
      license: 'CC BY 4.0',
      licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
      sourceUrl: 'https://sketchfab.com/3d-models/umamusume-coffee-mug-516cbafb42d6495ab97d36a937b1e871',
    },
    {
      title: 'Floppy disk',
      author: 'drumdorf',
      authorUrl: 'https://sketchfab.com/drumdorf',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'http://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: 'https://sketchfab.com/3d-models/floppy-disk-15444a8efd38476f9457acce300edf0c',
    },
    {
      title: 'Vintage Desk Lamp',
      author: 'Fendik',
      authorUrl: 'https://sketchfab.com/fendik_morton',
      license: 'CC BY 4.0',
      licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
      sourceUrl: 'https://sketchfab.com/3d-models/vintage-desk-lamp-b41d1b9a693c400ea8521d34c2f5a37e',
    },
    {
      title: 'Radio Vintage',
      author: 'Lucas_Bartolomeo',
      authorUrl: 'https://sketchfab.com/Lucas_Bartolomeo',
      license: 'CC BY 4.0',
      licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
      sourceUrl: 'https://sketchfab.com/3d-models/radio-vintage-c438abd1d02547818b63fcd2a58bf03f',
    },
    {
      title: 'Public Domain Jazz (the tune on the radio)',
      author: 'Alex McCulloch',
      license: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      sourceUrl: 'https://opengameart.org/content/public-domain-jazz',
    },
    {
      title: 'Dusty Old Bookshelf',
      author: 'BSW2142',
      license: 'Custom License (no AI)',
      licenseUrl: 'https://www.cgtrader.com/pages/terms-and-conditions',
      sourceUrl: 'https://www.cgtrader.com/free-3d-models/furniture/other/dusty-old-booshelf',
    },
    {
      title: 'Px437 IBM VGA 9x16 font (The Ultimate Oldschool PC Font Pack)',
      author: 'VileR',
      authorUrl: 'https://int10h.org/oldschool-pc-fonts/',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: 'https://int10h.org/oldschool-pc-fonts/',
    },
    {
      title: 'Courier Prime font',
      author: 'The Courier Prime Project Authors',
      license: 'SIL Open Font License 1.1',
      licenseUrl: 'https://openfontlicense.org/',
      sourceUrl: 'https://github.com/quoteunquoteapps/CourierPrime',
    },
    {
      title: 'IM Fell English SC font',
      author: 'Igino Marini',
      authorUrl: 'https://iginomarini.com/fell/',
      license: 'SIL Open Font License 1.1',
      licenseUrl: 'https://openfontlicense.org/',
      sourceUrl: 'https://fonts.google.com/specimen/IM+Fell+English+SC',
    },
    {
      title: 'three.js',
      author: 'three.js authors',
      license: 'MIT',
      sourceUrl: 'https://threejs.org/',
    },
    {
      title: 'GSAP',
      author: 'GreenSock',
      license: 'GSAP Standard License',
      sourceUrl: 'https://gsap.com/',
    },
  ],
  classicUrl: '/classic.html',
};
