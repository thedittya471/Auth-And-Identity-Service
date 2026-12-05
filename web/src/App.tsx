import { BrowserRouter, Route, Routes } from 'react-router';

export default function App() {
  return (
    <BrowserRouter>
      <main>
        <Routes>
          <Route path="*" element={<p>Club Auth</p>} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
