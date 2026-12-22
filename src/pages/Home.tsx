import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

/** "/" — members go to Today, everyone else to the waitlist page. */
const Home = () => {
  const { user, loading } = useAuth();
  const { search } = useLocation();
  if (loading) return null;
  // Keep ?ref= and utm tags, so we still know where someone came from.
  return <Navigate to={user ? '/today' : `/start${search}`} replace />;
};

export default Home;
