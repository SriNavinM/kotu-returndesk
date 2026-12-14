import { useEffect, useState } from 'react';
import { getToken } from './api';
import { navigate, useRoute } from './router';
import Login from './pages/Login';
import Orders from './pages/Orders';
import NewReturn from './pages/NewReturn';
import Returns from './pages/Returns';
import Ticket from './pages/Ticket';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getToken()));
  const path = useRoute();

  useEffect(() => {
    const onLogout = () => setLoggedIn(false);
    window.addEventListener('returndesk:logout', onLogout);
    return () => window.removeEventListener('returndesk:logout', onLogout);
  }, []);

  if (!loggedIn) {
    return (
      <Login
        onLogin={() => {
          setLoggedIn(true);
          navigate('/orders');
        }}
      />
    );
  }

  let match;
  if ((match = path.match(/^\/orders\/(\d+)\/return$/))) {
    return <NewReturn key={match[1]} orderId={Number(match[1])} />;
  }
  if ((match = path.match(/^\/returns\/(\d+)$/))) {
    return <Ticket key={match[1]} id={match[1]} />;
  }
  if (path === '/returns') return <Returns />;
  return <Orders />;
}
