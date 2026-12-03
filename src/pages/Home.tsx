import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

/** "/" — members go to Today, everyone else to the waitlist page. */
const Home = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? '/today' : '/start'} replace />;
};

export default Home;
