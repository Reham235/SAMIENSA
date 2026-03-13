import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import { ConfigProvider, theme as antTheme } from 'antd';
import arEG from 'antd/locale/ar_EG';
import enUS from 'antd/locale/en_US';
import { Toaster } from 'react-hot-toast';
import App from './App';
import i18n from './i18n';
import { ThemeProvider, useTheme, THEMES } from './context/ThemeContext';
// Arabic fonts - loaded locally for offline use
import '@fontsource/cairo/400.css';
import '@fontsource/cairo/700.css';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/700.css';
import './styles/global.css';

// Wrapper داخلي لأنه يحتاج useTheme بعد ThemeProvider
function ThemedApp() {
  const { currentThemeId } = useTheme();
  const currentLang = i18n.language;
  const t = THEMES[currentThemeId] || THEMES.default;

  const antdTheme = {
    algorithm: antTheme.darkAlgorithm,
    token: {
      colorPrimary:         t.ant.colorPrimary,
      colorBgBase:          t.ant.colorBgBase,
      colorBgContainer:     t.ant.colorBgContainer,
      colorBgElevated:      t.ant.colorBgElevated,
      colorBgLayout:        t.ant.colorBgLayout,
      colorBgSpotlight:     t.ant.colorBgSpotlight,
      colorBorder:          t.ant.colorBorder,
      colorBorderSecondary: t.ant.colorBorderSecondary,
      colorText:            t.ant.colorText,
      colorTextSecondary:   t.ant.colorTextSecondary,
      colorTextTertiary:    t.ant.colorTextTertiary,
      colorTextQuaternary:  t.ant.colorTextQuaternary,
      colorFill:            t.ant.colorFill,
      colorFillSecondary:   t.ant.colorFillSecondary,
      colorFillTertiary:    t.ant.colorFillTertiary,
      colorFillQuaternary:  t.ant.colorFillQuaternary,
      colorSplit:           t.ant.colorSplit,
      colorSuccess:         t.ant.colorSuccess,
      colorWarning:         t.ant.colorWarning,
      colorError:           t.ant.colorError,
      colorInfo:            t.ant.colorInfo,
      colorLink:            t.ant.colorLink,
      borderRadius: 8,
      fontFamily: currentLang === 'ar' ? 'Cairo, Tajawal, sans-serif' : 'Inter, system-ui, sans-serif',
    },
  };

  return (
    <ConfigProvider
      theme={antdTheme}
      locale={currentLang === 'ar' ? arEG : enUS}
      direction={currentLang === 'ar' ? 'rtl' : 'ltr'}
    >
      <HashRouter>
        <App />
        <Toaster
          position={currentLang === 'ar' ? 'top-left' : 'top-right'}
          toastOptions={{
            duration: 3000,
            style: {
              background: t.css['--card-bg'],
              color: t.css['--text-primary'],
              border: `1px solid ${t.css['--border-color']}`,
            },
            success: {
              iconTheme: {
                primary: t.ant.colorSuccess,
                secondary: t.css['--card-bg'],
              },
            },
            error: {
              iconTheme: {
                primary: t.ant.colorError,
                secondary: t.css['--card-bg'],
              },
            },
          }}
        />
      </HashRouter>
    </ConfigProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        <ThemedApp />
      </ThemeProvider>
    </I18nextProvider>
  </React.StrictMode>
);
