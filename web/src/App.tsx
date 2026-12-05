import { BrowserRouter, Navigate, Route, Routes } from 'react-router';

import { AuthProvider } from './auth';
import { Layout } from './components/Layout';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            {/* Pages are added here in the next commits. */}
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
