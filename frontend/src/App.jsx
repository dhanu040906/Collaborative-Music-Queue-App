import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import CallbackPage from './pages/CallbackPage';

// Heavier pages load on demand so the landing page opens fast.
const RoomPage     = lazy(() => import('./pages/RoomPage'));
const CreateRoomPage = lazy(() => import('./pages/CreateRoomPage'));
const ProfilePage  = lazy(() => import('./pages/ProfilePage'));
const TransferPage = lazy(() => import('./pages/TransferPage'));
const ConnectPlatformPage = lazy(() => import('./pages/ConnectPlatformPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function PageLoading() {
    return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
            <span className="spin" style={{ fontSize: 28 }}>⟳</span>
        </div>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <Suspense fallback={<PageLoading />}>
                <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/create-room" element={<CreateRoomPage />} />
                    <Route path="/room/:code" element={<RoomPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/callback" element={<CallbackPage />} />
                    <Route path="/transfer" element={<TransferPage />} />
                    <Route path="/connect/:platform" element={<ConnectPlatformPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}
