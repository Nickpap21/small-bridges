import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import el from './locales/el.json';

/** All interface text is Greek and lives in `locales/el.json`. */
void i18n.use(initReactI18next).init({
  lng: 'el',
  fallbackLng: 'el',
  resources: { el: { translation: el } },
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
