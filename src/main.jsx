import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// O Business Doctte não utiliza Service Worker próprio; remove registros órfãos
// de outras aplicações na mesma origem/porta (ex.: cache Workbox residual em dev).
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      registrations.forEach((registration) => {
        registration.unregister().catch(() => {});
      });
    })
    .catch(() => {});

  if ('caches' in window) {
    caches
      .keys()
      .then((names) => {
        names.forEach((cacheName) => {
          if (cacheName.toLowerCase().includes('workbox')) {
            caches.delete(cacheName).catch(() => {});
          }
        });
      })
      .catch(() => {});
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
