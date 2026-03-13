import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

// ======================================================
// Theme Definitions — CSS vars + Ant Design tokens
// ======================================================
export const THEMES = {
  default: {
    name: 'البني الدافئ (الافتراضي)',
    css: {
      '--primary-bg':      '#453025',
      '--secondary-bg':    '#6B5842',
      '--accent':          '#FCE999',
      '--card-bg':         '#3D2A1F',
      '--hover-bg':        '#6B5842',
      '--text-primary':    '#f6f3e1',
      '--text-secondary':  '#FAE3BB',
      '--text-muted':      '#E5D4B8',
      '--border-color':    '#6B5842',
      '--success':         '#6B8E23',
      '--warning':         '#D4A017',
      '--error':           '#FF6B6B',
      '--info':            '#CD853F',
    },
    ant: {
      colorPrimary:         '#FCE999',
      colorBgBase:          '#453025',
      colorBgContainer:     '#3D2A1F',
      colorBgElevated:      '#4E3828',
      colorBgLayout:        '#2E1E13',
      colorBgSpotlight:     '#6B5842',
      colorBorder:          '#6B5842',
      colorBorderSecondary: '#5A4535',
      colorText:            '#f6f3e1',
      colorTextSecondary:   '#FAE3BB',
      colorTextTertiary:    '#E5D4B8',
      colorTextQuaternary:  '#c8b89a',
      colorFill:            'rgba(107,88,66,0.4)',
      colorFillSecondary:   'rgba(107,88,66,0.25)',
      colorFillTertiary:    'rgba(107,88,66,0.15)',
      colorFillQuaternary:  'rgba(107,88,66,0.08)',
      colorSplit:           'rgba(107,88,66,0.5)',
      colorSuccess:         '#6B8E23',
      colorWarning:         '#D4A017',
      colorError:           '#FF6B6B',
      colorInfo:            '#CD853F',
      colorLink:            '#FCE999',
    },
  },

  'warm-natural': {
    name: 'دافئ طبيعي',
    css: {
      '--primary-bg':      '#111111',
      '--secondary-bg':    '#AD7D56',
      '--accent':          '#CDB49E',
      '--card-bg':         '#1C1510',
      '--hover-bg':        '#AD7D56',
      '--text-primary':    '#F5F1EC',
      '--text-secondary':  '#CDB49E',
      '--text-muted':      '#AD7D56',
      '--border-color':    '#AD7D56',
      '--success':         '#6B8E23',
      '--warning':         '#D4A017',
      '--error':           '#FF6B6B',
      '--info':            '#CDB49E',
    },
    ant: {
      colorPrimary:         '#CDB49E',
      colorBgBase:          '#111111',
      colorBgContainer:     '#1C1510',
      colorBgElevated:      '#241C15',
      colorBgLayout:        '#0A0805',
      colorBgSpotlight:     '#AD7D56',
      colorBorder:          '#AD7D56',
      colorBorderSecondary: '#7A5840',
      colorText:            '#F5F1EC',
      colorTextSecondary:   '#CDB49E',
      colorTextTertiary:    '#AD7D56',
      colorTextQuaternary:  '#8a6245',
      colorFill:            'rgba(173,125,86,0.3)',
      colorFillSecondary:   'rgba(173,125,86,0.2)',
      colorFillTertiary:    'rgba(173,125,86,0.1)',
      colorFillQuaternary:  'rgba(173,125,86,0.05)',
      colorSplit:           'rgba(173,125,86,0.45)',
      colorSuccess:         '#6B8E23',
      colorWarning:         '#D4A017',
      colorError:           '#FF6B6B',
      colorInfo:            '#CDB49E',
      colorLink:            '#CDB49E',
    },
  },

  'burgundy-elegant': {
    name: 'بوردو أنيق',
    css: {
      '--primary-bg':      '#1A1A1A',
      '--secondary-bg':    '#6D001A',
      '--accent':          '#B5AC8A',
      '--card-bg':         '#111111',
      '--hover-bg':        '#6D001A',
      '--text-primary':    '#F5F1EC',
      '--text-secondary':  '#B5AC8A',
      '--text-muted':      '#B5AC8A',
      '--border-color':    '#6D001A',
      '--success':         '#6B8E23',
      '--warning':         '#D4A017',
      '--error':           '#FF6B6B',
      '--info':            '#B5AC8A',
    },
    ant: {
      colorPrimary:         '#B5AC8A',
      colorBgBase:          '#1A1A1A',
      colorBgContainer:     '#111111',
      colorBgElevated:      '#221111',
      colorBgLayout:        '#0D0D0D',
      colorBgSpotlight:     '#6D001A',
      colorBorder:          '#6D001A',
      colorBorderSecondary: '#4A0012',
      colorText:            '#F5F1EC',
      colorTextSecondary:   '#B5AC8A',
      colorTextTertiary:    '#8a836a',
      colorTextQuaternary:  '#6b614e',
      colorFill:            'rgba(109,0,26,0.35)',
      colorFillSecondary:   'rgba(109,0,26,0.22)',
      colorFillTertiary:    'rgba(109,0,26,0.12)',
      colorFillQuaternary:  'rgba(109,0,26,0.06)',
      colorSplit:           'rgba(109,0,26,0.5)',
      colorSuccess:         '#6B8E23',
      colorWarning:         '#D4A017',
      colorError:           '#FF6B6B',
      colorInfo:            '#B5AC8A',
      colorLink:            '#B5AC8A',
    },
  },

  'graphite-mint': {
    name: 'جرافيت ونعناعي',
    css: {
      '--primary-bg':      '#1F2933',
      '--secondary-bg':    '#2EE6A6',
      '--accent':          '#5BC0EB',
      '--card-bg':         '#17212B',
      '--hover-bg':        '#2EE6A6',
      '--text-primary':    '#FFFFFF',
      '--text-secondary':  '#5BC0EB',
      '--text-muted':      '#2EE6A6',
      '--border-color':    '#2EE6A6',
      '--success':         '#2EE6A6',
      '--warning':         '#D4A017',
      '--error':           '#FF6B6B',
      '--info':            '#5BC0EB',
    },
    ant: {
      colorPrimary:         '#2EE6A6',
      colorBgBase:          '#1F2933',
      colorBgContainer:     '#17212B',
      colorBgElevated:      '#1E2C38',
      colorBgLayout:        '#111820',
      colorBgSpotlight:     '#2EE6A6',
      colorBorder:          '#2EE6A6',
      colorBorderSecondary: '#26b382',
      colorText:            '#FFFFFF',
      colorTextSecondary:   '#5BC0EB',
      colorTextTertiary:    '#2EE6A6',
      colorTextQuaternary:  '#a0c8d8',
      colorFill:            'rgba(46,230,166,0.2)',
      colorFillSecondary:   'rgba(46,230,166,0.12)',
      colorFillTertiary:    'rgba(46,230,166,0.07)',
      colorFillQuaternary:  'rgba(46,230,166,0.03)',
      colorSplit:           'rgba(46,230,166,0.3)',
      colorSuccess:         '#2EE6A6',
      colorWarning:         '#D4A017',
      colorError:           '#FF6B6B',
      colorInfo:            '#5BC0EB',
      colorLink:            '#5BC0EB',
    },
  },

  'crimson-steel': {
    name: 'كريمسون وفولاذي',
    css: {
      '--primary-bg':      '#000000',
      '--secondary-bg':    '#E61E32',
      '--accent':          '#B3B3B3',
      '--card-bg':         '#111111',
      '--hover-bg':        '#E61E32',
      '--text-primary':    '#FFFFFF',
      '--text-secondary':  '#B3B3B3',
      '--text-muted':      '#888888',
      '--border-color':    '#E61E32',
      '--success':         '#4CAF50',
      '--warning':         '#D4A017',
      '--error':           '#E61E32',
      '--info':            '#B3B3B3',
    },
    ant: {
      colorPrimary:         '#E61E32',
      colorBgBase:          '#000000',
      colorBgContainer:     '#111111',
      colorBgElevated:      '#1a1a1a',
      colorBgLayout:        '#050505',
      colorBgSpotlight:     '#E61E32',
      colorBorder:          '#E61E32',
      colorBorderSecondary: '#a81525',
      colorText:            '#FFFFFF',
      colorTextSecondary:   '#B3B3B3',
      colorTextTertiary:    '#888888',
      colorTextQuaternary:  '#666666',
      colorFill:            'rgba(230,30,50,0.2)',
      colorFillSecondary:   'rgba(230,30,50,0.12)',
      colorFillTertiary:    'rgba(230,30,50,0.07)',
      colorFillQuaternary:  'rgba(230,30,50,0.03)',
      colorSplit:           'rgba(230,30,50,0.3)',
      colorSuccess:         '#4CAF50',
      colorWarning:         '#D4A017',
      colorError:           '#E61E32',
      colorInfo:            '#B3B3B3',
      colorLink:            '#B3B3B3',
    },
  },

  'violet-lime': {
    name: 'بنفسجي وليموني',
    css: {
      '--primary-bg':      '#000000',
      '--secondary-bg':    '#7E3BED',
      '--accent':          '#C6FF34',
      '--card-bg':         '#0D0D0D',
      '--hover-bg':        '#7E3BED',
      '--text-primary':    '#FFFFFF',
      '--text-secondary':  '#C6FF34',
      '--text-muted':      '#B0B0B0',
      '--border-color':    '#7E3BED',
      '--success':         '#C6FF34',
      '--warning':         '#D4A017',
      '--error':           '#FF6B6B',
      '--info':            '#7E3BED',
    },
    ant: {
      colorPrimary:         '#7E3BED',
      colorBgBase:          '#000000',
      colorBgContainer:     '#0D0D0D',
      colorBgElevated:      '#14101e',
      colorBgLayout:        '#050505',
      colorBgSpotlight:     '#7E3BED',
      colorBorder:          '#7E3BED',
      colorBorderSecondary: '#5c2aad',
      colorText:            '#FFFFFF',
      colorTextSecondary:   '#C6FF34',
      colorTextTertiary:    '#B0B0B0',
      colorTextQuaternary:  '#888888',
      colorFill:            'rgba(126,59,237,0.25)',
      colorFillSecondary:   'rgba(126,59,237,0.15)',
      colorFillTertiary:    'rgba(126,59,237,0.08)',
      colorFillQuaternary:  'rgba(126,59,237,0.04)',
      colorSplit:           'rgba(126,59,237,0.35)',
      colorSuccess:         '#C6FF34',
      colorWarning:         '#D4A017',
      colorError:           '#FF6B6B',
      colorInfo:            '#7E3BED',
      colorLink:            '#C6FF34',
    },
  },

  'neon-magenta': {
    name: 'نيون وماجينتا',
    css: {
      '--primary-bg':      '#0F0F14',
      '--secondary-bg':    '#00F5FF',
      '--accent':          '#FF2E88',
      '--card-bg':         '#14141B',
      '--hover-bg':        '#00F5FF',
      '--text-primary':    '#F8F9FB',
      '--text-secondary':  '#00F5FF',
      '--text-muted':      '#8B8B9B',
      '--border-color':    '#00F5FF',
      '--success':         '#00F5FF',
      '--warning':         '#FF2E88',
      '--error':           '#FF4444',
      '--info':            '#00F5FF',
    },
    ant: {
      colorPrimary:         '#FF2E88',
      colorBgBase:          '#0F0F14',
      colorBgContainer:     '#14141B',
      colorBgElevated:      '#1a1a24',
      colorBgLayout:        '#0a0a0e',
      colorBgSpotlight:     '#00F5FF',
      colorBorder:          '#00F5FF',
      colorBorderSecondary: '#00b8c0',
      colorText:            '#F8F9FB',
      colorTextSecondary:   '#00F5FF',
      colorTextTertiary:    '#8B8B9B',
      colorTextQuaternary:  '#606070',
      colorFill:            'rgba(0,245,255,0.15)',
      colorFillSecondary:   'rgba(0,245,255,0.09)',
      colorFillTertiary:    'rgba(0,245,255,0.05)',
      colorFillQuaternary:  'rgba(0,245,255,0.02)',
      colorSplit:           'rgba(0,245,255,0.25)',
      colorSuccess:         '#00F5FF',
      colorWarning:         '#FF2E88',
      colorError:           '#FF4444',
      colorInfo:            '#00F5FF',
      colorLink:            '#FF2E88',
    },
  },

  'autumn-coffee': {
    name: 'قهوة الخريف',
    css: {
      '--primary-bg':      '#2B1E17',
      '--secondary-bg':    '#E4572E',
      '--accent':          '#E8D8C3',
      '--card-bg':         '#35261F',
      '--hover-bg':        '#E4572E',
      '--text-primary':    '#FBF6EE',
      '--text-secondary':  '#E4572E',
      '--text-muted':      '#E8D8C3',
      '--border-color':    '#E4572E',
      '--success':         '#4CAF50',
      '--warning':         '#E4572E',
      '--error':           '#FF5252',
      '--info':            '#E8D8C3',
    },
    ant: {
      colorPrimary:         '#E4572E',
      colorBgBase:          '#2B1E17',
      colorBgContainer:     '#35261F',
      colorBgElevated:      '#3e2e25',
      colorBgLayout:        '#1f1510',
      colorBgSpotlight:     '#E4572E',
      colorBorder:          '#E4572E',
      colorBorderSecondary: '#a83e20',
      colorText:            '#FBF6EE',
      colorTextSecondary:   '#E4572E',
      colorTextTertiary:    '#E8D8C3',
      colorTextQuaternary:  '#c4afa0',
      colorFill:            'rgba(228,87,46,0.25)',
      colorFillSecondary:   'rgba(228,87,46,0.15)',
      colorFillTertiary:    'rgba(228,87,46,0.08)',
      colorFillQuaternary:  'rgba(228,87,46,0.04)',
      colorSplit:           'rgba(228,87,46,0.35)',
      colorSuccess:         '#4CAF50',
      colorWarning:         '#E4572E',
      colorError:           '#FF5252',
      colorInfo:            '#E8D8C3',
      colorLink:            '#E8D8C3',
    },
  },

  'ink-cherry': {
    name: 'حبر وكرز',
    css: {
      '--primary-bg':      '#111111',
      '--secondary-bg':    '#C1121F',
      '--accent':          '#F2C6C2',
      '--card-bg':         '#1A1A1A',
      '--hover-bg':        '#C1121F',
      '--text-primary':    '#DADADA',
      '--text-secondary':  '#F2C6C2',
      '--text-muted':      '#DADADA',
      '--border-color':    '#C1121F',
      '--success':         '#4CAF50',
      '--warning':         '#D4A017',
      '--error':           '#C1121F',
      '--info':            '#F2C6C2',
    },
    ant: {
      colorPrimary:         '#C1121F',
      colorBgBase:          '#111111',
      colorBgContainer:     '#1A1A1A',
      colorBgElevated:      '#222222',
      colorBgLayout:        '#0a0a0a',
      colorBgSpotlight:     '#C1121F',
      colorBorder:          '#C1121F',
      colorBorderSecondary: '#8a0d16',
      colorText:            '#DADADA',
      colorTextSecondary:   '#F2C6C2',
      colorTextTertiary:    '#DADADA',
      colorTextQuaternary:  '#aaaaaa',
      colorFill:            'rgba(193,18,31,0.25)',
      colorFillSecondary:   'rgba(193,18,31,0.15)',
      colorFillTertiary:    'rgba(193,18,31,0.08)',
      colorFillQuaternary:  'rgba(193,18,31,0.04)',
      colorSplit:           'rgba(193,18,31,0.35)',
      colorSuccess:         '#4CAF50',
      colorWarning:         '#D4A017',
      colorError:           '#C1121F',
      colorInfo:            '#F2C6C2',
      colorLink:            '#F2C6C2',
    },
  },
};

