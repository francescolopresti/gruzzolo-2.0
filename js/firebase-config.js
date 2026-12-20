// Configurazione del progetto Firebase "Gruzzolo 2-0".
// Questi valori NON sono segreti: identificano il progetto. La protezione dei dati è data
// dalle regole di sicurezza di Firestore (firestore.rules) e dalla cifratura end-to-end.
export const firebaseConfig = {
  apiKey: 'AIzaSyCF6zbzYFJ5gMW90AgRlxEAuUOWbQtNFho',
  authDomain: 'gruzzolo-2-0-6a10d.firebaseapp.com',
  projectId: 'gruzzolo-2-0-6a10d',
  storageBucket: 'gruzzolo-2-0-6a10d.firebasestorage.app',
  messagingSenderId: '920809546962',
  appId: '1:920809546962:web:6c03d962599273de53b90b',
};
export const isFirebaseConfigured = () => !firebaseConfig.apiKey.startsWith('INSERISCI');