// ======================================================
// Context
// ======================================================
const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
  const [currentThemeId, setCurrentThemeId] = useState('default');

  // Apply theme: set data-theme attribute + inject CSS variables
  const applyTheme = useCallback((themeId) => {
    const t = THEMES[themeId] || THEMES.default;
    const root = document.documentElement;

    // data-theme attribute (keeps global.css overrides working too)
    root.setAttribute('data-theme', themeId);

    // Also force the CSS variables inline so they react immediately in any context
    Object.entries(t.css).forEach(([key, val]) => {
      root.style.setProperty(key, val);
    });
  }, []);

  // Load saved theme on mount
  useEffect(() => {
    const load = async () => {
      try {
        const result = await window.electronAPI.settings.get('app_theme');
        const id = (result.success && result.data && THEMES[result.data]) ? result.data : 'default';
        setCurrentThemeId(id);
        applyTheme(id);
      } catch {
        applyTheme('default');
      }
    };
    load();
  }, [applyTheme]);

  // Exposed setter used by Settings page
  const setTheme = useCallback(async (themeId) => {
    const id = THEMES[themeId] ? themeId : 'default';
    applyTheme(id);
    setCurrentThemeId(id);
    try {
      await window.electronAPI.settings.set('app_theme', id);
    } catch (e) {
      console.error('ThemeContext: failed to persist theme', e);
    }
  }, [applyTheme]);

  return (
    <ThemeContext.Provider value={{ currentThemeId, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};
